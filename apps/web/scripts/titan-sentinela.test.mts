// Teste local da sentinela: central fora → fila; central volta → reenvio; replay não duplica; app nunca trava.
import http from "node:http";
import assert from "node:assert";
const { criarSentinela, filaEmMemoria, assinar } = await import("../src/lib/titan-sentinela.ts");
const recebidos = new Map<string, number>(); let fora = true; let sigOk = 0;
const srv = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
  if (fora) { res.statusCode = 502; return res.end("{}"); }
  const ev = JSON.parse(b); if (assinar("segredo-teste", ev) === ev.sig) sigOk++;
  const n = (recebidos.get(ev.nonce) ?? 0) + 1; recebidos.set(ev.nonce, n);
  res.setHeader("content-type", "application/json"); res.end(JSON.stringify(n > 1 ? { ok: false, erro: "replay" } : { ok: true }));
}); });
await new Promise<void>((r) => srv.listen(0, r));
const url = `http://127.0.0.1:${(srv.address() as any).port}`;
const fila = filaEmMemoria();
const s = criarSentinela({ id: "apolo", fila: () => fila, segredo: () => "segredo-teste", url, timeoutMs: 1000 });
const t0 = Date.now(); await s.relatar("teste", "INFO", "a"); await s.relatar("teste", "INFO", "b");
assert.ok(Date.now() - t0 < 6000, "app não pode travar");
assert.equal((await fila.pendentes(10)).length, 2, "central fora → 2 na fila");
fora = false; const r1 = await s.esvaziar(); assert.equal(r1.entregues, 2); assert.equal((await fila.pendentes(10)).length, 0);
const [x] = [...recebidos.keys()]; await fila.inserir({ nonce: x, kind: "teste", severity: "INFO", title: "a", payload: {}, criado_em: new Date().toISOString() });
const r2 = await s.esvaziar(); assert.equal(r2.entregues, 1, "replay conta como entregue e sai da fila");
assert.equal((await fila.pendentes(10)).length, 0);
await s.relatar("teste", "INFO", "b"); assert.equal(recebidos.size, 2, "agrupamento 60 s");
const quebrada = criarSentinela({ id: "apolo", fila: () => { throw new Error("db fora"); }, segredo: () => "segredo-teste", url });
await quebrada.relatar("teste", "INFO", "c"); // não pode lançar
const desligada = criarSentinela({ id: "apolo", fila: () => fila, segredo: () => "", url }); await desligada.relatar("teste", "INFO", "d");
assert.equal(sigOk, 4, "assinaturas válidas"); srv.close();
console.log("OK sentinela: fila durante queda, reenvio, replay sem duplicar, agrupamento, falha de banco e sem segredo não travam", { unicos: recebidos.size });
