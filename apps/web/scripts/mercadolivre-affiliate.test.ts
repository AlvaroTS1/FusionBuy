/*
 * Mercado Livre no Fusion Buy (02/12/2026): programa de afiliados primeiro,
 * API de desenvolvedor fora do comparador sem autorização expressa do ML.
 * Ver docs/INTEGRACAO_AFILIADOS_MERCADO_LIVRE.md.
 */
import { MercadoLivreConnector } from "../src/engines/connectors/mercadolivre-connector";
import { buildMercadoLivreSearchUrl, matchMercadoLivreSearch, mercadoLivreSearchTerms } from "../src/engines/connectors/mercadolivre-search";
import { sourceInfo } from "../src/engines/connectors/source-info";

/** Provedor que nunca aplica afiliado (estado padrão: sem etiqueta). */
const inertProvider = () => ({ resolve: async (url: string) => ({ originalUrl: url, resolvedUrl: url, provider: "mercadolivre", affiliate: false, tracking: null, timestamp: "", status: "fallback" as const, latencyMs: 0 }) }) as never;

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

  console.log("\n[2] Correspondência: a busca do usuário vira o termo certo no ML");
  check("tira faixa de preço 'até R$ 500'", mercadoLivreSearchTerms("tênis de corrida até R$ 500") === "tênis de corrida");
  check("tira 'por menos de 300 reais'", mercadoLivreSearchTerms("fone bluetooth por menos de 300 reais") === "fone bluetooth");
  check("tira 'R$ 3.000'", mercadoLivreSearchTerms("notebook para trabalho R$ 3.000") === "notebook para trabalho");
  check("mantém números do produto (tv 55 polegadas)", mercadoLivreSearchTerms("smart TV 55 polegadas") === "smart TV 55 polegadas");
  check("mantém modelo (iPhone 15, RTX 4060)", mercadoLivreSearchTerms("iPhone 15") === "iPhone 15" && mercadoLivreSearchTerms("placa RTX 4060") === "placa RTX 4060");
  check("remove pontuação solta", mercadoLivreSearchTerms("air fryer!!! (5 litros)") === "air fryer 5 litros");
  check("só orçamento -> nenhum termo -> sem atalho", (await matchMercadoLivreSearch("até R$ 500", inertProvider())) === null);

  console.log("\n[3] URL de destino: busca pública oficial, sem parâmetro de afiliado");
  const plain = await matchMercadoLivreSearch("Fone Bluetooth JBL até R$ 400", inertProvider());
  const u = new URL(plain!.url);
  check("host lista.mercadolivre.com.br", u.hostname === "lista.mercadolivre.com.br");
  check("caminho com termos em hífen e minúsculas", u.pathname === "/fone-bluetooth-jbl");
  check("acentos codificados corretamente", buildMercadoLivreSearchUrl("tênis nike") === "https://lista.mercadolivre.com.br/t%C3%AAnis-nike");
  check("nenhum matt_word/matt_tool na URL sem comprovação", !u.search.includes("matt_"));

  console.log("\n[4] Identificação de afiliado: só com etiqueta + comissão comprovada");
  process.env.MELI_LINK_AFFILIATE_TAG = "etiquetafusion";
  process.env.MELI_LINK_AFFILIATE_TOOL = "98765432";
  const unverified = await matchMercadoLivreSearch("air fryer");
  check("com etiqueta mas SEM MELI_AFFILIATE_VERIFIED -> monetized=false", unverified!.monetized === false);
  check("... e a URL continua sem parâmetros de afiliado", !unverified!.url.includes("matt_"));
  process.env.MELI_AFFILIATE_VERIFIED = "true";
  const verified = await matchMercadoLivreSearch("air fryer");
  const vu = new URL(verified!.url);
  check("com comprovação -> monetized=true", verified!.monetized === true);
  check("matt_word e matt_tool da conta anexados", vu.searchParams.get("matt_word") === "etiquetafusion" && vu.searchParams.get("matt_tool") === "98765432");
  check("destino preservado (mesma busca)", vu.hostname === "lista.mercadolivre.com.br" && vu.pathname === "/air-fryer");
  process.env.MELI_AFFILIATE_VERIFIED = "sim";
  check("só 'true' conta como comprovado", (await matchMercadoLivreSearch("air fryer"))!.monetized === false);
  delete process.env.MELI_LINK_AFFILIATE_TAG;
  delete process.env.MELI_LINK_AFFILIATE_TOOL;
  delete process.env.MELI_AFFILIATE_VERIFIED;

  console.log("\n[5] Ausência de comissão quando não comprovada");
  const failing = { resolve: async () => { throw new Error("falha"); } };
  const onError = await matchMercadoLivreSearch("cadeira gamer", failing as never);
  check("erro no Link Engine -> link comum, monetized=false", onError!.monetized === false && !onError!.url.includes("matt_"));
  const fake = { resolve: async (url: string) => ({ originalUrl: url, resolvedUrl: url + "?matt_word=x", provider: "mercadolivre", affiliate: false, tracking: null, timestamp: "", status: "fallback" as const, latencyMs: 0 }) };
  const notAffiliate = await matchMercadoLivreSearch("cadeira gamer", fake as never);
  check("se o provedor não confirma affiliate=true, a URL dele é ignorada", notAffiliate!.monetized === false && !notAffiliate!.url.includes("matt_"));
  check("fonte mercadolivre-search declarada sem comissão", sourceInfo("mercadolivre-search").monetized === false);
  check("conector da API continua sem comissão", sourceInfo("mercadolivre").monetized === false);

  console.log("\n[6] Formato validado pelo dono (link do painel, 01/12/2026)");
  // Link oficial testado: mercadolivre.com.br/social/saal9256152?matt_word=saal9256152&matt_tool=67684370&forceInApp=true&ref=<assinado>
  const VALIDATED = new URL("https://www.mercadolivre.com.br/social/saal9256152?matt_word=saal9256152&matt_tool=67684370&forceInApp=true");
  process.env.MELI_LINK_AFFILIATE_TAG = VALIDATED.searchParams.get("matt_word")!;
  process.env.MELI_LINK_AFFILIATE_TOOL = VALIDATED.searchParams.get("matt_tool")!;
  process.env.MELI_AFFILIATE_VERIFIED = "true";
  for (const [q, path] of [["fone bluetooth JBL até R$ 300", "/fone-bluetooth-jbl"], ["air fryer 4L 220V", "/air-fryer-4l-220v"], ["tênis de corrida", "/t%C3%AAnis-de-corrida"]] as const) {
    const m = (await matchMercadoLivreSearch(q))!;
    const mu = new URL(m.url);
    check(`"${q}" → botão automático com afiliado`, m.monetized === true && mu.hostname === "lista.mercadolivre.com.br" && mu.pathname === path);
    check(`"${q}" → matt_word/matt_tool idênticos ao link validado`, mu.searchParams.get("matt_word") === "saal9256152" && mu.searchParams.get("matt_tool") === "67684370");
    check(`"${q}" → nenhum 'ref' inventado (é assinado pelo painel)`, !mu.searchParams.has("ref"));
  }
  delete process.env.MELI_LINK_AFFILIATE_TAG;
  delete process.env.MELI_LINK_AFFILIATE_TOOL;
  delete process.env.MELI_AFFILIATE_VERIFIED;

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
