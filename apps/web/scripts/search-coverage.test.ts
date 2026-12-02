/*
 * Cobertura de Busca (02/12/2026) — recuperação em cascata sem perder precisão.
 *
 * Mini-catálogo com títulos REAIS vistos na produção em 02/12 (sondagem da
 * API) e um Prisma falso que avalia o `where` (AND/OR/contains insensitive/
 * faixa de preço) — prova a consulta SQL sem banco.
 */
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://u:p@localhost:5432/db";
import { PrismaFeedStore } from "../src/engines/feed/store";
import { accentVariants, phraseWords } from "../src/engines/query/lexicon";
import { validateResults } from "../src/engines/search-quality";
import { modelCodeIn } from "../src/engines/query/text-match";
import { assessRelevance, buildQueryProfile } from "../src/lib/relevance-ranking";

const prodOf = (title: string) => ({ id: title, title, description: "", brand: { id: "", name: "", slug: "" }, category: { id: "", name: "", slug: "" }, imageUrl: "", attributes: {}, rating: 4, ratingCount: 1, popularity: 1, offers: [{ id: "o", store: "x", connector: "awin-feed", priceBRL: 100, url: "", inStock: true, freeShipping: false, installments: null }] } as any);

let passed = 0, failed = 0;
const check = (n: string, c: boolean) => { if (c) { passed++; console.log(`  PASS · ${n}`); } else { failed++; console.log(`  FAIL · ${n}`); } };

type Row = { id: string; merchantKey: string; merchantName: string; externalId: string; gtin: null; title: string; description: string; brand: string; category: string; priceBRL: number; imageUrl: string; deeplink: string; inStock: boolean };
let seq = 0;
const row = (title: string, brand: string, priceBRL: number, category = ""): Row => {
  seq++;
  return { id: `r${seq}`, merchantKey: "m", merchantName: "Loja", externalId: `e${seq}`, gtin: null, title, description: "", brand, category, priceBRL, imageUrl: "", deeplink: "https://x", inStock: true };
};

const CATALOG: Row[] = [
  row("Console Playstation 5 Sony CFI-2014 Slim Bundle 1 Com Leitor Mídia SSD", "PlayStation", 3999),
  row("Placa de vídeo - Inno3D GeForce RTX 5060 (8GB / PCI-E) - Twin X2 Dual Slot", "Inno3D", 3058.81),
  row("Placa de vídeo - Inno3D GeForce RTX 5050 (8GB / PCI-E) - Twin X2 OC", "Inno3D", 2541.16),
  row("Fone de Ouvido / Headphones JBL Tune T520BTB Bluetooth Pure Bass com Microfone", "JBL", 300.99),
  row("Notebook Asus VivoBook 15, 13ªGer, Intel® Core™ i5, 8GB, 512GB SSD, W11 Home", "ASUS", 2899),
  row("Notebook Acer Aspire i5 A515-57-55B8 - Tela 15.6\", Intel Core i5-12450H", "Acer", 2979),
  row("Mochila Notebook Executiva Moderna Universitária Trabalho Escola", "Generic", 120),
  row("Mochila De Costas Executiva Escolar Faculdade Trabalho Notebook", "Generic", 99),
  row("iPhone 16 Apple Preto, 128 GB", "Apple", 8735.9),
  row("Tênis Nike Air Max 90", "Nike", 799),
];

function matchCond(r: Row, c: any): boolean {
  if (!c || typeof c !== "object") return true;
  for (const [k, v] of Object.entries<any>(c)) {
    if (k === "AND") { if (!(v as any[]).every((x) => matchCond(r, x))) return false; continue; }
    if (k === "OR") { if (!(v as any[]).some((x) => matchCond(r, x))) return false; continue; }
    const val = (r as any)[k];
    if (v && typeof v === "object") {
      if ("contains" in v && !String(val).toLowerCase().includes(String(v.contains).toLowerCase())) return false;
      if ("in" in v && !v.in.includes(val)) return false;
      if ("lte" in v && !(val <= v.lte)) return false;
      if ("gte" in v && !(val >= v.gte)) return false;
    }
  }
  return true;
}

