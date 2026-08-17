/**
 * Connectors · HTTP client (com timeout + erros tipados)
 * Compartilhado pelos conectores externos. Injetavel para testes (HttpClient).
 * Sem raspagem: usado apenas contra APIs/endpoints oficiais autorizados.
 */

export class ConnectorTimeoutError extends Error {
  constructor(url: string, ms: number) {
    super(`timeout apos ${ms}ms: ${url}`);
    this.name = "ConnectorTimeoutError";
  }
}

export class ConnectorAuthError extends Error {
  constructor(public readonly status: number, url: string) {
    super(`falha de autenticacao (${status}): ${url}`);
    this.name = "ConnectorAuthError";
  }
}

export class ConnectorHttpError extends Error {
  constructor(public readonly status: number, url: string) {
    super(`erro http (${status}): ${url}`);
    this.name = "ConnectorHttpError";
  }
}

export interface HttpRequest {
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface HttpClient {
  getJson<T>(url: string, req?: HttpRequest): Promise<T>;
  postForm<T>(url: string, body: Record<string, string>, req?: HttpRequest): Promise<T>;
}

const DEFAULT_TIMEOUT = 6000;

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

export const defaultHttp: HttpClient = {
  async getJson<T>(url: string, req: HttpRequest = {}): Promise<T> {
    const res = await withTimeout(
      url,
      { method: "GET", headers: { accept: "application/json", ...(req.headers ?? {}) } },
      req.timeoutMs ?? DEFAULT_TIMEOUT,
    );
    raiseForStatus(res, url);
    return (await res.json()) as T;
  },

  async postForm<T>(url: string, body: Record<string, string>, req: HttpRequest = {}): Promise<T> {
    const res = await withTimeout(
      url,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json", ...(req.headers ?? {}) },
        body: new URLSearchParams(body).toString(),
      },
      req.timeoutMs ?? DEFAULT_TIMEOUT,
    );
    raiseForStatus(res, url);
    return (await res.json()) as T;
  },
};
