/*
 * Mercado de busca (02/12/2026): eBay EUA fora da busca/ranking padrão do
 * Brasil, sem apagar integração nem credenciais; reativável.
 */
import { ConnectorRegistry, isSearchableInMarket } from "../src/engines/connectors/registry";
import { MemoryProductRepository } from "../src/engines/product-index/memory-repository";

let passed = 0, failed = 0;
const check = (n: string, c: boolean) => { if (c) { passed++; console.log(`  PASS · ${n}`); } else { failed++; console.log(`  FAIL · ${n}`); } };

process.env.EBAY_CLIENT_ID = "id-teste";
process.env.EBAY_CLIENT_SECRET = "secret-teste";
delete process.env.SEARCH_INTERNATIONAL_SOURCES;

const reg = new ConnectorRegistry(new MemoryProductRepository());
const ids = (m?: "BR" | "international") => reg.active(m).map((c) => c.id);

console.log("\n[1] Brasil (padrão)");
check("eBay com credenciais continua CONFIGURADO", reg.status().find((s) => s.id === "ebay")?.configured === true);
check("... mas fora da busca padrão (searchable=false)", reg.status().find((s) => s.id === "ebay")?.searchable === false);
check("eBay não está entre os conectores ativos da busca BR", !ids().includes("ebay"));
check("fontes brasileiras continuam (seed sempre)", ids().includes("seed"));
check("Awin feed é pesquisável no BR", isSearchableInMarket("awin-feed"));
check("AliExpress (internacional COM comissão) é pesquisável no BR", isSearchableInMarket("aliexpress"));
check("credenciais do eBay intactas", process.env.EBAY_CLIENT_ID === "id-teste" && process.env.EBAY_CLIENT_SECRET === "secret-teste");

console.log("\n[2] Reativação");
check("modalidade internacional inclui o eBay", ids("international").includes("ebay"));
process.env.SEARCH_INTERNATIONAL_SOURCES = "ebay";
check("SEARCH_INTERNATIONAL_SOURCES=ebay religa no BR", ids().includes("ebay"));
process.env.SEARCH_INTERNATIONAL_SOURCES = "aliexpress";
check("liberar outra fonte não religa o eBay", !ids().includes("ebay"));
delete process.env.SEARCH_INTERNATIONAL_SOURCES;
check("total de conectores do status inalterado (12)", reg.status().length === 12);

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
if (failed > 0) process.exit(1);
