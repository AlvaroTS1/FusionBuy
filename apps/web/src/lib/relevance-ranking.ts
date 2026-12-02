/**
 * Relevance Ranking (Qualidade de Busca — 02/12/2026)
 *
 * Problema medido: o Ranking Engine ordena por preço (45%), nota e
 * popularidade; a única noção de relevância era a contagem de termos no
 * título (semantic-tier). Resultado: "capa para iPhone" barata empatava com
 * o iPhone e vencia pelo preço; RTX 4070 aparecia para "RTX 4060".
 *
 * Esta camada (composição, mesmo padrão de semantic-tier/commercial-preference)
 * reordena de forma ESTÁVEL por uma chave lexicográfica:
 *
 *   1. FAIXA DE RELEVÂNCIA (identidade do produto × pedido) — soberana.
 *   2. termos do pedido presentes no título (semantic tier).
 *   3. CLASSE COMERCIAL (Brasil, comissão rastreada, preço nativo em BRL,
 *      disponível, frete grátis conhecido) — só desempata DENTRO da faixa.
 *   4. ordem anterior (preço/nota/popularidade do Ranking Engine).
 *
 * Comissão nunca atravessa faixa: um produto errado que paga comissão
 * nunca passa um produto certo que não paga. Nada é removido.
 */
import type { RankedProduct } from "@/engines/ranking/ranking-engine";
import type { Offer, Product } from "@/engines/product-index/types";
import { extractIdentity, normalizeGtin, type ProductIdentity } from "@/engines/price-integrity/identity";
import { canonicalTokens } from "@/engines/query/tokenizer";
import { modelCodeIn } from "@/engines/query/text-match";
import { deaccentLower } from "@/engines/query/normalize";
import { USE_ONLY_TERMS, retrievalEquivalents } from "@/engines/query/lexicon";
import { sourceInfo } from "@/engines/connectors/source-info";

/** 4 exato · 3 forte · 2 parcial · 1 fraco · 0 produto errado (conflito). */
export type RelevanceBand = 0 | 1 | 2 | 3 | 4;

export interface RelevanceAssessment {
  band: RelevanceBand;
  coverage: number; // fração dos termos do pedido presentes no título
  conflicts: string[];
  matched: string[];
  /**
   * Desempates DENTRO da faixa (etapa 3, 02/12/2026), nunca atravessam faixa:
   * `fit` = faixa antes do teto de usado (iPhone 15 usado à frente de iPhone 15
   * Pro usado); `leads` = o título começa pelo produto pedido ("Notebook …" à
   * frente de "Mala … Notebook" / "HD Notebook").
   */
  fit?: number;
  leads?: boolean;
}

export interface QueryProfile {
  text: string;
  tokens: string[];
  identity: ProductIdentity;
  brand: string | null;
  gtin: string | null;
  wantsAccessory: boolean;
  /** Termo principal do pedido (primeiro token de produto). */
  head: string | null;
}

/** Substantivos que, como PRIMEIRA palavra do título, indicam acessório/peça. */
const ACCESSORY_HEADS = new Set([
  "capa", "capinha", "case", "pelicula", "protetor", "suporte", "cabo", "carregador", "fonte", "adaptador",
  "pulseira", "forma", "papel", "tapete", "cesto", "grelha", "assadeira", "refil", "controle", "skin", "adesivo",
  "base", "mochila", "bolsa", "almofada", "rodizio", "pistao", "capa", "estojo", "case", "bateria", "broca",
  "jarra", "copo", "lamina", "faca", "tampa", "peca", "kit", "jogo", "cooler", "mouse", "teclado", "headset",
  "meia", "palmilha", "cadarco", "chaveiro", "carcaca", "tela", "display", "dock", "hub", "cover",
  // Cobertura de Busca (02/12/2026): "notebook" trazia "Memória Notebook DDR4" e
  // "Pasta Executiva … Notebook" como notebook exato (faixa 4).
  "memoria", "pasta", "maleta",
]);
/** Tokens de unidade que o anúncio costuma abreviar ('50"', "4L", "128GB"). */
const UNIT_TOKENS = new Set(["polegada", "polegadas", "pol", "litro", "litros", "l", "gb", "tb", "ml", "kg", "w", "v"]);

