/**
 * TITAN — sentinela do aplicativo (sem dependências). Relata eventos de segurança à central do TITAN.
 *
 * Garantias:
 *  - NUNCA lança e NUNCA bloqueia o app: falha da central só deixa o evento na fila.
 *  - Identidade própria: cada app usa SÓ o seu id + o seu segredo (env TITAN_SENTINELA_SECRET). Sem segredo = desligada.
 *  - Fila durável (banco do próprio app): se a central cair, o evento fica guardado e é reenviado depois.
 *  - Sem duplicação: cada evento tem um nonce fixo; a central recusa nonce repetido ("replay" = já entregue).
 *  - Sem dado pessoal: IP vira um código (HMAC com o segredo da sentinela); nada de senha, token ou e-mail.
 *  - Anti-enxurrada: o mesmo tipo de evento é agrupado por 60 s em cada instância.
 */
import { createHmac, randomBytes } from "crypto";

export type Severidade = "INFO" | "BAIXO" | "MEDIO" | "ALTO" | "CRITICO";
export type ItemFila = { nonce: string; kind: string; severity: Severidade; title: string; payload: Record<string, unknown>; criado_em: string };
export interface FilaTitan {
  inserir(item: ItemFila): Promise<void>;
  pendentes(limite: number): Promise<ItemFila[]>;
  remover(nonces: string[]): Promise<void>;
}
type Resultado = { entregues: number; rejeitados: number; pendentes: number };

const URL_PADRAO = "https://pointyfinch-n8n.cloudfy.live/webhook/titan/ingest";
const SEVERIDADES: Severidade[] = ["INFO", "BAIXO", "MEDIO", "ALTO", "CRITICO"];
const REJEICAO_DEFINITIVA = ["tipo não permitido", "formato inválido", "payload não é JSON", "severidade inválida", "grande demais", "nonce inválido"];

export function filaEmMemoria(): FilaTitan {
  let itens: ItemFila[] = [];
  return {
    async inserir(i) { itens.push(i); if (itens.length > 500) itens = itens.slice(-500); },
    async pendentes(n) { return itens.slice(0, n); },
    async remover(ns) { const s = new Set(ns); itens = itens.filter((i) => !s.has(i.nonce)); },
  };
}

export function assinar(segredo: string, ev: Record<string, unknown>): string {
  const msg = ["v1", ev.sentinel, ev.ts, ev.nonce, ev.kind, ev.severity, ev.title, ev.payload].join("\n");
  return createHmac("sha256", segredo).update(msg, "utf8").digest("hex");
}

