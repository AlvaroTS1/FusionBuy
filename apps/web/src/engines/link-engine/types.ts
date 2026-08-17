/**
 * Fusion Commerce Link Engine™ · Contratos (Sprint 13)
 * Motor NOVO e totalmente desacoplado: resolve QUALQUER url de compra para a
 * melhor url final (oficial ou afiliada), sem que nenhuma outra parte do
 * sistema saiba disso. Nunca lança, nunca bloqueia, nunca exige credencial.
 *
 * Regra de ouro: o resto do Fusion Buy consumiria apenas `resolvedUrl` — o
 * motor decide sozinho se existe (ou não) um provedor de afiliados por trás.
 */

export type LinkProviderState = "READY" | "WAITING_CREDENTIALS" | "WAITING_APPROVAL" | "DISABLED" | "ERROR";

export type LinkStrategy = "query-param" | "redirect-wrap";

export interface LinkCapabilities {
  affiliateLink: boolean;
  commission: boolean;
  deepLink: boolean;
}

export interface TrackingInfo {
  clickId: string;
  provider: string;
  subId?: string;
}

export type ResolveStatus = "resolved" | "fallback" | "error";

export interface ResolvedLink {
  originalUrl: string;
  resolvedUrl: string;
  provider: string | null;
  affiliate: boolean;
  tracking: TrackingInfo | null;
  timestamp: string; // ISO
  status: ResolveStatus;
  latencyMs: number;
  /** motivo do fallback/erro (nunca contém segredo ou dado sensível). */
  reason?: string;
}

export interface ProviderHealth {
  id: string;
  label: string;
  state: LinkProviderState;
  enabled: boolean;
  configured: boolean;
  lastLatencyMs: number | null;
  lastError: string | null;
}

/**
 * Interface universal — TODO provedor de link implementa exatamente isto.
 * Nenhum provedor conhece credenciais de outro; nenhum provedor conhece a UI,
 * o Search, o Decision ou qualquer outro motor.
 */
export interface LinkProvider {
  readonly id: string;
  providerName(): string;
  supports(url: string): boolean;
  resolve(url: string): Promise<ResolvedLink>;
  health(): ProviderHealth;
  capabilities(): LinkCapabilities;
}