/** Qualificadores que mudam o modelo dentro da mesma família. */
const MODEL_QUALIFIERS = ["pro", "max", "plus", "ultra", "mini", "lite", "fe", "ti", "super", "xt", "slim"];

/** Palavras que nunca são o "produto" (abrem o título antes do substantivo). */
const LEADING_NOISE = new Set(["novo", "nova", "original", "oficial", "lancamento", "promocao", "oferta", "super", "mega", "premium", "1", "2", "3", "infantil", "masculino", "feminino", "unissex"]);

/** Tira orçamento ("até R$ 500", "R$ 3.000", "300 reais") — não é termo de produto. */
export function stripBudget(text: string): string {
  return text
    .replace(/\b(at[eé]|abaixo de|por menos de|menos de|no m[aá]ximo|max(imo)?)\s*(r\$\s*)?\d[\d.,]*\s*(reais|mil)?/gi, " ")
    .replace(/r\$\s*\d[\d.,]*\s*(reais|mil)?/gi, " ")
    .replace(/\b\d[\d.,]*\s*reais\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Remove das palavras-chave os números que só existem no ORÇAMENTO
 * ("até R$ 3.000" virava a palavra "000"; "até R$ 500" casava com
 * "Tênis Ollie 500"). Números do produto ("iPhone 15", "50 polegadas") ficam.
 */
export function dropBudgetKeywords(keywords: string[], text: string): string[] {
  const kept = ` ${deaccentLower(stripBudget(text)).replace(/[^a-z0-9]+/g, " ")} `;
  return keywords.filter((k) => {
    const norm = deaccentLower(k).replace(/[^a-z0-9]+/g, " ").trim();
    if (!/^\d[\d ]*$/.test(norm)) return true;
    return kept.includes(` ${norm} `);
  });
}

const singularWord = (w: string) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);

function firstWords(title: string, n = 3): string[] {
  return deaccentLower(title).replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !LEADING_NOISE.has(w)).slice(0, n);
}

/** O título descreve um acessório/peça PARA outro produto? */
export function isAccessoryTitle(title: string, profile?: QueryProfile): boolean {
  const words = firstWords(title, 2);
  if (words[0] && ACCESSORY_HEADS.has(words[0])) {
    // "kit"/"jogo" só contam se o que vem depois também for acessório ("kit 2 capas").
    if (words[0] === "kit" || words[0] === "jogo") return Boolean(words[1] && ACCESSORY_HEADS.has(words[1]));
    // "mouse"/"teclado"/"headset"/"cooler"/"bateria" são produtos quando o pedido é sobre eles.
    // ("gaming mouse" → "Mouse Gamer" é o produto, não acessório).
    return !(profile && (words[0] === profile.head || profile.tokens.includes(words[0])));
  }
  const t = deaccentLower(title);
  if (/\bcompat[ií]vel com\b|\bcompativel\b/.test(t)) return true;
  if (profile?.head && new RegExp(`\\bpara\\s+(o\\s+|a\\s+)?${profile.head}\\b`).test(t)) return true;
  return false;
}

/**
 * O produto pedido só aparece como BRINDE de outro (Cobertura de Busca,
 * 02/12/2026): "relógio esportivo" trazia "Tênis Esportivo … + Relógio
 * Digital + Meia" em faixa 4. O título não começa pelo pedido e o pedido só
 * vem depois de "+", "com", "e" ou "brinde" → tratado como kit (faixa ≤ 2).
 */
function isGiftOfOtherProduct(title: string, q: QueryProfile): boolean {
  if (!q.head || q.head.length < 3) return false;
  const lead = firstWords(title, 1)[0];
  if (!lead || lead === q.head) return false;
  const t = ` ${deaccentLower(title).replace(/[^a-z0-9+ ]+/g, " ")} `;
  const first = t.search(new RegExp(`\\b${q.head}\\b`));
  if (first < 0) return false;
  return /(\+|\bcom\b|\be\b|\bbrinde\b)\s*(\S+\s+){0,2}$/.test(t.slice(0, first));
}