export function criarSentinela(cfg: { id: string; fila: () => FilaTitan; segredo?: () => string | undefined; url?: string; timeoutMs?: number }) {
  const segredo = () => (cfg.segredo ? cfg.segredo() : process.env.TITAN_SENTINELA_SECRET)?.trim() || "";
  const url = () => cfg.url || process.env.TITAN_INGEST_URL || URL_PADRAO;
  const ultimos = new Map<string, { at: number; suprimidos: number }>();
  let esvaziando: Promise<Resultado> | null = null;
  let memoria: FilaTitan | null = null;

  async function fila(): Promise<FilaTitan> {
    try { return cfg.fila(); } catch { return (memoria ??= filaEmMemoria()); }
  }

  async function postar(it: ItemFila): Promise<"entregue" | "rejeitado" | "tentar_depois"> {
    const s = segredo();
    const ev: Record<string, unknown> = {
      v: 1, sentinel: cfg.id, ts: Math.floor(Date.now() / 1000), nonce: it.nonce, kind: it.kind, severity: it.severity, title: it.title,
      payload: JSON.stringify({ ...it.payload, _app: cfg.id, _criado_em: it.criado_em }),
    };
    ev.sig = assinar(s, ev);
    try {
      const r = await fetch(url(), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ev), signal: AbortSignal.timeout(cfg.timeoutMs ?? 4000), cache: "no-store" });
      let j: { ok?: boolean; erro?: string } | null = null;
      try { j = await r.json(); } catch { /* corpo vazio */ }
      if (r.ok && j?.ok) return "entregue";
      const erro = j?.erro || `HTTP ${r.status}`;
      if (erro === "replay") return "entregue";
      return REJEICAO_DEFINITIVA.includes(erro) ? "rejeitado" : "tentar_depois";
    } catch { return "tentar_depois"; }
  }

  /** Reenvia o que estiver na fila (o mais antigo primeiro). Para na 1ª falha de rede para não martelar a central. */
  async function esvaziar(limite = 25): Promise<Resultado> {
    if (!segredo()) return { entregues: 0, rejeitados: 0, pendentes: 0 };
    if (esvaziando) return esvaziando;
    esvaziando = (async () => {
      const res: Resultado = { entregues: 0, rejeitados: 0, pendentes: 0 };
      try {
        const f = await fila();
        const itens = await f.pendentes(limite);
        const feitos: string[] = [];
        for (const it of itens) {
          const st = await postar(it);
          if (st === "tentar_depois") break;
          feitos.push(it.nonce);
          if (st === "entregue") res.entregues++; else res.rejeitados++;
        }
        if (feitos.length) await f.remover(feitos);
        res.pendentes = itens.length - feitos.length;
      } catch { /* nunca propaga */ }
      return res;
    })();
    try { return await esvaziando; } finally { esvaziando = null; }
  }

  /** Relata um evento. Nunca lança. `esperarMs` limita quanto a requisição do app espera pela entrega (o resto segue na fila). */
  async function relatar(kind: string, severity: Severidade, title: string, payload: Record<string, unknown> = {}, opts: { agrupar?: string; esperarMs?: number } = {}): Promise<void> {
    try {
      if (!segredo()) return;
      const chave = opts.agrupar ?? `${kind}:${title}`;
      const agora = Date.now();
      const u = ultimos.get(chave);
      if (u && agora - u.at < 60_000) { u.suprimidos++; return; }
      ultimos.set(chave, { at: agora, suprimidos: 0 });
      if (ultimos.size > 500) for (const [k, v] of ultimos) if (agora - v.at > 60_000) ultimos.delete(k);
      const item: ItemFila = {
        nonce: randomBytes(18).toString("base64url"), kind: kind.slice(0, 40), severity: SEVERIDADES.includes(severity) ? severity : "INFO",
        title: title.slice(0, 200), payload: { ...payload, ...(u?.suprimidos ? { agrupados_antes: u.suprimidos } : {}) }, criado_em: new Date(agora).toISOString(),
      };
      try { await (await fila()).inserir(item); }
      catch { (memoria ??= filaEmMemoria()); await memoria.inserir(item); }
      const envio = esvaziar();
      await Promise.race([envio, new Promise((r) => setTimeout(r, opts.esperarMs ?? 2500))]);
    } catch { /* nunca propaga */ }
  }

  /** Para pontos SÍNCRONOS do app: não espera, mas pede à plataforma (Vercel waitUntil) para concluir o envio após a resposta. */
  function relatarAoFundo(...args: Parameters<typeof relatar>): void {
    const p = relatar(...args);
    try {
      const ctx = (globalThis as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } } | undefined>)[Symbol.for("@vercel/request-context")]?.get?.();
      if (ctx?.waitUntil) ctx.waitUntil(p);
    } catch { /* fora da Vercel: segue em segundo plano */ }
  }

  /** Código pseudônimo do IP (não reversível sem o segredo da sentinela). */
  function codigoIp(req: Request): string {
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
    if (!ip || !segredo()) return "";
    return createHmac("sha256", segredo()).update("ip:" + ip).digest("hex").slice(0, 16);
  }

  /** Confere o pulso (header x-titan-pulso = "<ts>.<hmac(segredo, 'pulso\n'+ts)>", ±300 s) — só quem tem o segredo da sentinela. */
  function pulsoValido(req: Request): boolean {
    const s = segredo();
    const h = req.headers.get("x-titan-pulso") || "";
    const [ts, sig] = h.split(".");
    if (!s || !ts || !sig || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
    const calc = createHmac("sha256", s).update("pulso\n" + ts).digest("hex");
    return calc.length === sig.length && createHmac("sha256", "x").update(calc).digest("hex") === createHmac("sha256", "x").update(sig).digest("hex");
  }

  return { id: cfg.id, relatar, relatarAoFundo, esvaziar, codigoIp, pulsoValido, ligada: () => Boolean(segredo()) };
}