function storeWith(rows: Row[]) {
  const store: any = new PrismaFeedStore();
  const calls: any[] = [];
  store.activeMerchantKeys = async () => null;
  store.prisma = { feedProduct: { findMany: async ({ where, take }: any) => { calls.push(where); return rows.filter((r) => matchCond(r, where)).slice(0, take); } } };
  return { store, calls };
}
const titles = (ps: any[]) => ps.map((p) => p.title);

async function run() {
  console.log("\n[1] Léxico");
  check("acento: 'video' gera 'vídeo'", accentVariants("video").includes("vídeo"));
  check("acento: 'vídeo' gera 'video'", accentVariants("vídeo").includes("video"));
  check("frase vira palavras sem preposição", JSON.stringify(phraseWords("placa de vídeo")) === '["placa","vídeo"]');
  check("frase com marca registrada", JSON.stringify(phraseWords("Intel® Core™ i5")) === '["intel","core","i5"]');

  console.log("\n[2] Marca inferida não ancora o SQL; marca escrita ancora");
  {
    const { store, calls } = storeWith(CATALOG);
    const r = await store.search({ keywords: ["PlayStation 5", "console"], brand: "Sony" });
    check("PlayStation 5 (marca Sony inferida) acha o console", titles(r).some((t) => t.startsWith("Console Playstation 5")));
    check("marca inferida (Sony) não entra no SQL — uma passada só", calls.length <= 2 && !JSON.stringify(calls).includes("Sony"));
  }
  {
    const { store } = storeWith(CATALOG);
    const r = await store.search({ keywords: ["rtx"], brand: "NVIDIA" });
    check("rtx (marca NVIDIA inferida) acha placas Inno3D", titles(r).filter((t) => t.includes("RTX")).length === 2);
  }
  {
    const { store, calls } = storeWith(CATALOG);
    const r = await store.search({ keywords: ["notebook", "Dell"], brand: "Dell" });
    check("marca ESCRITA (Dell) nunca é removida: sem Dell → vazio", r.length === 0);
    check("marca escrita não dispara a 2ª tentativa sem marca", calls.every((w: any) => JSON.stringify(w).includes("Dell")));
  }
  {
    const { store } = storeWith([row("Notebook Dell Inspiron 15 i5 8GB", "Kabum", 3500)]);
    const r = await store.search({ keywords: ["notebook", "Dell"], brand: "Dell" });
    check("marca no título (campo marca = loja) é encontrada", r.length === 1);
  }
  {
    const { store } = storeWith([row("Camiseta Algodão Básica", "Hering", 50), row("Monitor LG 24 IPS", "LG", 900)]);
    const r = await store.search({ keywords: ["monitor"], brand: "LG" });
    check("marca curta (LG) não casa 'algodão' pelo título", titles(r).length === 1 && titles(r)[0].startsWith("Monitor LG"));
  }

  console.log("\n[3] Frase e acento no SQL");
  {
    const { store } = storeWith(CATALOG);
    const r = await store.search({ keywords: ["placa de video"] });
    check("'placa de video' (sem acento) acha 'Placa de vídeo'", titles(r).filter((t) => t.startsWith("Placa de vídeo")).length === 2);
  }
  {
    const { store } = storeWith(CATALOG);
    const r = await store.search({ keywords: ["notebook", "intel core i5"] });
    check("'intel core i5' acha 'Intel® Core™ i5'", titles(r).some((t) => t.includes("VivoBook")));
  }
  {
    const { store } = storeWith(CATALOG);
    const r = await store.search({ keywords: ["fone", "Tune 520BT", "preto"], brand: "JBL" });
    check("'Tune 520BT' acha 'Tune T520BTB'", titles(r).some((t) => t.includes("T520BTB")));
  }

  console.log("\n[4] Orçamento e uso");
  {
    const { store } = storeWith(CATALOG);
    const r = await store.search({ keywords: ["notebook", "trabalho"], priceMax: 3000 });
    check("'notebook para trabalho até 3000' traz notebooks reais", titles(r).filter((t) => t.startsWith("Notebook")).length === 2);
    check("orçamento continua filtro de preço (nada acima de 3000)", r.every((p: any) => p.offers[0].priceBRL <= 3000));
  }

  console.log("\n[5] Precisão preservada");
  {
    const { store } = storeWith(CATALOG);
    const r = await store.search({ keywords: ["iPhone 15"], brand: "Apple" });
    check("iPhone 15 não 'vira' iPhone 16 (sem iPhone 15 no catálogo → vazio)", r.length === 0);
    const { store: s2 } = storeWith(CATALOG);
    const r2 = await s2.search({ keywords: ["PlayStation 5", "console"], brand: "Sony" });
    check("cascada sem marca não traz placa de vídeo nem notebook para PS5", r2.every((p: any) => /playstation/i.test(p.title)));
    const { store: s3 } = storeWith(CATALOG);
    const r3 = await s3.search({ keywords: ["intel core i5"] });
    check("frase única (sem AND) também casa por palavras no OR", titles(r3).some((t) => t.includes("VivoBook")));
  }

  console.log("\n[6] Filtros de qualidade sobre títulos reais");
  {
    const prodOf = (title: string) => ({ id: title, title, description: "", brand: { id: "", name: "", slug: "" }, category: { id: "", name: "", slug: "" }, imageUrl: "", attributes: {}, rating: 4, ratingCount: 1, popularity: 1, offers: [{ id: "o", store: "x", connector: "awin-feed", priceBRL: 100, url: "", inStock: true, freeShipping: false, installments: null }] } as any);
    const keeps = (q: string, t: string) => validateResults({ category: null, brand: null, text: q }, [prodOf(t)]).kept.length === 1;
    check("console PS5 'Bundle' não é acessório", keeps("PlayStation 5", "Console Playstation 5 Sony CFI-2014 Slim Bundle 1 Com Leitor Mídia SSD"));
    check("'Skin Cover Bundle' continua acessório", !keeps("PlayStation 5", "Sony PlayStation 5 Skin Cover Bundle"));
  }

  console.log("\n[7] Código de modelo com afixo da loja");
  check("520bt casa com T520BTB", modelCodeIn("JBL Tune T520BTB Bluetooth", "520bt"));
  check("s24 (curto) não casa com S24FE", !modelCodeIn("Galaxy S24FE 128GB", "s24"));
  check("520bt não casa com 520bt2 (sufixo numérico)", !modelCodeIn("Fone 520BT2", "520bt"));
  check("4060 (só dígitos) não usa a regra de afixo", !modelCodeIn("RTX 4060Ti", "4060"));
  check("a515 não casa com xa515yz (afixo longo)", !modelCodeIn("Notebook XA515YZ", "a515"));
  const keepsJbl = (t: string) => validateResults({ category: null, brand: null, text: "fone JBL Tune 520BT preto" }, [prodOf(t)]).kept.length === 1;
  check("JBL Tune 520BT preto mantém o T520BTB", keepsJbl("Fone de Ouvido / Headphones JBL Tune T520BTB Bluetooth Pure Bass com Microfone"));
  check("JBL Tune 520BT continua recusando Tune 720BT", !keepsJbl("Fone JBL Tune 720BT Preto"));

  console.log("\n[8] Acessório de notebook não é notebook");
  const bandOf = (q: string, t: string) => assessRelevance(prodOf(t), buildQueryProfile(q)).band;
  check("notebook × 'Memória Notebook DDR4' → errado", bandOf("notebook", "Memória Notebook DDR4 - 8GB / 3.200MHz - A-DATA") === 0);
  check("notebook × 'Infantil - Pasta Executiva … Notebook' → errado", bandOf("notebook", "Infantil - Pasta Executiva Sestini 2 Compartimentos Notebook 15 Active") === 0);
  check("notebook × Notebook Asus VivoBook → exato", bandOf("notebook", "Notebook Asus VivoBook 15, Intel Core i5, 8GB, 512GB SSD") === 4);
  check("memória ram × 'Memória Notebook DDR4' → aceito", bandOf("memória notebook ddr4", "Memória Notebook DDR4 - 8GB / 3.200MHz - A-DATA") >= 3);
  check("pasta executiva × pasta → aceito", bandOf("pasta executiva", "Pasta Executiva Sestini 2 Compartimentos Notebook 15") >= 3);

  console.log("\n[9] Palavra de acessório que só descreve o produto pedido");
  const keepsQ = (q: string, t: string) => validateResults({ category: null, brand: null, text: q }, [prodOf(t)]).kept.length === 1;
  check("relógio × 'Relogio … Pulseira Silicone' fica", keepsQ("relogio prova d'agua", "Relogio Masculino Mondaine Pulseira Silicone Calendário Mondaine"));
  check("relógio × 'Relógio … Caixa Aço' fica", keepsQ("relogio prova d'agua", "Relógio Redondo Analógico Aço - Relogio Guess Masc Caixa Aço Dourado"));
  check("relógio × 'Pulseira para Relógio' sai", !keepsQ("relógio masculino", "Pulseira de Silicone para Relógio Mondaine"));
  check("tênis × 'Tênis … Cadarço Calce Fácil' fica", keepsQ("tênis corrida masculino", "Tênis Esportivo Masculino Para Corrida SapatoFran Branco Running Confortável Cadarço Calce Fácil"));
  check("marca na frente não isenta ('Nike tênis' × 'Nike Cadarço')", !keepsQ("nike tênis", "Nike Cadarço Reposição Branco"));
  check("mídia nunca é isenta ('Liquidificador - Audio CD')", !keepsQ("liquidificador", "Liquidificador - Audio CD"));

  console.log("\n[10] Produto pedido só como brinde de outro");
  check("relógio × 'Tênis … + Relógio Digital + Meia' → no máximo parcial", bandOf("relógio esportivo", "Tênis Esportivo Leve Respirável + Relógio Digital + Meia") <= 2);
  check("relógio × 'Relógio Mondaine … Esportivo' → exato", bandOf("relógio esportivo", "Relógio Mondaine Masculino Preto Esportivo com Calendário Mondaine") === 4);
  check("marca na frente não é brinde ('Mondaine Relógio Esportivo')", bandOf("relógio esportivo", "Mondaine Relógio Esportivo Masculino Preto") >= 3);

  console.log("\n[11] Termo colado à geração ('watch' × 'Watch8')");
  const gw = (t: string) => bandOf("Galaxy Watch", t);
  check("Galaxy Watch × 'Samsung Galaxy Watch8 Smartwatch' → exato", gw("Samsung Galaxy Watch8 Smartwatch 40mm BT, Galaxy AI") === 4);
  check("combo 'Galaxy A57 + Galaxy Watch8' fica abaixo do relógio", gw("Galaxy A57 5G (128GB) - Cinza + Galaxy Watch8 BT 40mm - Grafite Combo") < gw("Samsung Galaxy Watch8 Smartwatch 40mm BT, Galaxy AI"));
  check("'watch' não casa com 'watchband'", gw("Galaxy Watchband Pulseira Silicone") <= 2);
  // Produção reescreve "Galaxy Watch" como "galaxy relógio" antes da faixa.
  const gr = (t: string) => bandOf("galaxy relógio", t);
  check("consulta reescrita 'galaxy relógio' × 'Galaxy Watch8 Smartwatch' → exato", gr("Samsung Galaxy Watch8 Smartwatch 40mm BT, Galaxy AI") === 4);
  check("consulta reescrita: combo fica abaixo do relógio", gr("Galaxy A57 5G (128GB) - Cinza + Galaxy Watch8 BT 40mm - Grafite Combo") < gr("Samsung Galaxy Watch8 Smartwatch 40mm BT, Galaxy AI"));

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}
run();
