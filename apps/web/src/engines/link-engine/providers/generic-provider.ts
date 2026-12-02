/**
 * Fusion Commerce Link Engine™ · Generic Link Provider (Sprint 13)
 * Implementação única de LinkProvider dirigida por LinkProviderSpec — evita
 * escrever 18 classes quase idênticas. Nenhuma chamada de rede: resolve() só
 * monta a URL localmente. Sem credencial → nunca afiliado, nunca lança,
 * sempre devolve a URL original (fallback).
 */
import type { LinkCapabilities, LinkProvider, LinkProviderState, ProviderHealth, ResolvedLink } from "../types";
import { buildTracking } from "../tracking";
import type { LinkProviderSpec } from "./provider-catalog";

function flagName(id: string): string {
  return "LINKENGINE_" + id.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
}

function readEnv(key: string): string {
  return (process.env[key] ?? "").trim();
}

export class GenericLinkProvider implements LinkProvider {
  readonly id: string;
  private lastLatencyMs: number | null = null;
  private lastError: string | null = null;

  constructor(private readonly spec: LinkProviderSpec) {
    this.id = spec.id;
  }

  providerName(): string {
    return this.spec.label;
  }

  capabilities(): LinkCapabilities {
    return { affiliateLink: true, commission: true, deepLink: this.spec.strategy === "redirect-wrap" };
  }

  private enabled(): boolean {
    const v = process.env[flagName(this.id)];
    return v == null || v === "" ? true : v.trim().toLowerCase() !== "off";
  }

  private hasCredentials(): boolean {
    return this.spec.credentials.every((k) => readEnv(k).length > 0);
  }

  private allowedDomains(): string[] {
    if (this.spec.domainMatch.mode === "fixed") return this.spec.domainMatch.domains;
    const raw = readEnv(this.spec.domainMatch.envVar);
    return raw ? raw.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean) : [];
  }

  /** Comissão comprovada? Sem verifiedEnv no spec, não se aplica. */
  private verified(): boolean {
    return !this.spec.verifiedEnv || readEnv(this.spec.verifiedEnv).toLowerCase() === "true";
  }

  private state(): LinkProviderState {
    if (!this.enabled()) return "DISABLED";
    if (this.hasCredentials() && this.verified()) return "READY";
    if (this.hasCredentials()) return "WAITING_APPROVAL"; // tem etiqueta, mas a atribuição não foi comprovada
    return this.spec.needsApproval ? "WAITING_APPROVAL" : "WAITING_CREDENTIALS";
  }

  supports(url: string): boolean {
    let host: string;
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      return false;
    }
    const domains = this.allowedDomains();
    return domains.some((d) => host.includes(d));
  }

  health(): ProviderHealth {
    return {
      id: this.id,
      label: this.spec.label,
      state: this.state(),
      enabled: this.enabled(),
      configured: this.hasCredentials(),
      lastLatencyMs: this.lastLatencyMs,
      lastError: this.lastError,
    };
  }

  async resolve(url: string): Promise<ResolvedLink> {
    const started = Date.now();
    const timestamp = new Date().toISOString();
    const state = this.state();

    if (state !== "READY") {
      this.lastLatencyMs = Date.now() - started;
      return {
        originalUrl: url,
        resolvedUrl: url,
        provider: this.id,
        affiliate: false,
        tracking: null,
        timestamp,
        status: "fallback",
        reason: state.toLowerCase(),
        latencyMs: this.lastLatencyMs,
      };
    }

    try {
      const resolvedUrl = this.buildUrl(url);
      const tracking = buildTracking(this.id);
      this.lastLatencyMs = Date.now() - started;
      this.lastError = null;
      return {
        originalUrl: url,
        resolvedUrl,
        provider: this.id,
        affiliate: true,
        tracking,
        timestamp,
        status: "resolved",
        latencyMs: this.lastLatencyMs,
      };
    } catch (err) {
      this.lastError = String(err);
      this.lastLatencyMs = Date.now() - started;
      return {
        originalUrl: url,
        resolvedUrl: url,
        provider: this.id,
        affiliate: false,
        tracking: null,
        timestamp,
        status: "error",
        reason: this.lastError,
        latencyMs: this.lastLatencyMs,
      };
    }
  }

  private buildUrl(url: string): string {
    const { build, strategy } = this.spec;

    if (strategy === "query-param") {
      const u = new URL(url);
      const value = readEnv(build.idEnv);
      if (build.queryParam) u.searchParams.set(build.queryParam, value);
      for (const extra of build.extraParams ?? []) u.searchParams.set(extra.param, readEnv(extra.env));
      return u.toString();
    }

    // redirect-wrap
    const affId = readEnv(build.idEnv);
    const secondary = build.secondaryEnv ? readEnv(build.secondaryEnv) : "";
    const wrap = new URL(build.redirectBase!);
    wrap.searchParams.set("affid", affId);
    if (secondary) wrap.searchParams.set("mid", secondary);
    wrap.searchParams.set("url", url);
    return wrap.toString();
  }
}
