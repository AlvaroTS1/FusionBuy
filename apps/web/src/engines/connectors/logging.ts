/**
 * Connectors · Instrumentacao
 * Envolve a busca de cada conector para registrar: provedor, status, quantidade,
 * latencia e falhas. Nao altera o SearchEngine — a medicao vive no nivel do conector.
 */
import { logger } from "@/kernel/logger";
import type { Product } from "@/engines/product-index/types";
import { ConnectorAuthError, ConnectorTimeoutError } from "./http";

const log = logger.child("connector");

export type ConnectorStatusResult = "ok" | "empty" | "timeout" | "auth_error" | "error";

export interface ConnectorRunLog {
  connector: string;
  status: ConnectorStatusResult;
  count: number;
  latencyMs: number;
  error?: string;
}

export interface ConnectorRun {
  products: Product[];
  log: ConnectorRunLog;
}

/** Executa fn medindo tempo e classificando o resultado. Nunca lanca. */
export async function runConnector(connector: string, fn: () => Promise<Product[]>): Promise<ConnectorRun> {
  const start = Date.now();
  try {
    const products = await fn();
    const latencyMs = Date.now() - start;
    const status: ConnectorStatusResult = products.length > 0 ? "ok" : "empty";
    log.info(`${connector} ${status}`, { connector, status, count: products.length, latencyMs });
    return { products, log: { connector, status, count: products.length, latencyMs } };
  } catch (err) {
    const latencyMs = Date.now() - start;
    let status: ConnectorStatusResult = "error";
    if (err instanceof ConnectorTimeoutError) status = "timeout";
    else if (err instanceof ConnectorAuthError) status = "auth_error";
    const message = err instanceof Error ? err.message : String(err);
    log.warn(`${connector} ${status}`, { connector, status, latencyMs, error: message });
    return { products: [], log: { connector, status, count: 0, latencyMs, error: message } };
  }
}
