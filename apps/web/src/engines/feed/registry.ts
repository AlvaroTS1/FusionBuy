/**
 * Feed Engine · FeedRegistry (Operação Feed Engine)
 * Orquestra UM merchant: baixa (downloader) -> parseia (csv-parser) ->
 * normaliza (normalizer) -> importa incremental (importer) -> grava estado
 * (store). Isolado por merchant: se Nike falhar, Adidas/Samsung continuam —
 * cada chamada de syncMerchant() é independente e nunca lança.
 *
 * Isto é o único lugar do sistema que fala com a rede da Awin. A busca do
 * usuário (official-feed-connector.ts) NUNCA chama nada daqui.
 */
import { logger } from "@/kernel/logger";
import { FxRateProvider } from "@/engines/connectors/currency";
import { feedConfig } from "./config";
import { downloadFeedStream, redactFeedUrl } from "./downloader";
import { IncrementalAwinFeedParser } from "./csv-parser";
import { normalizeFeedRow } from "./normalizer";
import { relevantlyEqual } from "./importer";
import { discoverFeedMerchants } from "./discovery";
import { computeBackoffMs } from "./scheduler";
import { getFeedStore, type FeedProductStore } from "./store";
import type { FeedMerchantConfig, FeedMerchantState, FeedProductRecord, FeedRow, FeedSyncResult } from "./types";

const log = logger.child("feed-registry");
const fx = new FxRateProvider();
const BATCH_SIZE = 500; // upsert em lotes — nunca guarda o feed inteiro em memória

export class FeedRegistry {
  constructor(private readonly store: FeedProductStore = getFeedStore()) {}

  /**
   * Merchants: SEMPRE descobertos dinamicamente (zero hardcode) via
   * discovery.ts (lista de feeds ∩ advertisers aprovados, ambos reais). O
   * AWIN_FEEDS estático (se alguém configurar) só serve de reforço manual —
   * nunca é obrigatório, nunca substitui a descoberta automática.
   */
  async merchants(): Promise<FeedMerchantConfig[]> {
    const discovered = await discoverFeedMerchants();
    const manual = feedConfig.merchants();
    const byKey = new Map(discovered.map((m) => [m.merchantKey, m]));
    for (const m of manual) if (!byKey.has(m.merchantKey)) byKey.set(m.merchantKey, m);
    return Array.from(byKey.values());
  }

  async states(): Promise<FeedMerchantState[]> {
    const configured = await this.merchants();
    const known = new Map((await this.store.allMerchantStates()).map((s) => [s.merchantKey, s]));
    // Sempre lista TODOS os merchants configurados, mesmo os que nunca sincronizaram (status "idle").
    return configured.map((m) => known.get(m.merchantKey) ?? this.idleState(m));
  }

  async totalProductCount(): Promise<number> {
    return this.store.totalProductCount();
  }

  private idleState(m: FeedMerchantConfig): FeedMerchantState {
    return {
      merchantKey: m.merchantKey, merchantName: m.merchantName, awinAdvertiserId: m.awinAdvertiserId,
      feedId: m.feedId, status: "idle", productCount: 0, lastSyncAt: null, lastDurationMs: null, lastError: null,
      retryCount: 0, nextRetryAt: null,
    };
  }

  /** Agenda a próxima retentativa (backoff exponencial, teto 6h) — nunca afeta outro merchant. */
  private async recordFailure(merchant: FeedMerchantConfig, prevRetryCount: number, patch: Partial<FeedMerchantState>): Promise<void> {
    const retryCount = prevRetryCount + 1;
    const nextRetryAt = new Date(Date.now() + computeBackoffMs(retryCount)).toISOString();
    await this.store.upsertMerchantState({ ...this.idleState(merchant), status: "error", retryCount, nextRetryAt, ...patch });
  }

