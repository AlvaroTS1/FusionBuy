/* Evidencia ao vivo: pipeline de ingestao com dados REAIS (Open Food Facts). */
process.env.FEATURE_OPENFOODFACTS = "on"; // habilita a fonte real para a evidencia

import { MemoryProductRepository } from "../src/engines/product-index/memory-repository";
import { ConnectorRegistry } from "../src/engines/connectors/registry";
import { SearchEngine } from "../src/engines/search/search-engine";
import { rank } from "../src/engines/ranking/ranking-engine";

async function run() {
  const repo = new MemoryProductRepository();
  const registry = new ConnectorRegistry(repo);

  console.log("\n=== RELATORIO DE INTEGRACAO (status efetivo) ===");
  for (const r of registry.report()) {
    console.log(
      `  ${r.label.padEnd(18)} api:${r.officialApi ? "sim" : "nao "} afil:${r.affiliateProgram ? "sim" : "nao "} feed:${r.productFeed ? "sim" : "nao "} -> ${r.effectiveStatus}`,
    );
  }

  console.log("\n=== CONECTORES ATIVOS AGORA ===");
  console.log("  " + registry.active().map((c) => c.label).join(", "));

  console.log("\n=== BUSCA REAL: 'chocolate' (fonte ao vivo) ===");
  const search = new SearchEngine(registry);
  const t0 = Date.now();
  const products = await search.search({ keywords: ["chocolate"] });
  console.log(`  total agregado (todas as fontes): ${products.length} em ${Date.now() - t0}ms`);

  const ranked = rank(products, "relevance");
  console.log("  top 5 (normalizados, deduplicados, ranqueados):");
  ranked.slice(0, 5).forEach((r, i) => {
    console.log(`   ${i + 1}. [${r.product.id.split(":")[0]}] ${r.product.title} — ${r.product.brand.name}`);
  });

  const real = products.filter((p) => p.id.startsWith("off:"));
  console.log(`\n  ${real.length} produtos vindos de fonte REAL (Open Food Facts).`);
  if (real.length === 0) {
    console.log("  (sem retorno — verifique conectividade)");
    process.exit(1);
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
