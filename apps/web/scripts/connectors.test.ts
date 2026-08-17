/* Testes dos conectores (Sprint 3): indisponivel, timeout, vazio, auth, dedup, normalizacao. */
import { ExternalConnector } from "../src/engines/connectors/external-base";
import { runConnector } from "../src/engines/connectors/logging";
import { ConnectorAuthError, ConnectorTimeoutError, type HttpClient } from "../src/engines/connectors/http";
import { normalizeMercadoLivre } from "../src/engines/connectors/normalizers/mercadolivre";
import { normalizeOpenFoodFacts } from "../src/engines/connectors/normalizers/openfoodfacts";
import { signShopee, signAliExpress } from "../src/engines/connectors/signing";
import { SearchEngine } from "../src/engines/search/search-engine";
import type { ConnectorRegistry } from "../src/engines/connectors/registry";
import type { MarketplaceConnector } from "../src/engines/connectors/connector";
import type { Product } from "../src/engines/product-index/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  PASS · ${name}`);
  } else {
    failed++;
    console.log(`  FAIL · ${name}`);
  }
}

const mockHttp = (impl: (url: string) => Promise<unknown>): HttpClient => ({
  getJson: (async (url: string) => impl(url)) as HttpClient["getJson"],
  postForm: (async () => ({})) as HttpClient["postForm"],
});

function product(id: string, offers = 1): Product {
  return {
    id,
    title: `Produto ${id}`,
    description: "",
    brand: { id: "b", name: "B", slug: "b" },
    category: { id: "c", name: "C", slug: "c" },
    imageUrl: "https://x/i.png",
    attributes: {},
    rating: 4,
    ratingCount: 10,
    popularity: 10,
    offers: Array.from({ length: offers }).map((_, i) => ({
      id: `${id}-o${i}`,
      store: "Loja",
      connector: "test",
      priceBRL: 100,
      url: "https://x",
      inStock: true,
      freeShipping: false,
      installments: null,
    })),
  };
}

class TestConnector extends ExternalConnector {
  readonly id = "test";
  readonly label = "Test";
  constructor(http: HttpClient, private readonly configured = true) {
    super(http);
  }
  isConfigured(): boolean {
    return this.configured;
  }
  protected async fetchFromPartner(): Promise<Product[]> {
    return this.http.getJson<Product[]>("https://partner/api");
  }
}

function fakeRegistry(connectors: MarketplaceConnector[]): ConnectorRegistry {
  return { active: () => connectors } as unknown as ConnectorRegistry;
}

async function run() {
  console.log("\n[1] Conector indisponivel (sem credenciais) -> nao busca");
  const unavailable = new TestConnector(
    mockHttp(async () => {
      throw new Error("nao deveria chamar a rede");
    }),
    false,
  );
  const r1 = await unavailable.search({ keywords: ["x"] });
  check("retorna [] sem tocar a rede", r1.length === 0);

  console.log("\n[2] Timeout -> degrada com graca (status timeout)");
  const to = await runConnector("test", async () => {
    throw new ConnectorTimeoutError("https://x", 10);
  });
  check("produtos = []", to.products.length === 0);
  check("status = timeout", to.log.status === "timeout");
  check("latencia registrada", typeof to.log.latencyMs === "number");

  console.log("\n[3] Resposta vazia -> status empty");
  const emptyConn = new TestConnector(mockHttp(async () => [] as Product[]));
  const r3 = await emptyConn.search({ keywords: ["x"] });
  check("retorna []", r3.length === 0);
  const emptyRun = await runConnector("test", async () => []);
  check("status = empty", emptyRun.log.status === "empty");

  console.log("\n[4] Erro de autenticacao -> status auth_error, sem quebrar");
  const authConn = new TestConnector(
    mockHttp(async () => {
      throw new ConnectorAuthError(403, "https://x");
    }),
  );
  const r4 = await authConn.search({ keywords: ["x"] });
  check("retorna [] (nao lanca)", r4.length === 0);
  const authRun = await runConnector("test", async () => {
    throw new ConnectorAuthError(401, "https://x");
  });
  check("status = auth_error", authRun.log.status === "auth_error");

  console.log("\n[5] Duplicidade -> SearchEngine deduplica por id (mantem mais ofertas)");
  const connA: MarketplaceConnector = { id: "a", label: "A", isConfigured: () => true, search: async () => [product("ml:1", 1), product("ml:2", 1)] };
  const connB: MarketplaceConnector = { id: "b", label: "B", isConfigured: () => true, search: async () => [product("ml:1", 3)] };
  const se = new SearchEngine(fakeRegistry([connA, connB]));
  const merged = await se.search({ keywords: ["x"] });
  check("2 produtos unicos (ml:1 + ml:2)", merged.length === 2);
  const ml1 = merged.find((p) => p.id === "ml:1");
  check("mantem a versao com mais ofertas (3)", ml1?.offers.length === 3);

  console.log("\n[6] Normalizacao Mercado Livre");
  const meli = normalizeMercadoLivre({
    results: [
      { id: "MLB1", title: "Tenis X", price: 299.9, thumbnail: "http://img/1.jpg", permalink: "https://ml/1", available_quantity: 5, sold_quantity: 42, category_id: "MLB1276", shipping: { free_shipping: true }, attributes: [{ name: "Marca", value_name: "Nike" }] },
      { id: "MLB1", title: "Tenis X dup", price: 310, available_quantity: 1 }, // duplicado -> descartado
      { id: "MLB2", title: "", price: 10 }, // sem titulo -> descartado
      { id: "MLB3", title: "Sem preco", price: undefined as unknown as number }, // sem preco -> descartado
    ],
  });
  check("1 produto valido apos dedup/descartes", meli.length === 1);
  check("id namespaced ml:", meli[0].id === "ml:MLB1");
  check("preco vira oferta", meli[0].offers[0]?.priceBRL === 299.9);
  check("marca extraida dos atributos", meli[0].brand.name === "Nike");
  check("https forcado na imagem", meli[0].imageUrl.startsWith("https:"));
  check("frete gratis mapeado", meli[0].offers[0]?.freeShipping === true);

  console.log("\n[7] Normalizacao Open Food Facts");
  const off = normalizeOpenFoodFacts({
    products: [
      { code: "111", product_name: "Chocolate", brands: "Lindt", image_url: "https://off/1.jpg", categories: "en:Chocolates" },
      { code: "111", product_name: "Chocolate dup" }, // dedup
      { code: "222", product_name: "" }, // sem nome -> descartado
    ],
  });
  check("1 produto valido", off.length === 1);
  check("id namespaced off:", off[0].id === "off:111");
  check("sem ofertas (OFF nao tem preco)", off[0].offers.length === 0);

  console.log("\n[8] Assinatura de requisicoes (preparacao)");
  const sh = signShopee({ partnerId: "123", apiPath: "/api/v2/x", timestamp: 1700000000, partnerKey: "key" });
  check("Shopee HMAC-SHA256 hex(64)", /^[0-9a-f]{64}$/.test(sh));
  const ae = signAliExpress({ app_key: "k", method: "m", timestamp: "1" }, "secret");
  check("AliExpress HMAC-SHA256 hex maiusculo(64)", /^[0-9A-F]{64}$/.test(ae));

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