  /**
   * Sincroniza UM merchant EM STREAMING — nunca guarda o CSV inteiro nem a
   * lista inteira de linhas em memória. Evidência real de produção obrigou
   * isso: a Adidas BR sozinha estourou ~1.8GB de heap V8 com o pipeline
   * anterior (string completa + array de todas as linhas). Agora cada pedaço
   * do download já decodificado (downloader.ts) alimenta o parser incremental
   * (csv-parser.ts), que devolve linhas prontas pra normalizar e comparar
   * contra o que já existe no store — em lotes de BATCH_SIZE. Nunca lança —
   * falha vira {ok:false, error}.
   *
   * Orquestrador V2: esta é a ÚNICA unidade de trabalho do pipeline AWIN — o
   * FeedOrchestrator nunca chama isto diretamente em lote; ele dispara UMA
   * invocação HTTP independente por merchant (ver orchestrator.ts), então a
   * falha ou lentidão de um merchant nunca compartilha processo/memória/tempo
   * com outro. Idempotente: `applyDiff` é upsert por externalId (nunca
   * duplica), rodar duas vezes com o mesmo feed produz o mesmo estado final.
   */
  async syncMerchant(merchant: FeedMerchantConfig): Promise<FeedSyncResult> {
    const started = Date.now();
    const prevState = await this.store.getMerchantState(merchant.merchantKey);
    const prevRetryCount = prevState?.retryCount ?? 0;

    if (!feedConfig.hasCredentials) {
      const error = "AWIN_DATAFEED_API_KEY não configurada";
      await this.recordFailure(merchant, prevRetryCount, { lastError: error });
      return { merchantKey: merchant.merchantKey, ok: false, added: 0, updated: 0, removed: 0, total: 0, durationMs: 0, error };
    }

    try {
      const currentList = await this.store.getByMerchant(merchant.merchantKey);
      const currentById = new Map(currentList.map((r) => [r.externalId, r]));
      const seenIds = new Set<string>();
      const usdBrlRate = await fx.getUsdToBrlRate();
      const parser = new IncrementalAwinFeedParser();

      let added = 0;
      let updated = 0;
      let addedBatch: FeedProductRecord[] = [];
      let updatedBatch: FeedProductRecord[] = [];

      const flushBatch = async () => {
        if (addedBatch.length === 0 && updatedBatch.length === 0) return;
        await this.store.applyDiff(merchant.merchantKey, { added: addedBatch, updated: updatedBatch, removedIds: [] });
        added += addedBatch.length;
        updated += updatedBatch.length;
        addedBatch = [];
        updatedBatch = [];
      };

      const processRows = async (rows: FeedRow[]) => {
        for (const row of rows) {
          const rec = normalizeFeedRow(row, merchant, { usdBrlRate });
          if (!rec || seenIds.has(rec.externalId)) continue;
          seenIds.add(rec.externalId);
          const prev = currentById.get(rec.externalId);
          if (!prev) addedBatch.push(rec);
          else if (!relevantlyEqual(prev, rec)) updatedBatch.push(rec);
          if (addedBatch.length + updatedBatch.length >= BATCH_SIZE) await flushBatch();
        }
      };

      const dl = await downloadFeedStream(merchant.feedId, async (chunkText) => {
        await processRows(parser.push(chunkText));
      });
      if (!dl.ok) {
        const error = dl.error ?? `HTTP ${dl.status}`;
        log.warn("feed download failed", { merchant: merchant.merchantKey, endpoint: redactFeedUrl(merchant.feedId), status: dl.status, error });
        await this.recordFailure(merchant, prevRetryCount, { lastError: error, lastDurationMs: Date.now() - started });
        return { merchantKey: merchant.merchantKey, ok: false, added: 0, updated: 0, removed: 0, total: 0, durationMs: Date.now() - started, error };
      }

      await processRows(parser.flush());
      await flushBatch();

      const removedIds = currentList.map((r) => r.externalId).filter((id) => !seenIds.has(id));
      if (removedIds.length > 0) await this.store.applyDiff(merchant.merchantKey, { added: [], updated: [], removedIds });

      const durationMs = Date.now() - started;
      const total = await this.store.getByMerchant(merchant.merchantKey).then((r) => r.length);

      await this.store.upsertMerchantState({
        merchantKey: merchant.merchantKey, merchantName: merchant.merchantName, awinAdvertiserId: merchant.awinAdvertiserId,
        feedId: merchant.feedId, status: "ready", productCount: total,
        lastSyncAt: new Date().toISOString(), lastDurationMs: durationMs, lastError: null,
        retryCount: 0, nextRetryAt: null, // sucesso zera o backoff — este merchant volta ao ritmo normal (syncIntervalHours)
      });

      log.info("feed synced", { merchant: merchant.merchantKey, added, updated, removed: removedIds.length, total, durationMs });

      return { merchantKey: merchant.merchantKey, ok: true, added, updated, removed: removedIds.length, total, durationMs, error: null };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      const durationMs = Date.now() - started;
      log.warn("feed sync crashed", { merchant: merchant.merchantKey, error });
      await this.recordFailure(merchant, prevRetryCount, { lastError: error, lastDurationMs: durationMs });
      return { merchantKey: merchant.merchantKey, ok: false, added: 0, updated: 0, removed: 0, total: 0, durationMs, error };
    }
  }
}
