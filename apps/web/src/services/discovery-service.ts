/**
 * Discovery Service · Orquestracao do fluxo de descoberta (Sprint Vision)
 * Fluxo REAL:
 *   [imagem?] -> Vision estruturada -> query canonica
 *   texto/canonica -> Intent -> Search -> SEARCH QUALITY (anti-ridiculo) -> Rank
 * Conhece a ORDEM; nao contem regra de dominio dos motores.
 */
import { randomUUID } from "crypto";
import { logger } from "@/kernel/logger";
import { features } from "@/kernel/feature-flags";
import type { IntentEngine } from "@/engines/intent/intent-engine";
import type { SearchEngine } from "@/engines/search/search-engine";
import type { LlmPort } from "@/engines/gpt/llm-port";
import type { RankedProduct, SortStrategy } from "@/engines/ranking/ranking-engine";
import { bestPrice, isDemoProduct } from "@/engines/product-index/types";
import type { PurchaseIntent } from "@/engines/intent/types";
import { toCanonicalQuery, type VisionAnalysis } from "@/engines/vision/analysis";
import { extractKnowledge } from "@/engines/product-knowledge";
import { canonicalTokens, canonicalizeKeywords } from "@/engines/query/tokenizer";
import { hasWord } from "@/engines/query/text-match";
import { validateResults, type DiscardReason } from "@/engines/search-quality";
import { countBySource } from "@/lib/commercial-preference";
import { resolveShoppingKnowledge, categoryTerms, getDiscoveryPanel, type DiscoveryPanel } from "@/engines/fske";
import { orderAndFilterSearchResults } from "@/lib/search-ordering";
import { dropBudgetKeywords, stripBudget } from "@/lib/relevance-ranking";

/**
 * Termos EXIGIDOS pela intenção (Fase 17): as próprias keywords da consulta,
 * excluindo a marca (já ancorada separadamente) — nenhuma taxonomia
 * hardcoded, os termos SÃO o que o usuário digitou. Dedup por Query
 * Canônica (Fase 18, mesma fonte usada no Intent Engine e no retrieval).
 */
function requiredIntentTerms(keywords: readonly string[], brand: string | null): string[] {
  const brandLower = brand?.trim().toLowerCase() ?? null;
  const filtered = keywords.filter((k) => {
    if (brandLower == null) return true;
    const kLower = k.trim().toLowerCase();
    return kLower !== brandLower && !hasWord(brandLower, kLower) && !hasWord(kLower, brandLower);
  });
  return canonicalizeKeywords(filtered);
}

const log = logger.child("discovery");
const MIN_VISION_CONFIDENCE = 0.7;
const LOW_CONFIDENCE_MESSAGE = "Não consegui identificar o produto com segurança. Tente aproximar a câmera ou tirar outra foto.";
const LOW_DETAIL_MESSAGE = "Consegui ver o tipo do produto, mas não com detalhe suficiente para pesquisar com segurança. Tente aproximar a câmera ou tirar outra foto.";
const CONSOLE_QUERY_RE = /\b(playstation|ps5|xbox|series x|series s|nintendo switch|switch oled)\b/i;
const CONSOLE_ALREADY_RE = /\bconsole\b/i;
const CONSOLE_SECONDARY_RE = /\b(controller|controle|dualsense|joy-?con|charger|carregador|cover|capa|case|skin|game|jogo|digital code|dlc|season pass|portal)\b/i;

export type VisionBlockedReason = "no_model" | "low_confidence" | "insufficient_detail" | null;

function hasVisionIdentity(vision: VisionAnalysis | null): boolean {
  if (!vision) return false;
  return Boolean(
    vision.brand ||
    vision.line ||
    vision.model ||
    vision.version ||
    vision.storage ||
    (vision.importantWords && vision.importantWords.length > 0),
  );
}

function normalizeCommercialQuery(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (CONSOLE_QUERY_RE.test(normalized) && !CONSOLE_ALREADY_RE.test(normalized) && !CONSOLE_SECONDARY_RE.test(normalized)) {
    return `${normalized} console`;
  }
  return normalized;
}

