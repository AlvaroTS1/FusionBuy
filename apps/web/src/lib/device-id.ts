"use client";

/**
 * Device ID (Release Candidate 1.0 — Objetivo 4)
 * Identifica o dispositivo/navegador ANTES do login — cada localStorage já é
 * naturalmente isolado por dispositivo; este id só dá um rótulo estável a
 * essa memória local, útil pra depuração e para o merge no login.
 */
const KEY = "fusion.device-id.v1";

export function getDeviceId(): string {
  if (typeof window === "undefined") return "server";
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = globalThis.crypto?.randomUUID?.() ?? `device-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return "unknown";
  }
}
