import { matchAliExpressSearch } from "../src/engines/connectors/aliexpress-search";

let passed = 0, failed = 0;
const check = (n: string, c: boolean) => { if (c) { passed++; console.log(`  PASS · ${n}`); } else { failed++; console.log(`  FAIL · ${n}`); } };

const m = matchAliExpressSearch("  fone   bluetooth ", "12345");
check("gera atalho com publisher", m !== null && m.query === "fone bluetooth");
const u = new URL(m!.affiliateUrl);
check("deeplink Awin cread.php", u.origin === "https://www.awin1.com" && u.pathname === "/cread.php");
check("awinmid 18879 e awinaffid do publisher", u.searchParams.get("awinmid") === "18879" && u.searchParams.get("awinaffid") === "12345");
check("destino é a busca em português do AliExpress", u.searchParams.get("ued") === "https://pt.aliexpress.com/wholesale?SearchText=fone%20bluetooth");
check("sem publisher -> sem atalho (nunca link sem comissão)", matchAliExpressSearch("fone", null) === null);
check("busca vazia -> sem atalho", matchAliExpressSearch(" ", "1") === null);
process.env.AWIN_PUBLISHER_ID = "abc";
check("publisher não numérico no ambiente é recusado", matchAliExpressSearch("fone") === null);
check("busca longa é cortada em 100 caracteres", matchAliExpressSearch("a".repeat(300), "1")!.query.length === 100);

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed) process.exit(1);