export interface DiscoverInput {
  text: string;
  imageBase64?: string | null;
  imageMime?: string | null;
  sort?: SortStrategy;
  /**
   * Discovery Panel V2 — filtro de preço ESTRUTURADO vindo do cliente (faixa
   * escolhida no painel), não texto. Quando presente, SOBRESCREVE o priceMax/
   * priceMin que o Intent Engine tenha extraído do texto (ex.: "até 500
   * reais") — é a refinamento mais recente e deliberado do usuário. `null`
   * explícito != `undefined` (ausente): `undefined` significa "não veio do
   * cliente, use o que o texto disse"; nenhum dos dois é tratado pelo FSKE,
   * que não sabe nada sobre preço.
   */
  priceMin?: number | null;
  priceMax?: number | null;
}

export interface DiscoverResult {
  correlationId: string;
  intent: PurchaseIntent;
  results: RankedProduct[];
  summary: string | null;
  usedLlm: boolean;
  // Sprint Vision — explicabilidade (Objetivo 17), tudo auditável e real.
  visionAnalysis: VisionAnalysis | null; // preenchido só quando uma foto foi analisada
  visionUnavailable: boolean; // true = veio foto mas não há modelo de visão configurado
  visionBlockedReason: VisionBlockedReason;
  visionMessage: string | null;
  effectiveQuery: string; // a query que REALMENTE foi para o Search (texto ou canônica da foto)
  qualityDiscarded: Array<{ id: string; title: string; reason: DiscardReason }>; // Objetivo 14/15
  // Operação Loja Oficial (Objetivo 8) — auditoria comercial por origem:
  // quantos produtos cada conector trouxe (found) e quantos sobreviveram (shown).
  sources: { found: Record<string, number>; shown: Record<string, number> };
  // Fusion Discovery Experience (FSKE) — painel de refinamento guiado, ou
  // null quando a busca já é específica o bastante (nunca aparece à toa).
  discoveryPanel: DiscoveryPanel | null;
}

const NO_SOURCES = { found: {}, shown: {} };

export class DiscoveryService {
  constructor(
    private readonly intent: IntentEngine,
    private readonly search: SearchEngine,
    private readonly llm: LlmPort,
  ) {}

