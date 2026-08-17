/**
 * Kernel · Errors + Result
 * Erros de dominio semanticos e um tipo Result<T> para casos de uso.
 */

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string, cause?: unknown) {
    super("VALIDATION_ERROR", message, 422, cause);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Recurso nao encontrado") {
    super("NOT_FOUND", message, 404);
  }
}

export class UpstreamError extends AppError {
  constructor(message: string, cause?: unknown) {
    super("UPSTREAM_ERROR", message, 502, cause);
  }
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: AppError };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = <T = never>(error: AppError): Result<T> => ({ ok: false, error });

/** Converte qualquer erro em uma resposta JSON segura para a borda HTTP. */
export function toHttp(error: unknown): { status: number; body: { error: { code: string; message: string } } } {
  if (error instanceof AppError) {
    return { status: error.status, body: { error: { code: error.code, message: error.message } } };
  }
  return { status: 500, body: { error: { code: "INTERNAL", message: "Erro interno" } } };
}