export function buildQueryProfile(text: string, brand?: string | null): QueryProfile {
  const clean = stripBudget(text);
  // Palavras de uso ("trabalho", "estudo") não identificam o produto: não
  // contam como termo que o título precisa ter (mesma regra do SQL, store.ts).
  const tokens = canonicalTokens(clean).filter((t) => !USE_ONLY_TERMS.has(t));
  const fake: Product = {
    id: "q", title: clean, description: "", brand: { id: "", name: brand ?? "", slug: "" },
    category: { id: "", name: "", slug: "" }, imageUrl: "", attributes: {}, rating: 0, ratingCount: 0, popularity: 0, offers: [],
  };
  const identity = extractIdentity(fake);
  const gtinMatch = clean.match(/\b\d{8,14}\b/);
  const headWord = firstWords(clean, 1)[0] ?? null;
  const profile: QueryProfile = {
    text: clean, tokens, identity, brand: brand ? deaccentLower(brand) : identity.brand,
    gtin: gtinMatch ? normalizeGtin(gtinMatch[0]) : null, wantsAccessory: false, head: tokens[0] ?? headWord,
  };
  profile.wantsAccessory = Boolean(headWord && ACCESSORY_HEADS.has(headWord) && headWord !== "kit" && headWord !== "jogo");
  return profile;
}

type Gender = "masculino" | "feminino" | "infantil" | "unissex";
function genderOf(text: string): Gender | null {
  const t = ` ${deaccentLower(text)} `;
  if (/\b(unissex|unisex)\b/.test(t)) return "unissex";
  if (/\b(infantil|kids|juvenil|bebe|menino|menina|crianca)\b/.test(t)) return "infantil";
  if (/\b(feminino|feminina|women|womens|mulher|femme)\b/.test(t)) return "feminino";
  if (/\b(masculino|masculina|men|mens|homem|homme)\b/.test(t)) return "masculino";
  return null;
}

/** Pares palavra+número de geração ("revolution 7", "iphone 15"), sem unidades. */
function modelNumberPairs(text: string): Array<[string, string]> {
  const t = deaccentLower(text).replace(/[^a-z0-9]+/g, " ");
  const out: Array<[string, string]> = [];
  const re = /\b([a-z]{3,})\s(\d{1,3})(?!\d)(?!\s?(gb|tb|mb|v|w|l|litros?|pol|polegadas|mm|cm|m|ml|g|kg|hz|mah|pecas|unidades|un|x)\b)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    if (["ate", "com", "para", "por", "de", "size", "tamanho", "sz", "us", "numero", "serie"].includes(m[1])) continue;
    out.push([m[1], m[2]]);
  }
  return out;
}

function titleHasBrand(p: Product, brand: string): boolean {
  const b = deaccentLower(brand);
  return deaccentLower(`${p.title} ${p.brand?.name ?? ""}`).includes(b);
}

