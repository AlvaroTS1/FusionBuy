/**
 * Kernel · Logger
 * Log estruturado simples (JSON em producao, legivel em dev).
 */
import { config } from "./config";

type Level = "debug" | "info" | "warn" | "error";

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel: Level = config.env === "production" ? "info" : "debug";

function emit(level: Level, msg: string, meta?: Record<string, unknown>) {
  if (order[level] < order[minLevel]) return;
  const entry = { ts: new Date().toISOString(), level, msg, ...(meta ?? {}) };
  const line =
    config.env === "production"
      ? JSON.stringify(entry)
      : `[${level.toUpperCase()}] ${msg}${meta ? " " + JSON.stringify(meta) : ""}`;
  // eslint-disable-next-line no-console
  (level === "error" ? console.error : console.log)(line);
}

export const logger = {
  debug: (m: string, meta?: Record<string, unknown>) => emit("debug", m, meta),
  info: (m: string, meta?: Record<string, unknown>) => emit("info", m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => emit("warn", m, meta),
  error: (m: string, meta?: Record<string, unknown>) => emit("error", m, meta),
  child: (scope: string) => ({
    debug: (m: string, meta?: Record<string, unknown>) => emit("debug", `[${scope}] ${m}`, meta),
    info: (m: string, meta?: Record<string, unknown>) => emit("info", `[${scope}] ${m}`, meta),
    warn: (m: string, meta?: Record<string, unknown>) => emit("warn", `[${scope}] ${m}`, meta),
    error: (m: string, meta?: Record<string, unknown>) => emit("error", `[${scope}] ${m}`, meta),
  }),
};

export type Logger = typeof logger;
