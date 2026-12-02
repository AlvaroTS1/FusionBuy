/*
 * Price Integrity (02/12/2026): identidade de produto, procedência/frescor do
 * preço, preços do Mercado Livre por nível de comprador e trava contra
 * comparação falsa. Ver docs/AUDITORIA_DIVERGENCIA_PRECOS_MERCADO_LIVRE.md.
 */
import type { Offer, Product } from "../src/engines/product-index/types";
import {
  assessComparison, assessFreshness, compareProducts, extractIdentity, normalizeGtin, priceNoticeFor, type PriceQuote,
} from "../src/engines/price-integrity";
import { analyzePriceList, quoteFromSalePrice, quoteFromTopDealPrice } from "../src/engines/price-integrity/mercadolivre-prices";
import { comparisonNotice, offerPriceNotice } from "../src/lib/price-notice";
import type { Dictionary } from "../src/i18n/dictionary-type";

let passed = 0, failed = 0;
const check = (n: string, c: boolean) => { if (c) { passed++; console.log(`  PASS · ${n}`); } else { failed++; console.log(`  FAIL · ${n}`); } };

let seq = 0;
function prod(title: string, opts: { brand?: string; gtin?: string; store?: string; connector?: string; price?: number; quote?: PriceQuote; attrs?: Record<string, string> } = {}): Product {
  const id = `p${++seq}`;
  const offer: Offer = {
    id: `o${seq}`, store: opts.store ?? "Loja A", connector: opts.connector ?? "awin-feed", priceBRL: opts.price ?? 100,
    url: `https://loja.example/${id}`.replace("example", "exemplo"), inStock: true, freeShipping: false, priceQuote: opts.quote,
  };
  return {
    id, title, description: "", brand: { id: "b", name: opts.brand ?? "Marca", slug: "m" }, category: { id: "c", name: "c", slug: "c" },
    imageUrl: "", attributes: { ...(opts.gtin ? { gtin: opts.gtin } : {}), ...(opts.attrs ?? {}) }, rating: 0, ratingCount: 0, popularity: 0, offers: [offer],
  };
}
const NOW = new Date("2026-12-02T15:00:00Z");
const quote = (q: Partial<PriceQuote>): PriceQuote => ({
  source: "awin-feed", observedAt: "2026-12-02T14:50:00Z", amountBRL: 100, knownConditions: [], possibleVariations: [],
  finalPriceConfirmedAtStore: true, shippingIncluded: false, ...q,
});

