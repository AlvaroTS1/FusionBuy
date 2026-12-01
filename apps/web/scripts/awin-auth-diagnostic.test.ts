import { describeTokenShape, diagnoseAwinAuth } from "../src/engines/connectors/awin/auth-diagnostic";

let passed = 0, failed = 0;
const check = (n: string, c: boolean) => { if (c) { passed++; console.log(`  PASS · ${n}`); } else { failed++; console.log(`  FAIL · ${n}`); } };
const reply = (status: number, body: unknown = null) => ({ status, json: async () => body });

async function main() {
  const shape = describeTokenShape(' "abc" ');
  check("detecta espaço e aspas", shape.hasOuterWhitespace && shape.hasQuotes && shape.length === 7);
  check("formato não contém o valor", !JSON.stringify(shape).includes("abc"));

  const ok = await diagnoseAwinAuth({ token: "t", publisherId: "123" }, async (u) => (u.includes("/accounts") ? reply(200, { accounts: [{ accountId: 123 }] }) : reply(200, [])));
  check("200/200 -> ok", ok.verdict === "ok" && ok.publisherVisibleToToken === true);

  const exp = await diagnoseAwinAuth({ token: "t", publisherId: "123" }, async () => reply(401));
  check("401 com token limpo -> inválido/expirado", exp.verdict === "token_invalid_or_expired");

  const fmt = await diagnoseAwinAuth({ token: "t ", publisherId: "123" }, async () => reply(401));
  check("401 com espaço -> problema de formato", fmt.verdict === "token_format_issue");

  const mis = await diagnoseAwinAuth({ token: "t", publisherId: "123" }, async (u) => (u.includes("/accounts") ? reply(200, { accounts: [{ accountId: 9 }] }) : reply(403)));
  check("publisher fora das contas do token -> mismatch", mis.verdict === "publisher_mismatch");

  let calls = 0;
  const none = await diagnoseAwinAuth({ token: "", publisherId: "123" }, async () => { calls++; return reply(200); });
  check("sem token -> missing_credentials, sem chamada", none.verdict === "missing_credentials" && calls === 0);

  const net = await diagnoseAwinAuth({ token: "t", publisherId: "123" }, async () => { throw new Error("down"); });
  check("erro de rede -> network_error", net.verdict === "network_error");

  const diag = await diagnoseAwinAuth({ token: "SEGREDO123", publisherId: "123" }, async () => reply(401));
  check("diagnóstico nunca contém o token", !JSON.stringify(diag).includes("SEGREDO123"));

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed) process.exit(1);
}
main();