  async discover(input: DiscoverInput): Promise<DiscoverResult> {
    const correlationId = randomUUID();

    // 1) VISÃO ESTRUTURADA (Objetivos 3/13). Se há foto e um modelo de visão
    //    real, extrai categoria/marca/modelo/OCR/logos e monta a query
    //    canônica. Se há foto mas nenhum modelo, NÃO inventamos texto: sinaliza
    //    visionUnavailable para o cliente pedir ao usuário que digite.
    let visionAnalysis: VisionAnalysis | null = null;
    let visionUnavailable = false;
    let visionBlockedReason: VisionBlockedReason = null;
    let visionMessage: string | null = null;
    let effectiveText = normalizeCommercialQuery(input.text);

    if (input.imageBase64) {
      if (features.vision && this.llm.available) {
        visionAnalysis = await this.llm.analyzeImage(input.imageBase64, input.imageMime ?? "image/jpeg");
        const confidence = visionAnalysis?.confidence ?? 0;
        const canonical = visionAnalysis ? toCanonicalQuery(visionAnalysis) : "";
        const hasIdentity = hasVisionIdentity(visionAnalysis);
        if (canonical && confidence >= MIN_VISION_CONFIDENCE && hasIdentity) {
          effectiveText = canonical;
          log.info("vision analyzed", { correlationId, canonical, confidence });
        } else if (canonical && confidence >= MIN_VISION_CONFIDENCE && !hasIdentity) {
          visionBlockedReason = "insufficient_detail";
          visionMessage = LOW_DETAIL_MESSAGE;
          log.info("vision blocked by insufficient detail", { correlationId, confidence, canonical });
        } else {
          visionBlockedReason = "low_confidence";
          visionMessage = LOW_CONFIDENCE_MESSAGE;
          log.info("vision blocked", { correlationId, confidence, canonical });
        }
      } else {
        visionUnavailable = true; // sem modelo de visão configurado
        visionBlockedReason = "no_model";
        visionMessage = "Recebi sua foto, mas a análise de imagem não está configurada neste ambiente.";
      }
    }

    // Se a foto não pôde ser entendida e não há texto do usuário, retorna vazio
    // honesto. O contrato atual já aceita imagem sem texto, então não existe
    // mais placeholder sintético no pipeline ativo.
    effectiveText = normalizeCommercialQuery(effectiveText);
    const hasRealQuery = Boolean(effectiveText && effectiveText.trim());
    if (!hasRealQuery) {
      const emptyIntent = await this.intent.detect({ text: "", correlationId });
      return {
        correlationId, intent: emptyIntent, results: [], summary: null,
        usedLlm: features.llm && this.llm.available,
        visionAnalysis, visionUnavailable,
        visionBlockedReason, visionMessage,
        effectiveQuery: "", qualityDiscarded: [], sources: NO_SOURCES, discoveryPanel: null,
      };
    }

    // Objetivo 5/8 — produto impossível também é barrado no servidor (não só na
    // UI): "RTX Samsung", "iPhone Dell" nunca chegam a consultar o marketplace.
    const preKnowledge = extractKnowledge(effectiveText);
    const intentEarly = await this.intent.detect({ text: effectiveText, imageHint: visionAnalysis ? toCanonicalQuery(visionAnalysis) : null, correlationId });
    if (preKnowledge.impossible) {
      log.info("impossible query blocked", { correlationId, query: effectiveText });
      return {
        correlationId, intent: intentEarly, results: [], summary: null,
        usedLlm: features.llm && this.llm.available,
        visionAnalysis, visionUnavailable,
        visionBlockedReason, visionMessage,
        effectiveQuery: effectiveText, qualityDiscarded: [], sources: NO_SOURCES, discoveryPanel: null,
      };
    }
    const intent = intentEarly;

    // Fusion Shopping Knowledge Engine (FSKE): camada semântica determinística
    // entre o Query Engine e o Feed Store. Não substitui intent/preKnowledge —
    // só PREENCHE marca quando o Query Engine não achou uma (ex.: "Galaxy"
    // sozinho) e entrega termos de categoria pro Feed Store refinar sua busca.
    const fske = resolveShoppingKnowledge(effectiveText);

    // Discovery Panel V2: filtro de preço estruturado do cliente (faixa
    // clicada no painel) SOBRESCREVE o que o texto sugeriu — é o refinamento
    // mais deliberado e recente. `undefined` = cliente não mandou nada, usa o
    // que o Intent Engine já extraiu do texto (comportamento de sempre).
    const effectivePriceMax = input.priceMax !== undefined ? input.priceMax : intent.priceMax;
    const effectivePriceMin = input.priceMin !== undefined ? input.priceMin : intent.priceMin;

    // 3) Busca (agrega conectores ativos — Apple já não participa).
    // Rede de segurança (Auditoria Estrutural de Matching): se o Intent
    // Engine (regra ou LLM) devolver keywords vazias apesar do texto ter
    // conteúdo real, o filtro fino por token (store.ts/matchesQuery) vira
    // um no-op — nenhuma keyword pra exigir overlap — e o único portão que
    // sobra é o `contains` do SQL, que não tem fronteira de palavra. Nunca
    // deixa isso acontecer: sem keywords do Intent Engine, usa os tokens
    // canônicos do próprio texto como último recurso.
    // Orçamento não é termo de produto: "até R$ 3.000" virava a keyword "000"
    // e "até R$ 500" casava com "Tênis Ollie 500" (Qualidade de Busca 02/12/2026).
    const intentKeywords = dropBudgetKeywords(intent.keywords, effectiveText);
    const searchKeywords = intentKeywords.length > 0 ? intentKeywords : canonicalTokens(stripBudget(effectiveText));
    const products = await this.search.search(
      {
        keywords: searchKeywords,
        category: intent.category,
        brand: intent.brand ?? fske.brand,
        priceMax: effectivePriceMax,
        priceMin: effectivePriceMin,
        fskeBoostTerms: fske.category ? categoryTerms(fske.category) : undefined,
      },
      correlationId,
    );

    // Discovery Panel V2 — reforço de preço PÓS-busca (composição, não altera
    // nenhum conector): nem todo conector aplica priceMin upstream (eBay/ML só
    // mandam priceMax na URL da API deles) — sem isto, "Acima de R$ 2.000"
    // seria decorativo pra resultados vindos de fora do Feed Store. Só roda
    // quando o CLIENTE pediu um preço de verdade; sem filtro ativo, zero custo.
    const priceFiltered =
      effectivePriceMax != null || effectivePriceMin != null
        ? products.filter((p) => {
            const price = bestPrice(p);
            if (effectivePriceMax != null && price > effectivePriceMax) return false;
            if (effectivePriceMin != null && price < effectivePriceMin) return false;
            return true;
          })
        : products;

    // 4) SEARCH QUALITY (Objetivos 14/15): descarta o que não pertence à
    //    categoria pedida e qualquer mídia/música. Anti-resultado-ridículo.
    //    Reaproveita o conhecimento já extraído (Obj 9 — sem recalcular).
    const { kept, discarded } = validateResults({ category: preKnowledge.category, brand: preKnowledge.brand, text: stripBudget(effectiveText) }, priceFiltered);
    if (discarded.length > 0) {
      log.info("search quality filtered", { correlationId, kept: kept.length, discarded: discarded.length });
    }

    // 5) SEED SÓ COMO FALLBACK (Objetivo 7): se algum marketplace real
    //    respondeu, o catálogo demo (URLs example.com) nunca compete nem
    //    aparece. Só sobrevive quando não há nenhum produto real.
    const realProducts = kept.filter((p) => !isDemoProduct(p));
    const finalProducts = realProducts.length > 0 ? realProducts : kept;

    // 6) Ranking (determinístico) sobre o conjunto já limpo, seguido do PESO
    //    COMERCIAL (Loja Oficial — composição, nunca dentro do Ranking Engine):
    //    loja oficial só passa à frente de marketplace com score até 10% maior.
    // Por fim, RELEVÂNCIA SEMÂNTICA (FSKE — composição, mesmo padrão do peso
    // comercial): empurra pro fim, de forma ESTÁVEL, só o que a base de
    // conhecimento marca como "nunca compete" (ex.: cooktop numa busca de
    // celular) — nunca reordena o resto que o Ranking Engine já decidiu.
    // Dedup + diversidade (Reconstrução do Motor de Busca — Regras 18/19):
    // composição final, mesma disciplina — nunca reordena a relevância em
    // si, só remove duplicata óbvia (mesma loja+título+preço) e evita um
    // merchant sozinho monopolizar o topo quando há alternativa relevante.
    // NÍVEL SEMÂNTICO (Fase 17): calculado ANTES do peso comercial/FSKE —
    // preço/rating/popularidade só desempatam DENTRO do mesmo nível de
    // intenção, nunca atravessam um nível melhor (ver semantic-tier.ts).
    const requiredTerms = requiredIntentTerms(searchKeywords, intent.brand ?? fske.brand);
    // Importados (eBay EUA) por último: não geram comissão e o preço exibido
    // ignora frete/importação — ver lib/import-demotion.ts.
    // FAIXA DE RELEVÂNCIA (Qualidade de Busca 02/12/2026): identidade do
    // produto × pedido antes de qualquer peso comercial — ver lib/search-ordering.ts.
    const { results, wrong } = orderAndFilterSearchResults(finalProducts, {
      text: effectiveText, brand: intent.brand ?? fske.brand, sort: input.sort ?? "relevance", requiredTerms, fske,
    });
    if (wrong.length > 0) log.info("relevance filtered", { correlationId, kept: results.length, wrong: wrong.length });

    // 6) Resumo opcional (GPT nunca decide, só resume). Nunca conversa.
    let summary: string | null = null;
    if (features.llm && this.llm.available && results.length > 0) {
      const top = results.slice(0, 3).map((r) => `${r.product.title} (R$ ${bestPrice(r.product).toFixed(2)})`);
      summary = await this.llm.summarize(
        `Pedido do usuario: "${effectiveText}". Encontramos ${results.length} produtos. Os 3 melhores: ${top.join("; ")}. Resuma em 1-2 frases o que foi encontrado, sem inventar.`,
      );
    }

    return {
      correlationId, intent, results, summary,
      usedLlm: features.llm && this.llm.available,
      visionAnalysis, visionUnavailable,
      visionBlockedReason, visionMessage,
      effectiveQuery: effectiveText,
      qualityDiscarded: [
        ...discarded.map((d) => ({ id: d.product.id, title: d.product.title, reason: d.reason })),
        ...wrong.map((w) => ({ id: w.product.id, title: w.product.title, reason: "relevance_conflict" as const })),
      ],
      sources: { found: countBySource(priceFiltered), shown: countBySource(results.map((r) => r.product)) },
      discoveryPanel: getDiscoveryPanel(fske),
    };
  }
}