async function main() {
  console.log("\n[1] GTIN/EAN: só código com dígito verificador válido");
  check("EAN-13 válido → 14 dígitos", normalizeGtin("4006381333931") === "04006381333931");
  check("UPC-12 válido", normalizeGtin("036000291452") === "00036000291452");
  check("EAN-13 com dígito errado → null", normalizeGtin("4006381333932") === null);
  check("zeros / tamanho inválido → null", normalizeGtin("0000000000000") === null && normalizeGtin("12345") === null);
  check("mesmo GTIN em formatos diferentes casa (UPC × EAN com 0)", normalizeGtin("0036000291452") === normalizeGtin("036000291452"));

  console.log("\n[2] Identidade: parecido ≠ idêntico");
  const same = compareProducts(prod("Fone JBL Tune 520BT Preto", { brand: "JBL", gtin: "4006381333931" }), prod("JBL Tune 520BT fone bluetooth preto", { brand: "JBL", gtin: "4006381333931" }));
  check("mesmo GTIN + sem conflito → same (base gtin)", same.verdict === "same" && same.basis === "gtin");
  const noGtin = compareProducts(prod("Fone JBL Tune 520BT Preto", { brand: "JBL" }), prod("Fone JBL Tune 520BT Preto", { brand: "JBL" }));
  check("título/marca/modelo iguais SEM GTIN → unconfirmed (nunca 'same')", noGtin.verdict === "unconfirmed");
  const gtinDiff = compareProducts(prod("Fone JBL Tune 520BT", { gtin: "4006381333931" }), prod("Fone JBL Tune 520BT", { gtin: "036000291452" }));
  check("GTIN diferente → different", gtinDiff.verdict === "different" && gtinDiff.conflicts.some((c) => c.field === "gtin"));
  const kit = compareProducts(prod("Pilha Duracell AA"), prod("Kit com 4 Pilhas Duracell AA"));
  check("kit com 4 × unidade → different", kit.verdict === "different" && kit.conflicts.some((c) => c.field === "unitCount"));
  const units = compareProducts(prod("Copo Térmico Stanley 473ml 2 unidades"), prod("Copo Térmico Stanley 473ml"));
  check("'2 unidades' × avulso → different", units.verdict === "different");
  const volt = compareProducts(prod("Air Fryer Mondial 4L 127V"), prod("Air Fryer Mondial 4L 220V"));
  check("127V × 220V → different (voltage)", volt.conflicts.some((c) => c.field === "voltage"));
  const cap = compareProducts(prod("iPhone 15 128GB Preto", { brand: "Apple" }), prod("iPhone 15 256GB Preto", { brand: "Apple" }));
  check("128GB × 256GB → different (storage)", cap.conflicts.some((c) => c.field === "storage"));
  const tb = extractIdentity(prod("SSD Kingston 1TB"));
  check("1TB normalizado = 1024 GB", tb.measures.storage === 1024);
  const color = compareProducts(prod("iPhone 15 128GB Preto"), prod("iPhone 15 128GB Azul"));
  check("preto × azul → different (color)", color.conflicts.some((c) => c.field === "color"));
  const used = compareProducts(prod("iPhone 13 128GB usado"), prod("iPhone 13 128GB novo"));
  check("usado × novo → different (condition)", used.conflicts.some((c) => c.field === "condition"));
  const refurb = extractIdentity(prod("iPhone 13 Recondicionado"));
  check("recondicionado reconhecido", refurb.condition === "refurbished");
  const acc = compareProducts(prod("Capa para iPhone 15"), prod("iPhone 15 128GB"));
  check("acessório (capa) × aparelho → different", acc.conflicts.some((c) => c.field === "accessory"));
  const model = compareProducts(prod("Placa de vídeo RTX 4060 8GB"), prod("Placa de vídeo RTX 4070 8GB"));
  check("RTX 4060 × RTX 4070 → different (model)", model.conflicts.some((c) => c.field === "model"));
  const brand = compareProducts(prod("Fone Bluetooth", { brand: "JBL" }), prod("Fone Bluetooth", { brand: "Sony" }));
  check("marca diferente → different", brand.conflicts.some((c) => c.field === "brand"));
  const sameGtinUsed = compareProducts(prod("iPhone 13 128GB usado", { gtin: "4006381333931" }), prod("iPhone 13 128GB novo", { gtin: "4006381333931" }));
  check("mesmo GTIN mas usado × novo → different (GTIN não basta)", sameGtinUsed.verdict === "different");
  const catalog = compareProducts(prod("Galaxy S24", { attrs: { catalog_product_id: "MLB123" } }), prod("Samsung Galaxy S24", { attrs: { catalog_product_id: "MLB123" } }));
  check("mesmo produto de catálogo → same (base catalog_product)", catalog.verdict === "same" && catalog.basis === "catalog_product");

  console.log("\n[3] Mercado Livre: sale_price por contexto (doc api-de-precos)");
  const obs = "2026-12-02T14:55:00Z";
  const pub = quoteFromSalePrice("MLB1", { price_id: "145", amount: 392, regular_amount: 490, currency_id: "BRL", metadata: { promotion_id: "OFFER-MLB1-1", promotion_type: "custom" } }, ["channel_marketplace"], obs)!;
  check("preço anunciado = amount; 'de' = regular_amount", pub.amountBRL === 392 && pub.regularAmountBRL === 490);
  check("promoção identificada (id/tipo)", pub.promotion?.id === "OFFER-MLB1-1" && pub.promotion?.type === "custom");
  check("procedência: fonte + contexto + horário", pub.source.includes("sale_price?context=channel_marketplace") && pub.observedAt === obs);
  check("sem buyer_loyalty: nível de comprador fica como VARIAÇÃO POSSÍVEL, não comprovada", !pub.knownConditions.includes("loyalty_level") && pub.possibleVariations.includes("loyalty_level"));
  check("cupom, pagamento e região sempre declarados como possíveis", ["coupon", "payment_method", "region"].every((c) => pub.possibleVariations.includes(c as never)));
  check("frete nunca incluso; preço final só na loja", pub.shippingIncluded === false && pub.finalPriceConfirmedAtStore === true);
  const loyal = quoteFromSalePrice("MLB1", { amount: 370, currency_id: "BRL" }, ["channel_marketplace", "buyer_loyalty_4"], obs)!;
  check("com buyer_loyalty_4 → condição loyalty_level COMPROVADA", loyal.knownConditions.includes("loyalty_level"));
  check("moeda ≠ BRL → descartado", quoteFromSalePrice("MLA1", { amount: 39200, currency_id: "ARS" }, ["channel_marketplace"], obs) === null);
  check("sem amount → descartado (nunca inventa)", quoteFromSalePrice("MLB1", {}, ["channel_marketplace"], obs) === null);

  console.log("\n[4] Mercado Livre: /prices — preços restritos por comprador e canal");
  const list = analyzePriceList({ prices: [
    { id: "1", type: "standard", amount: 670, conditions: { context_restrictions: [], start_time: null, end_time: null } },
    { id: "346", type: "promotion", amount: 636.5, regular_amount: 670, conditions: { context_restrictions: ["channel_marketplace"], start_time: "2026-11-30T06:00:00Z", end_time: "2026-12-31T05:59:59Z" } },
    { id: "347", type: "promotion", amount: 616, regular_amount: 670, conditions: { context_restrictions: ["channel_marketplace", "buyer_loyalty_3"], start_time: "2026-11-30T06:00:00Z", end_time: "2026-12-31T05:59:59Z" } },
    { id: "348", type: "promotion", amount: 600, conditions: { context_restrictions: ["channel_marketplace"], start_time: "2026-11-01T00:00:00Z", end_time: "2026-11-30T00:00:00Z" } },
    { id: "349", type: "promotion", amount: 590, conditions: { context_restrictions: ["channel_marketplace"], start_time: "2026-12-10T00:00:00Z", end_time: "2026-12-20T00:00:00Z" } },
    { id: "350", type: "standard", amount: 650, conditions: { context_restrictions: ["channel_mshops"], start_time: null, end_time: null } },
  ] }, NOW);
  check("preços públicos válidos agora: standard + promoção do canal", list.publicNow.map((p) => p.id).join() === "1,346");
  check("preço restrito a buyer_loyalty_3 separado", list.loyaltyRestrictedNow.map((p) => p.id).join() === "347");
  check("promoção vencida ignorada", !JSON.stringify(list).includes('"348"'));
  check("promoção agendada não vale ainda", list.scheduled.map((p) => p.id).join() === "349");
  check("outro canal (channel_mshops) não vale p/ marketplace", list.otherChannels.map((p) => p.id).join() === "350");
  check("buyerDependent = true (preço muda conforme o comprador)", list.buyerDependent === true);
  const flat = analyzePriceList({ prices: [{ id: "1", type: "standard", amount: 670, conditions: { context_restrictions: [] } }] }, NOW);
  check("sem restrição de comprador → buyerDependent = false", flat.buyerDependent === false);
  const top = quoteFromTopDealPrice("MLB1", 550, obs)!;
  check("top_deal_price (Mercado Pontos 3–6) é sempre condicional", top.knownConditions.includes("loyalty_level") && top.knownConditions.includes("login"));

  console.log("\n[5] Frescor do preço");
  check("consultado há 10 min → fresh", assessFreshness(quote({}), NOW) === "fresh");
  check("ML consultado há 2 h → stale (teto 1 h)", assessFreshness(quote({ source: "mercadolivre:/items/MLB1/sale_price", observedAt: "2026-12-02T13:00:00Z" }), NOW) === "stale");
  check("promoção com fim no passado → promotion_expired", assessFreshness(quote({ promotion: { endsAt: "2026-12-01T00:00:00Z" } }), NOW) === "promotion_expired");
  check("promoção que ainda não começou → promotion_not_started", assessFreshness(quote({ promotion: { startsAt: "2026-12-10T00:00:00Z" } }), NOW) === "promotion_not_started");
  check("sem horário → unknown (nunca presume fresco)", assessFreshness(quote({ observedAt: null }), NOW) === "unknown");

  console.log("\n[6] Aviso ao cliente");
  const ml = prod("Fone JBL", { store: "Mercado Livre", connector: "mercadolivre" });
  const mlNotice = priceNoticeFor(ml.offers[0], NOW);
  check("oferta do ML sem cotação detalhada → aviso de preço condicional", mlNotice.conditional && /pode mudar/.test(mlNotice.text ?? ""));
  check("aviso cita conta, cupom, pagamento e região + frete confirmado no site", /conta logada/.test(mlNotice.text!) && /cupom/.test(mlNotice.text!) && /forma de pagamento/.test(mlNotice.text!) && /região/.test(mlNotice.text!) && /frete/.test(mlNotice.text!));
  const awin = prod("Fone JBL", { store: "Loja Awin" });
  check("oferta Awin sem condições conhecidas → sem aviso (nada inventado)", priceNoticeFor(awin.offers[0], NOW).text === null);
  const stale = prod("x", { quote: quote({ source: "mercadolivre:/items/MLB1/sale_price", observedAt: "2026-12-02T10:00:00Z" }) });
  check("preço desatualizado → aviso de que pode ter mudado", /pode ter mudado/.test(priceNoticeFor(stale.offers[0], NOW).text ?? ""));

  console.log("\n[7] Trava contra comparação falsa");
  const g = "4006381333931";
  const ok = assessComparison([prod("Fone JBL Tune 520BT", { gtin: g, quote: quote({}) }), prod("JBL Tune 520BT", { gtin: g, store: "Loja B", quote: quote({}) })], NOW);
  check("mesmo GTIN + preços frescos sem condição → 'mais barato' permitido", ok.verdict === "same" && ok.priceClaim === "allowed");
  const withMl = assessComparison([prod("Fone JBL Tune 520BT", { gtin: g, quote: quote({}) }), prod("JBL Tune 520BT", { gtin: g, store: "Mercado Livre", connector: "mercadolivre" })], NOW);
  check("mesmo produto mas preço do ML depende de condições → conditional_price", withMl.priceClaim === "conditional_price");
  const diff = assessComparison([prod("Pilha Duracell AA"), prod("Kit com 4 Pilhas Duracell AA")], NOW);
  check("kit × unidade → not_same_product, com o conflito listado", diff.priceClaim === "not_same_product" && diff.conflicts.length > 0);
  const unc = assessComparison([prod("Fone JBL Tune 520BT"), prod("Fone JBL Tune 520BT")], NOW);
  check("sem GTIN → unconfirmed_identity", unc.priceClaim === "unconfirmed_identity");
  const old = assessComparison([prod("A", { gtin: g, quote: quote({ observedAt: "2026-11-01T00:00:00Z" }) }), prod("A", { gtin: g, quote: quote({}) })], NOW);
  check("preço de 1 mês atrás → stale_price", old.priceClaim === "stale_price");
  const three = assessComparison([prod("A 220V", { gtin: g }), prod("A 220V", { gtin: g }), prod("A 127V", { gtin: g })], NOW);
  check("grupo de 3 com um conflito → different", three.verdict === "different");
  const unknownVolt = compareProducts(prod("Air Fryer Mondial 4L"), prod("Air Fryer Mondial 4L 220V"));
  check("atributo ausente num lado não vira conflito nem igualdade (fica unconfirmed)", unknownVolt.verdict === "unconfirmed");

  console.log("\n[8] Textos da interface (6 idiomas)");
  const langs = await Promise.all(["pt", "en", "es", "fr", "it", "de"].map(async (l) => [l, (await import(`../src/i18n/dictionaries/${l}`)).default as Dictionary] as const));
  for (const [l, d] of langs) {
    const t = offerPriceNotice(d, ml.offers[0], NOW);
    check(`${l}: oferta do ML recebe aviso com as condições`, !!t && t.includes(d.price.conditions.coupon) && t.includes(d.price.finalAtStore));
    check(`${l}: kit × unidade avisa 'não é o mesmo produto'`, comparisonNotice(d, [prod("Pilha Duracell AA"), prod("Kit com 4 Pilhas Duracell AA")], NOW)?.tone === "warn");
  }
  const pt = langs[0][1];
  check("pt: Awin sem condição → sem aviso", offerPriceNotice(pt, awin.offers[0], NOW) === null);
  check("pt: mesmo GTIN e preço limpo → faixa verde 'Mesmo produto confirmado'", comparisonNotice(pt, [prod("A", { gtin: g, quote: quote({}) }), prod("A", { gtin: g, quote: quote({}) })], NOW)?.tone === "ok");
  check("pt: conflito cita o campo (voltagem)", /voltagem: 220 × 127/.test(comparisonNotice(pt, [prod("A 220V"), prod("A 127V")], NOW)!.text));
  check("pt: 1 produto só → sem faixa", comparisonNotice(pt, [prod("A")], NOW) === null);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
