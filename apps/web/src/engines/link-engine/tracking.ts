/**
 * Fusion Commerce Link Engine™ · Tracking (Sprint 13)
 * Gera o identificador de clique/tracking anexado a um link resolvido.
 * Puro e determinístico (função geradora injetável para testes).
 */
import type { TrackingInfo } from "./types";

export type IdGenerator = () => string;

let seq = 0;
export const defaultIdGenerator: IdGenerator = () => {
  seq++;
  return globalThis.crypto?.randomUUID?.() ?? `clk-${Date.now()}-${seq}`;
};

export function buildTracking(providerId: string, subId?: string, idGen: IdGenerator = defaultIdGenerator): TrackingInfo {
  return { clickId: idGen(), provider: providerId, subId };
}
