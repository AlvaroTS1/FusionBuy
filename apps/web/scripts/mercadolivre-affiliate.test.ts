/*
 * Mercado Livre no Fusion Buy (02/12/2026): programa de afiliados primeiro,
 * API de desenvolvedor fora do comparador sem autorização expressa do ML.
 * Ver docs/INTEGRACAO_AFILIADOS_MERCADO_LIVRE.md.
 */
import { MercadoLivreConnector } from "../src/engines/connectors/mercadolivre-connector";

let passed = 0, failed = 0;
const check = (n: string, c: boolean) => { if (c) { passed++; console.log(`  PASS · ${n}`); } else { failed++; console.log(`  FAIL · ${n}`); } };

async function main() {
  console.log("\n[1] API de desenvolvedor fora do comparador (Termos, cl. 2 e 5.2)");
  process.env.MELI_CLIENT_ID = "id-teste";
  process.env.MELI_CLIENT_SECRET = "secret-teste";
  process.env.MELI_REFRESH_TOKEN = "TG-teste";
  delete process.env.MELI_API_COMPARATOR_AUTHORIZED;
  // config é lido na importação; o conector consulta a flag a cada chamada.
  let calls = 0;
  const http = { getJson: async () => { calls++; return { results: [] }; }, postForm: async () => { calls++; return { access_token: "x", expires_in: 3600 }; } };
  const conn = new MercadoLivreConnector(http as never);
  check("sem autorização expressa -> desligado", conn.isConfigured() === false);
  const res = await conn.search({ keywords: ["fone"] });
  check("busca não chama a API (0 chamadas) e devolve []", res.length === 0 && calls === 0);
  process.env.MELI_API_COMPARATOR_AUTHORIZED = "sim";
  check("só o valor exato 'true' autoriza", MercadoLivreConnector.comparatorUseAuthorized() === false);
  process.env.MELI_API_COMPARATOR_AUTHORIZED = "true";
  check("com MELI_API_COMPARATOR_AUTHORIZED=true a autorização é reconhecida", MercadoLivreConnector.comparatorUseAuthorized() === true);
  delete process.env.MELI_API_COMPARATOR_AUTHORIZED;

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