export function assessRelevance(p: Product, q: QueryProfile): RelevanceAssessment {
  const id = extractIdentity(p);
  const titleTokens = new Set(canonicalTokens(`${p.title}`));
  // Unidade escrita de outro jeito ('50"' × "50 polegadas", "4L" × "4 litros")
  // conta como presente quando a MEDIDA pedida está confirmada no anúncio.
  const measureConfirmed = Object.entries(q.identity.measures).some(([k, v]) => id.measures[k] === v);
  // Termo colado à geração no título conta como presente: "watch" × "Watch8"
  // (etapa 3, 02/12/2026 — sem isso os combos "Galaxy A57 + Watch8" passavam os relógios).
  const glued = (t: string) => t.length >= 4 && /^[a-z]+$/.test(t) && [...titleTokens].some((w) => w.startsWith(t) && /^\d{1,3}$/.test(w.slice(t.length)));
  // A consulta chega reescrita ("Galaxy Watch" → "galaxy relógio"): a grafia
  // equivalente que a recuperação já usa ("relógio" → "watch") vale aqui também.
  const inTitle = (t: string) => titleTokens.has(t) || glued(t);
  const viaEquivalent = (t: string) => retrievalEquivalents(t).some((e) => !e.includes(" ") && inTitle(deaccentLower(e)));
  const matched = q.tokens.filter((t) => inTitle(t) || (measureConfirmed && UNIT_TOKENS.has(t)) || modelCodeIn(p.title, t) || viaEquivalent(t));
  const coverage = q.tokens.length ? matched.length / q.tokens.length : 0;
  const conflicts: string[] = [];

  // GTIN pedido explicitamente: é a prova mais forte que existe.
  if (q.gtin) {
    if (id.gtin === q.gtin) return { band: 4, coverage: 1, conflicts, matched: ["gtin"] };
    if (id.gtin) conflicts.push("gtin");
  }
  // Acessório × produto principal.
  const accessory = q.wantsAccessory ? isAccessoryTitle(p.title) : isAccessoryTitle(p.title, q);
  if (!q.wantsAccessory && accessory) conflicts.push("acessório");
  if (q.wantsAccessory && !accessory) conflicts.push("não é acessório");
  // Marca pedida.
  // Só conflita quando o anúncio declara OUTRA marca: "Capa para iPhone 13"
  // não escreve "Apple" e continua sendo o que se pediu.
  const productBrand = id.brand ? deaccentLower(id.brand) : null;
  // Marca só é exigida quando foi ESCRITA no pedido ("tênis Nike") e o pedido
  // não é de acessório: marca inferida do modelo ("iPhone" → Apple) não vale
  // para capa/película/manual de terceiros.
  const brandWritten = Boolean(q.brand && deaccentLower(q.text).includes(q.brand));
  if (q.brand && brandWritten && !q.wantsAccessory && !titleHasBrand(p, q.brand) && productBrand && productBrand !== q.brand) conflicts.push("marca");
  // Modelo: todo token de modelo do pedido ("rtx4060", "520bt", "s24") precisa estar no título.
  for (const m of q.identity.modelTokens) {
    const flat = (x: string) => deaccentLower(x).replace(/[^a-z0-9]+/g, "");
    if (!id.modelTokens.some((t) => flat(t) === flat(m)) && !flat(p.title).includes(flat(m))) conflicts.push(`modelo ${m}`);
  }
  // Especificações pedidas × anunciadas (só conflita quando as DUAS existem).
  for (const [k, v] of Object.entries(q.identity.measures)) {
    if (id.measures[k] != null && id.measures[k] !== v) conflicts.push(k);
  }
  if (q.identity.voltage && id.voltage && id.voltage !== "bivolt" && id.voltage !== q.identity.voltage) conflicts.push("voltagem");
  if (q.identity.color && id.color && id.color !== q.identity.color) conflicts.push("cor");
  if (q.identity.size && id.size && id.size !== q.identity.size) conflicts.push("tamanho");
  // Usado/recondicionado: conflito só quando o pedido diz "novo"; sem isso,
  // continua na lista, mas nunca à frente de um novo equivalente (faixa ≤ 2).
  const notNew = id.condition === "used" || id.condition === "refurbished";
  if (q.identity.condition === "new" && notNew) conflicts.push("usado/recondicionado");
  // Público (masculino × feminino × infantil): unissex nunca conflita.
  const qg = genderOf(q.text);
  const tg = genderOf(p.title);
  if (qg && tg && qg !== tg && tg !== "unissex") conflicts.push("público");
  // Número de geração/modelo colado a uma palavra do pedido: "Revolution 7" ×
  // "Revolution 8", "iPhone 15" × "iPhone 13". Unidades (GB, V, L, pol) não entram.
  for (const [word, num] of modelNumberPairs(q.text)) {
    const other = modelNumberPairs(p.title).find(([w, n]) => w === word && n !== num);
    const same = modelNumberPairs(p.title).some(([w, n]) => w === word && n === num);
    if (other && !same) conflicts.push(`modelo ${word} ${num}`);
  }
  // Linha do modelo pedida ("Revolution" em "Revolution 7") ausente do título:
  // outro produto da marca ("Precision 7") — nunca passa de "fraco".
  const titleNorm = ` ${deaccentLower(p.title).replace(/[^a-z0-9]+/g, " ")} `;
  const missingModelLine = modelNumberPairs(q.text).some(([w]) => !titleNorm.includes(` ${w} `));
  // Qualificador de linha que o pedido NÃO tem ("iPhone 15" × "iPhone 15 Pro Max",
  // "Galaxy S24" × "S24 Ultra"): outro modelo da família, nunca "exato".
  const askedText = ` ${deaccentLower(q.text)} `;
  const extraQualifier = MODEL_QUALIFIERS.some((w) => new RegExp(`\\b${w}\\b`).test(deaccentLower(p.title)) && !askedText.includes(` ${w} `));
  // Kit/várias unidades quando o pedido é uma unidade.
  const softKit = (!q.identity.isKit && (id.isKit || (id.unitCount ?? 1) > 1) && !accessory) || isGiftOfOtherProduct(p.title, q);

  let band: RelevanceBand;
  if (conflicts.length) band = 0;
  else if (coverage >= 0.999 && !softKit) {
    // Exato: tudo que o pedido especifica aparece confirmado no anúncio.
    const specsAsked = Object.keys(q.identity.measures).length + (q.identity.voltage ? 1 : 0) + (q.identity.color ? 1 : 0);
    const specsConfirmed =
      Object.keys(q.identity.measures).filter((k) => id.measures[k] != null).length +
      (q.identity.voltage && id.voltage ? 1 : 0) + (q.identity.color && id.color ? 1 : 0);
    band = specsConfirmed === specsAsked && !extraQualifier ? 4 : 3;
  } else if (coverage >= 0.75) band = softKit ? 2 : 3;
  else if (coverage >= 0.5) band = 2;
  else band = 1;
  if (band > 1 && missingModelLine) band = 1;
  const fit = band;
  if (band > 2 && notNew && q.identity.condition === "unknown") band = 2;
  const lead = firstWords(p.title, 1)[0];
  const leads = Boolean(q.head && lead && singularWord(lead) === singularWord(q.head));
  return { band, coverage, conflicts, matched, fit, leads };
}

