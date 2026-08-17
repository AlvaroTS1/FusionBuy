/**
 * Awin · Link Provider (Sprint 15)
 * Implementa a interface LinkProvider do Fusion Commerce Link Engine (Sprint 13)
 * usando a Link Builder API REAL da Awin (POST /linkbuilder/generate) — em vez
 * do placeholder ilustrativo (cread.php) criado no Sprint 13 quando ainda não
 * havia integração real. supports() usa os domínios REAIS descobertos via
 * /programmes (validDomains), nunca uma lista configurada manualmente.
 *
 * Se não houver deep link oficial disponível para aquele merchant: cai na
 * purchaseUrl original — nunca lança, nunca bloqueia a compra.
 */
import type { LinkCapabilities, LinkProvider, LinkProviderState, ProviderHealth, ResolvedLink } from "@/engines/link-engine/types";
import { buildTracking } from "@/engines/link-engine/tracking";
import { awinConfig } from "./config";
import { AwinApiClient } from "./client";
import type { AwinProgramme } from "./types";

function flagOn(): boolean {
  const v = process.env.LINKENGINE_AWIN;
  return v == null || v === "" ? true : v.trim().toLowerCase() !== "off";
}

export class AwinLinkProvider implements LinkProvider {
  readonly id = "awin";
  private lastLatencyMs: number | null = null;
  private lastError: string | null = null;
  private programmesCache: AwinProgramme[] = [];
  private programmesFetchedAt = 0;
  private readonly PROGRAMMES_TTL_MS = 60 * 60 * 1000;

  constructor(private readonly client: AwinApiClient = new AwinApiClient()) {
    // supports() é síncrono (contrato do Link Engine) mas depende do cache de
    // programmes, que só se popula de forma assíncrona. Sem aquecer aqui, a
    // primeira chamada NUNCA encontraria o provider (cache vazio -> supports
    // sempre false -> resolve() nunca é chamado -> cache nunca se populava).
    // Dispara em background; falha aqui nunca bloqueia a construção.
    void this.programmes();
  }

  providerName(): string {
    return "Awin";
  }

  capabilities(): LinkCapabilities {
    return { affiliateLink: true, commission: true, deepLink: true };
  }

  private async programmes(): Promise<AwinProgramme[]> {
    const now = Date.now();
    if (this.programmesCache.length > 0 && now - this.programmesFetchedAt < this.PROGRAMMES_TTL_MS) {
      return this.programmesCache;
    }
    try {
      this.programmesCache = await this.client.listJoinedProgrammes();
      this.programmesFetchedAt = now;
      this.lastError = null;
    } catch (err) {
      this.lastError = String(err);
    }
    return this.programmesCache;
  }

  private findProgrammeFor(url: string): AwinProgramme | undefined {
    let host: string;
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      return undefined;
    }
    return this.programmesCache.find((p) => (p.validDomains ?? []).some((d) => host.includes(d.domain.toLowerCase())));
  }

  /** supports() é síncrono por contrato — usa o cache já populado por resolve()/health(). */
  supports(url: string): boolean {
    if (!flagOn() || !awinConfig.hasCredentials) return false;
    return this.findProgrammeFor(url) !== undefined;
  }

  private state(): LinkProviderState {
    if (!flagOn()) return "DISABLED";
    if (!awinConfig.hasCredentials) return "WAITING_CREDENTIALS";
    if (this.programmesCache.length === 0) return "WAITING_APPROVAL";
    return "READY";
  }

  health(): ProviderHealth {
    return {
      id: this.id,
      label: "Awin",
      state: this.state(),
      enabled: flagOn(),
      configured: awinConfig.hasCredentials,
      lastLatencyMs: this.lastLatencyMs,
      lastError: this.lastError,
    };
  }

  /** Pré-aquece o cache de programmes (chamado pelo registry na inicialização). */
  async warmup(): Promise<void> {
    await this.programmes();
  }

  async resolve(url: string): Promise<ResolvedLink> {
    const started = Date.now();
    const timestamp = new Date().toISOString();
    await this.programmes(); // garante cache populado para o primeiro uso

    const programme = this.findProgrammeFor(url);
    if (!awinConfig.hasCredentials || !programme) {
      this.lastLatencyMs = Date.now() - started;
      return {
        originalUrl: url, resolvedUrl: url, provider: this.id, affiliate: false, tracking: null,
        timestamp, status: "fallback", reason: !awinConfig.hasCredentials ? "waiting_credentials" : "no_programme", latencyMs: this.lastLatencyMs,
      };
    }

    try {
      const link = await this.client.generateDeepLink(programme.id, url);
      this.lastLatencyMs = Date.now() - started;
      if (!link) {
        return {
          originalUrl: url, resolvedUrl: url, provider: this.id, affiliate: false, tracking: null,
          timestamp, status: "fallback", reason: "linkbuilder_unavailable", latencyMs: this.lastLatencyMs,
        };
      }
      this.lastError = null;
      return {
        originalUrl: url,
        resolvedUrl: link.url,
        provider: this.id,
        affiliate: true,
        tracking: buildTracking(this.id, String(programme.id)),
        timestamp,
        status: "resolved",
        latencyMs: this.lastLatencyMs,
      };
    } catch (err) {
      this.lastError = String(err);
      this.lastLatencyMs = Date.now() - started;
      return {
        originalUrl: url, resolvedUrl: url, provider: this.id, affiliate: false, tracking: null,
        timestamp, status: "error", reason: "provider_error", latencyMs: this.lastLatencyMs,
      };
    }
  }
}
