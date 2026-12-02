/**
 * Search Quality Engine (Sprint Vision — Objetivos 14/15)
 * Motor NOVO: valida cada resultado da busca contra o que o usuário realmente
 * pediu (categoria/marca detectadas pelo Product Knowledge Engine) e DESCARTA
 * o que não pertence. É a garantia anti-resultado-ridículo:
 *   notebook → música ❌   SSD → podcast ❌   RTX → livro ❌
 *
 * 100% determinístico, zero IA. Nunca inventa; na dúvida sobre um produto
 * cuja categoria não reconhece, mantém (benefício da dúvida) — a não ser que
 * seja claramente MÍDIA (música/podcast/álbum), que nunca é um produto de
 * e-commerce e é sempre descartado quando o pedido é um produto físico.
 */
import { deaccentLower } from "@/engines/query/normalize";
import { hasWord, titleLeadsWithQueryProduct } from "@/engines/query/text-match";
import { detectCategoryStrict, type BroadCategory } from "@/engines/product-knowledge";
import type { Product } from "@/engines/product-index/types";
import { evaluateProductIntent, QUERY_RULES } from "./product-intent-filter";

/**
 * Marcadores de MÍDIA — nunca são produto de compra. Exportado para a suíte
 * adversarial (Auditoria Estrutural de Matching): os testes de armadilha de
 * substring são gerados A PARTIR desta lista, não digitados à mão — cobre
 * automaticamente qualquer termo novo adicionado aqui no futuro.
 */
export const MEDIA_MARKERS = [
  "song", "album", "single", "podcast", "musica", "music", "faixa",
  "hip-hop", "rap", "rock", "pop", "mpb", "sertanejo", "funk", "gospel",
  "jazz", "classica", "eletronica", "reggae", "samba", "pagode",
];

function isMedia(product: Product): boolean {
  const tipo = String(product.attributes["tipo"] ?? "").toLowerCase();
  if (tipo === "song" || tipo === "album" || tipo === "podcast") return true;
  const cat = deaccentLower(product.category.name);
  // hasWord (fronteira de palavra), não .includes() (substring puro) — bug
  // real de produção: "rap" (gênero musical) é substring literal de
  // "G-RAP-hics", classificando placas de vídeo como mídia/música.
  return MEDIA_MARKERS.some((m) => hasWord(cat, m));
}

/**
 * Marcadores de ACESSÓRIO/PEÇA — quando o usuário pede o produto principal
 * (ex.: "geladeira", "air fryer", "iphone"), estes NÃO são o que ele quer:
 * ímã de geladeira, forro de air fryer, capa de iPhone, cabo compatível.
 * Só filtra quando a própria consulta NÃO pede o acessório.
 */