// ---------------------------------------------------------------- comercial

/** Conectores cujo preço é CONVERTIDO de moeda estrangeira (sem frete/importação). */
export const CONVERTED_PRICE_CONNECTORS = new Set(["ebay"]);

export function isConvertedPrice(o: Offer | undefined): boolean {
  return Boolean(o && CONVERTED_PRICE_CONNECTORS.has(o.connector));
}

/** Classe comercial (maior = melhor). Só desempata dentro da mesma faixa de relevância. */
export function commercialScore(p: Product): number {
  let best = 0;
  for (const o of p.offers) {
    const info = sourceInfo(o.connector);
    let s = 0;
    if (info.region === "BR") s += 4;
    if (info.monetized) s += 3;
    if (!isConvertedPrice(o)) s += 1;
    if (o.inStock) s += 2;
    if (o.freeShipping) s += 0.5;
    if (o.priceQuote && o.priceQuote.knownConditions.length === 0 && o.priceQuote.possibleVariations.length === 0) s += 0.25;
    best = Math.max(best, s);
  }
  return best;
}

export type RelevanceRanked = RankedProduct;

/** Reordena de forma estável: faixa > termos no título > classe comercial > ordem anterior. */
export function applyRelevanceRanking(
  ranked: RankedProduct[],
  profile: QueryProfile,
  mode: "full" | "demoteWrongOnly" = "full",
): RelevanceRanked[] {
  if (ranked.length === 0 || profile.tokens.length === 0) return ranked;
  const scored = ranked.map((r, index) => ({ r, index, rel: assessRelevance(r.product, profile), com: commercialScore(r.product) }));
  // Ordenação pedida pelo cliente (preço, nota...): respeitada, mas produto
  // ERRADO (faixa 0) nunca fica na frente de produto certo.
  const cmp =
    mode === "full"
      ? (a: (typeof scored)[number], b: (typeof scored)[number]) =>
          (b.rel.band - a.rel.band) || ((b.rel.fit ?? 0) - (a.rel.fit ?? 0)) || (Number(b.rel.leads) - Number(a.rel.leads)) ||
          (b.rel.coverage - a.rel.coverage) || (b.com - a.com) || (a.index - b.index)
      : (a: (typeof scored)[number], b: (typeof scored)[number]) =>
          (Number(b.rel.band > 0) - Number(a.rel.band > 0)) || (a.index - b.index);
  return scored.sort(cmp).map(({ r, rel }) => ({ ...r, relevance: rel }));
}
