/* Testes do conector oficial Apple/iTunes (Sprint 8). */
import { normalizeItunes } from "../src/engines/connectors/normalizers/itunes";
import { AppleConnector } from "../src/engines/connectors/apple-connector";
import type { HttpClient } from "../src/engines/connectors/http";

let passed = 0, failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

const SAMPLE = {
  resultCount: 4,
  results: [
    { wrapperType: "track", kind: "song", trackId: 1, trackName: "Yellow", artistName: "Coldplay", primaryGenreName: "Rock", artworkUrl100: "http://is/a/100x100bb.jpg", trackPrice: 2.9, currency: "BRL", trackViewUrl: "https://music.apple.com/br/1" },
    { wrapperType: "collection", collectionId: 2, collectionName: "Parachutes", artistName: "Coldplay", primaryGenreName: "Rock", artworkUrl100: "https://is/b/100x100bb.jpg", collectionPrice: 19.9, currency: "BRL", collectionViewUrl: "https://music.apple.com/br/2" },
    { wrapperType: "track", kind: "podcast", trackId: 3, trackName: "Sem preço", artistName: "X", trackPrice: null, collectionPrice: null },
    { wrapperType: "track", trackId: 1, trackName: "dup" },
  ],
};

const mockHttp = (impl: (url: string) => Promise<unknown>): HttpClient => ({
  getJson: (async (url: string) => impl(url)) as HttpClient["getJson"],
  postForm: (async () => ({})) as HttpClient["postForm"],
});

async function run() {
  console.log("\n[1] Normalização iTunes (dados reais -> Product canônico)");
  const products = normalizeItunes(SAMPLE);
  check("2 produtos válidos (descarta sem preço + dedup)", products.length === 2);
  check("id namespaced apple:", products[0].id === "apple:1");
  check("preço BRL vira oferta", products[0].offers[0].priceBRL === 2.9);
  check("loja = Apple / iTunes", products[0].offers[0].store === "Apple / iTunes");
  check("link de compra real preservado", products[0].offers[0].url === "https://music.apple.com/br/1");
  check("imagem upscale 600x600 + https", products[0].imageUrl === "https://is/a/600x600bb.jpg");
  check("marca = artista", products[0].brand.name === "Coldplay");

  console.log("\n[2] Adapter Apple");
  const apple = new AppleConnector(mockHttp(async () => SAMPLE));
  check("estado READY (sem credenciais)", apple.state() === "READY");
  check("isConfigured (ativo por padrão)", apple.isConfigured() === true);
  const res = await apple.search({ keywords: ["coldplay"] });
  check("search retorna produtos reais", res.length === 2 && res.every((p) => p.id.startsWith("apple:")));
  const capped = await apple.search({ keywords: ["coldplay"], priceMax: 5 });
  check("respeita priceMax (só <= R$5)", capped.length === 1 && capped[0].id === "apple:1");
  const health = await apple.health();
  check("health = READY/autenticado (auth NONE)", health.state === "READY" && health.authenticated === true);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => { console.error(e); process.exit(1); });
