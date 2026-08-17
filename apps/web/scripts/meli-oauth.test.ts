/* Testes do fluxo OAuth do Mercado Livre (login único -> refresh_token). */
import { buildMeliAuthorizeUrl, callbackRedirectUri, randomState } from "../src/engines/connectors/mercadolivre-oauth";

let passed = 0, failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

function run() {
  console.log("\n[1] callbackRedirectUri — mesma origem, path fixo");
  check("monta a URL exata registrada no app ML", callbackRedirectUri("https://web-eosin-eight-91.vercel.app") === "https://web-eosin-eight-91.vercel.app/api/auth/mercadolivre/callback");
  check("funciona para qualquer origem (dev/preview)", callbackRedirectUri("http://localhost:3000") === "http://localhost:3000/api/auth/mercadolivre/callback");

  console.log("\n[2] buildMeliAuthorizeUrl");
  const url = buildMeliAuthorizeUrl({ clientId: "CID123", redirectUri: "https://x/api/auth/mercadolivre/callback", state: "abc" });
  const parsed = new URL(url);
  check("aponta para auth.mercadolivre.com.br", parsed.origin === "https://auth.mercadolivre.com.br");
  check("response_type=code", parsed.searchParams.get("response_type") === "code");
  check("client_id preservado", parsed.searchParams.get("client_id") === "CID123");
  check("redirect_uri preservado (nao reescapado)", parsed.searchParams.get("redirect_uri") === "https://x/api/auth/mercadolivre/callback");
  check("state preservado", parsed.searchParams.get("state") === "abc");

  console.log("\n[3] randomState — imprevisível, sem caracteres perigosos p/ URL");
  const s1 = randomState();
  const s2 = randomState();
  check("gera valores diferentes", s1 !== s2);
  check("sem hifens (evita conflito visual em querystring)", !s1.includes("-"));
  check("tamanho razoável (>= 8 chars)", s1.length >= 8);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
