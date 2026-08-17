/**
 * Awin · HTTP com autenticação Bearer (Sprint 15)
 * Reaproveita os erros tipados já existentes (@/engines/connectors/http) para
 * manter semântica de erro consistente com o resto do sistema — sem alterar
 * aquele arquivo (o Link Builder exige POST com corpo JSON, que o HttpClient
 * compartilhado não oferece hoje).
 */
import { ConnectorAuthError, ConnectorHttpError, ConnectorTimeoutError } from "@/engines/connectors/http";

const DEFAULT_TIMEOUT = 8000;

export interface AwinHttp {
  getJson<T>(url: string, token: string, timeoutMs?: number): Promise<T>;
  postJson<T>(url: string, token: string, body: unknown, timeoutMs?: number): Promise<T>;
  getText(url: string, token: string, timeoutMs?: number): Promise<string>;
}

async function withTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw new ConnectorTimeoutError(url, timeoutMs);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function raiseForStatus(res: Response, url: string) {
  if (res.status === 401 || res.status === 403) throw new ConnectorAuthError(res.status, url);
  if (!res.ok) throw new ConnectorHttpError(res.status, url);
}

export const awinHttp: AwinHttp = {
  async getJson<T>(url: string, token: string, timeoutMs = DEFAULT_TIMEOUT): Promise<T> {
    const res = await withTimeout(url, { method: "GET", headers: { authorization: `Bearer ${token}`, accept: "application/json" } }, timeoutMs);
    raiseForStatus(res, url);
    return (await res.json()) as T;
  },

  async postJson<T>(url: string, token: string, body: unknown, timeoutMs = DEFAULT_TIMEOUT): Promise<T> {
    const res = await withTimeout(
      url,
      {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify(body),
      },
      timeoutMs,
    );
    raiseForStatus(res, url);
    return (await res.json()) as T;
  },

  async getText(url: string, token: string, timeoutMs = DEFAULT_TIMEOUT): Promise<string> {
    const res = await withTimeout(url, { method: "GET", headers: { authorization: `Bearer ${token}` } }, timeoutMs);
    raiseForStatus(res, url);
    return res.text();
  },
};