// "for iphone/samsung/..." cobre o padrão em inglês; "para iphone/samsung/..."
// é a MESMA frase de compatibilidade em português (ordem de palavras
// diferente, mesmo significado) — sem isso, "Lentes ... Para iPhone Samsung"
// nunca batia no marcador de acessório, porque o regex só reconhecia "for".
//
// Os alvos de "for/para X" NÃO são uma lista fixa digitada à mão — vêm dos
// próprios triggers de QUERY_RULES (a taxonomia central de tipos de
// produto). Bug real de produção: "Lâmpada ... Para Fogão e Geladeira"
// nunca era pego porque "geladeira"/"fogão" não estavam na lista curta
// original (iphone/samsung/galaxy/apple/ps5/...). Como a lista agora é
// gerada da taxonomia, qualquer tipo novo cadastrado em QUERY_RULES já
// entra automaticamente aqui, sem precisar editar este arquivo de novo.
function escapeRe(v: string): string {
  return v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
const COMPAT_TARGETS = Array.from(new Set(QUERY_RULES.flatMap((r) => r.trigger).filter((t) => !t.includes(" ")))).map(escapeRe);
const ACCESSORY_RE = new RegExp(
  `\\b(capa|case|cover|carregad|charger|cabo|cable|adaptad|adapter|pelicula|lentes?|protetor|protector|forro|liner|liners|imas?|magnets?|suporte|mount|holder|stand|bracket|pulseira|strap|skin|sticker|decal|keycaps?|back\\s?glass|screen protector|replacement|replacement part|spare part|bumper|otterbox|spigen|motherboard|mainboard|logic board|daughterboard|board only|parts only|for parts|shell|housing|faceplate|controller|gamepad|joystick|thumbstick|analog stick|dualsense|joy-?con|disc drive|disk drive|blu-?ray(?: player)?|charging station|cooling fan|vertical stand|(?:for|para)\\s+(?:${COMPAT_TARGETS.join("|")})|compativel|compatible with)\\b`,
  "i",
);

// Livros/e-books: "Air Fryer Cookbook" não é uma air fryer. \bbook\b não casa
// "notebook"/"macbook" (sem fronteira de palavra antes de "book").
export const BOOK_RE = /\b(book|cookbook|ebook|livro|paperback|hardcover|guide|manual)\b/i;

function isAccessory(title: string): boolean {
  const t = deaccentLower(title);
  return ACCESSORY_RE.test(t) || BOOK_RE.test(t);
}

function wantsAccessoryOrBook(text: string): boolean {
  const t = deaccentLower(text);
  return ACCESSORY_RE.test(t) || BOOK_RE.test(t);
}

/**
 * Categoria ampla de um PRODUTO. Usa o detector ESTRITO (sem linhas de
 * modelo): um "Notebook Acer Nitro 5 RTX 3050" é um notebook, não uma GPU —
 * o campo category.name manda; o título é só reforço.
 */
function productCategory(product: Product): BroadCategory | null {
  const combined = deaccentLower(`${product.category.name} ${product.title}`);
  if (/\b(camera drones?|drone|quadcopter|mavic|avata|mini 4k)\b/.test(combined)) {
    return "drone";
  }
  return detectCategoryStrict(product.category.name) ?? detectCategoryStrict(product.title);
}

export type DiscardReason = "media_not_product" | "category_mismatch" | "accessory_not_main" | "intent_mismatch" | "relevance_conflict";

export interface QualityCheckedResults {
  kept: Product[];
  discarded: Array<{ product: Product; reason: DiscardReason; detail: string; requestedTypes?: string[]; candidateType?: string | null }>;
}

/**
 * Observabilidade (Fase 6, auditoria RAM/GPU): resumo estruturado de uma
 * busca — nunca mostrado ao usuário final, só para depuração/auditoria.
 * Responde a pergunta "existiam candidatos e o filtro descartou, ou nunca
 * chegou candidato?" sem precisar reler logs.
 */
export interface SearchQualityTrace {
  query: string;
  requestedTypes: string[];
  candidatesIn: number;
  kept: number;
  discardedByReason: Record<DiscardReason, number>;
  discardedByCandidateType: Record<string, number>;
}

export function traceSearchQuality(query: QualityQuery, products: Product[], result: QualityCheckedResults): SearchQualityTrace {
  const discardedByReason: Record<DiscardReason, number> = { media_not_product: 0, category_mismatch: 0, accessory_not_main: 0, intent_mismatch: 0, relevance_conflict: 0 };
  const discardedByCandidateType: Record<string, number> = {};
  let requestedTypes: string[] = [];
  for (const d of result.discarded) {
    discardedByReason[d.reason] = (discardedByReason[d.reason] ?? 0) + 1;
    if (d.requestedTypes && d.requestedTypes.length > 0) requestedTypes = d.requestedTypes;
    if (d.candidateType) discardedByCandidateType[d.candidateType] = (discardedByCandidateType[d.candidateType] ?? 0) + 1;
  }
  return { query: query.text ?? "", requestedTypes, candidatesIn: products.length, kept: result.kept.length, discardedByReason, discardedByCandidateType };
}

export interface QualityQuery {
  category: BroadCategory | null;
  brand: string | null;
  /** Texto original — usado só para saber se o usuário PEDIU um acessório. */
  text?: string;
}

/**
 * Valida a lista contra o pedido. Remove mídia (sempre), categoria errada, e
 * acessório/peça quando o usuário pediu o produto principal.
 */
export function validateResults(query: QualityQuery, products: Product[]): QualityCheckedResults {
  const kept: Product[] = [];
  const discarded: QualityCheckedResults["discarded"] = [];
  // Só filtra acessório/livro se a própria consulta não for por um deles
  // (ex.: "capa de iphone" continua trazendo capas; "livro air fryer" traz livros).
  const wantsAccessory = query.text ? wantsAccessoryOrBook(query.text) : false;

  for (const product of products) {
    if (isMedia(product)) {
      discarded.push({ product, reason: "media_not_product", detail: `"${product.title}" é mídia/música, não um produto` });
      continue;
    }
    if (query.category) {
      const pc = productCategory(product);
      if (pc && pc !== query.category) {
        discarded.push({ product, reason: "category_mismatch", detail: `"${product.title}" é ${pc}, você pediu ${query.category}` });
        continue;
      }
    }
    if (!wantsAccessory && isAccessory(product.title) && !titleLeadsWithQueryProduct(query.text ?? "", product.title, [product.brand.name, query.brand ?? ""])) {
      discarded.push({ product, reason: "accessory_not_main", detail: `"${product.title}" é acessório/peça, não o produto principal` });
      continue;
    }
    const intentDecision = evaluateProductIntent({ category: query.category, brand: query.brand, text: query.text }, product);
    if (!intentDecision.keep) {
      discarded.push({
        product, reason: intentDecision.reason ?? "intent_mismatch", detail: intentDecision.detail,
        requestedTypes: intentDecision.requestedTypes, candidateType: intentDecision.candidateType,
      });
      continue;
    }
    kept.push(product);
  }

  return { kept, discarded };
}
