/**
 * Feed Engine · Store (porta + implementações) — Operação Feed Engine
 * "Banco Local" do catálogo oficial: a busca do usuário SÓ lê daqui, nunca
 * baixa feed. Duas implementações, mesmo padrão já usado em todo o projeto
 * (ProductRepository memória/Prisma, Memory Engine local/Prisma):
 *   - InMemoryFeedStore: sempre disponível, reseta a cada cold start.
 *   - PrismaFeedStore: usada quando DATABASE_URL existe — persistência real
 *     entre invocações, sem precisar reprocessar feeds a cada instância fria.
 *
 * Modelos Prisma (FeedMerchant/FeedProduct) são ADITIVOS: sem FK para
 * nenhuma tabela existente, nada nos modelos atuais foi tocado.
 */
import type { Product } from "@/engines/product-index/types";
import type { ProductQuery } from "@/engines/product-index/repository";
import { canonicalTokens, canonicalizeKeywords, overlap, tokenSet } from "@/engines/query/tokenizer";
import { hasWord } from "@/engines/query/text-match";
import { accentVariants, phraseWords, retrievalEquivalents, USE_ONLY_TERMS } from "@/engines/query/lexicon";
import type { FeedMerchantState, FeedProductRecord } from "./types";
import { fingerprint, type FingerprintFields } from "./importer";

const FINGERPRINT_PAGE = 5_000;
const DELETE_CHUNK = 1_000;

function slug(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/(^-|-$)/g, "") || "feed";
}

/** FeedProductRecord -> Product canônico (Offer.connector = "awin-feed", distinto do AwinConnector antigo). */
export function feedRecordToProduct(r: FeedProductRecord): Product {
  const id = `awin-feed:${r.merchantKey}:${r.externalId}`;
  return {
    id,
    title: r.title,
    description: r.description,
    brand: { id: `feed-b-${slug(r.brand)}`, name: r.brand, slug: slug(r.brand) },
    category: { id: `feed-c-${slug(r.category)}`, name: r.category, slug: slug(r.category) },
    imageUrl: r.imageUrl,
    attributes: r.gtin ? { gtin: r.gtin } : {},
    rating: 0,
    ratingCount: 0,
    popularity: 0,
    offers: [
      {
        id: `feed-o-${r.merchantKey}-${r.externalId}`,
        store: r.merchantName,
        connector: "awin-feed",
        priceBRL: r.priceBRL,
        url: r.deeplink,
        inStock: r.inStock,
        freeShipping: false,
        installments: null,
      },
    ],
  };
}

export interface FeedDiff {
  added: FeedProductRecord[];
  updated: FeedProductRecord[];
  removedIds: string[]; // externalId dos que existiam e sumiram do feed novo
}

export interface FeedProductStore {
  /** Produtos atuais de um merchant (para diff). */
  getByMerchant(merchantKey: string): Promise<FeedProductRecord[]>;
  /**
   * externalId -> fingerprint dos produtos atuais. Só os campos relevantes,
   * lidos em páginas: nunca carrega as linhas inteiras, mesmo em feeds de
   * centenas de milhares de itens.
   */
  getFingerprints(merchantKey: string): Promise<Map<string, string>>;
  /** Quantos produtos o merchant tem (sem carregar as linhas). */
  countByMerchant(merchantKey: string): Promise<number>;
  /** Aplica o diff já calculado (upsert de added+updated, remove removedIds). */
  applyDiff(merchantKey: string, diff: FeedDiff): Promise<void>;
  /** Busca local para o conector (nunca dispara rede). */
  search(query: ProductQuery): Promise<Product[]>;
  /** Estado por merchant (Feed Registry). */
  getMerchantState(merchantKey: string): Promise<FeedMerchantState | null>;
  upsertMerchantState(state: FeedMerchantState): Promise<void>;
  allMerchantStates(): Promise<FeedMerchantState[]>;
  totalProductCount(): Promise<number>;
}

/** Abaixo disto a 1ª tentativa (ancorada na marca inferida) é considerada pobre. */
const CASCADE_MIN_RESULTS = 10;

/** A marca aparece nas palavras que o usuário escreveu? (então nunca é removida) */
function brandWrittenInKeywords(query: ProductQuery): boolean {
  if (!query.brand) return false;
  const brandTokens = canonicalTokens(query.brand);
  const kw = new Set((query.keywords ?? []).flatMap((k) => canonicalTokens(k)));
  return brandTokens.length > 0 && brandTokens.every((t) => kw.has(t));
}

function matchesQuery(p: Product, query: ProductQuery): boolean {
  const pset = tokenSet([p.title, p.description, p.brand.name, p.category.name].join(" "));
  const brandTokens = query.brand ? canonicalTokens(query.brand) : [];
  if (brandTokens.length > 0 && !brandTokens.some((t) => pset.has(t))) return false;
  const price = p.offers[0]?.priceBRL ?? 0;
  if (query.priceMax != null && price > query.priceMax) return false;
  if (query.priceMin != null && price < query.priceMin) return false;
  // Exclui o(s) token(s) da própria marca das keywords exigidas — sem isso,
  // "tênis nike" caía pra "só bater com nike": o token "nike" sempre satisfaz
  // o overlap sozinho (já ancorado acima), tornando "tênis" decorativo e
  // deixando passar qualquer produto Nike (short, camisa, meia).
  const brandTokenSet = new Set(brandTokens);
  const queryTokens = (query.keywords ?? []).flatMap((k) => canonicalTokens(k)).filter((t) => !brandTokenSet.has(t));
  if (queryTokens.length > 0 && overlap(queryTokens, pset) === 0) return false;
  return true;
}

/** Sempre disponível — zero dependência externa. Reseta a cada cold start (mesma limitação já documentada do subscription-store). */
export class InMemoryFeedStore implements FeedProductStore {
  private readonly products = new Map<string, Map<string, FeedProductRecord>>(); // merchantKey -> externalId -> record
  private readonly states = new Map<string, FeedMerchantState>();

  async getByMerchant(merchantKey: string): Promise<FeedProductRecord[]> {
    return Array.from(this.products.get(merchantKey)?.values() ?? []);
  }

  async getFingerprints(merchantKey: string): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const r of this.products.get(merchantKey)?.values() ?? []) out.set(r.externalId, fingerprint(r));
    return out;
  }

  async countByMerchant(merchantKey: string): Promise<number> {
    return this.products.get(merchantKey)?.size ?? 0;
  }

  async applyDiff(merchantKey: string, diff: FeedDiff): Promise<void> {
    const bucket = this.products.get(merchantKey) ?? new Map<string, FeedProductRecord>();
    for (const r of [...diff.added, ...diff.updated]) bucket.set(r.externalId, r);
    for (const id of diff.removedIds) bucket.delete(id);
    this.products.set(merchantKey, bucket);
  }

  async search(query: ProductQuery): Promise<Product[]> {
    const all: Product[] = [];
    for (const bucket of this.products.values()) {
      for (const r of bucket.values()) all.push(feedRecordToProduct(r));
    }
    return all.filter((p) => matchesQuery(p, query));
  }

  async getMerchantState(merchantKey: string): Promise<FeedMerchantState | null> {
    return this.states.get(merchantKey) ?? null;
  }
  async upsertMerchantState(state: FeedMerchantState): Promise<void> {
    this.states.set(state.merchantKey, state);
  }
  async allMerchantStates(): Promise<FeedMerchantState[]> {
    return Array.from(this.states.values());
  }
  async totalProductCount(): Promise<number> {
    let total = 0;
    for (const bucket of this.products.values()) total += bucket.size;
    return total;
  }
}

/**
 * Persistência real via Prisma (FeedMerchant/FeedProduct) — usada só quando
 * config.database.enabled. Import dinâmico do prisma-client (mesmo padrão do
 * container.ts: nunca carrega Prisma se não houver DATABASE_URL).
 */
export class PrismaFeedStore implements FeedProductStore {
  private readonly prisma: any;

  constructor() {
    const { prisma } = require("@/engines/product-index/prisma-client");
    this.prisma = prisma;
  }

  private activeKeysCache: { at: number; keys: string[] | null } | null = null;

  /**
   * Lojas "vivas" (01/12/2026): só entra na busca produto de merchant que
   * sincronizou com sucesso nos últimos ACTIVE_WINDOW_DAYS. Loja que saiu da
   * Awin (ou cujo feed parou) deixava no banco produtos com preço velho e link
   * que talvez nem pague mais comissão — ex.: Casas Bahia, fora da lista de
   * feeds desde a última sincronização de agosto.
   * Fail-open: se NENHUM merchant estiver fresco (cron parado), não filtra —
   * catálogo velho é melhor que busca vazia. Cache de 10 min.
   */
  private async activeMerchantKeys(): Promise<string[] | null> {
    const TTL_MS = 10 * 60 * 1000;
    if (this.activeKeysCache && Date.now() - this.activeKeysCache.at < TTL_MS) return this.activeKeysCache.keys;
    const ACTIVE_WINDOW_DAYS = 10;
    let keys: string[] | null = null;
    try {
      const since = new Date(Date.now() - ACTIVE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
      const all = await this.prisma.feedMerchant.findMany({ select: { merchantKey: true, lastSyncAt: true, status: true } });
      const fresh = all.filter((r: { lastSyncAt: Date | null }) => r.lastSyncAt != null && r.lastSyncAt >= since);
      // Só filtra quando o pipeline está saudável (>= 80% dos merchants
      // frescos): durante uma ressincronização em massa, ou com o cron
      // quebrado, esconder os "velhos" esvaziaria a busca.
      keys = all.length > 0 && fresh.length / all.length >= 0.8 ? fresh.map((r: { merchantKey: string }) => r.merchantKey) : null;
    } catch {
      keys = null;
    }
    this.activeKeysCache = { at: Date.now(), keys };
    return keys;
  }

  async getFingerprints(merchantKey: string): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    let cursor: string | null = null;
    for (;;) {
      const rows: Array<FingerprintFields & { id: string; externalId: string }> = await this.prisma.feedProduct.findMany({
        where: { merchantKey },
        select: { id: true, externalId: true, title: true, priceBRL: true, imageUrl: true, deeplink: true, inStock: true, gtin: true, brand: true, category: true },
        orderBy: { id: "asc" },
        take: FINGERPRINT_PAGE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      for (const r of rows) out.set(r.externalId, fingerprint(r));
      if (rows.length < FINGERPRINT_PAGE) break;
      cursor = rows[rows.length - 1].id;
    }
    return out;
  }

  async countByMerchant(merchantKey: string): Promise<number> {
    return this.prisma.feedProduct.count({ where: { merchantKey } });
  }

  async getByMerchant(merchantKey: string): Promise<FeedProductRecord[]> {
    const rows = await this.prisma.feedProduct.findMany({ where: { merchantKey } });
    return rows.map((r: any) => ({
      merchantKey: r.merchantKey, merchantName: r.merchantName, externalId: r.externalId,
      gtin: r.gtin, title: r.title, description: r.description, brand: r.brand,
      category: r.category, priceBRL: r.priceBRL, imageUrl: r.imageUrl,
      deeplink: r.deeplink, inStock: r.inStock,
    }));
  }

  /**
   * Evidência real de produção: um `upsert()` por produto (30k+ round-trips
   * de rede pro Postgres na Adidas) estourou o timeout da função
   * (FUNCTION_INVOCATION_TIMEOUT em 60s). Corrigido: `added` vai em UM
   * `createMany` por lote (single round-trip, `skipDuplicates` usa o
   * @@unique([merchantKey, externalId])) — é o caminho comum na primeira
   * sincronização de um merchant (tudo "added", nada "updated" ainda).
   * `updated` TAMBÉM em lote (01/12/2026): um upsert por linha parecia ok
   * "porque o refresh muda pouco", mas depois de 4 meses sem sincronizar
   * quase tudo mudou — Posthaus (56k) e Nike estouraram os 300s, Consul
   * levou 44s para 333 linhas. Agora: deleteMany + createMany do lote numa
   * única transação (2 round-trips por lote de 500, atômico). O `id` interno
   * (cuid) não é referenciado por nada — a identidade pública é
   * merchantKey + externalId, preservada.
   */
  async applyDiff(merchantKey: string, diff: FeedDiff): Promise<void> {
    if (diff.added.length > 0) {
      await this.prisma.feedProduct.createMany({ data: diff.added, skipDuplicates: true });
    }
    if (diff.updated.length > 0) {
      const ids = diff.updated.map((r) => r.externalId);
      await this.prisma.$transaction([
        this.prisma.feedProduct.deleteMany({ where: { merchantKey, externalId: { in: ids } } }),
        this.prisma.feedProduct.createMany({ data: diff.updated, skipDuplicates: true }),
      ]);
    }
    // Em lotes: um feed grande pode remover dezenas de milhares de itens de uma vez.
    for (let i = 0; i < diff.removedIds.length; i += DELETE_CHUNK) {
      const chunk = diff.removedIds.slice(i, i + DELETE_CHUNK);
      await this.prisma.feedProduct.deleteMany({ where: { merchantKey, externalId: { in: chunk } } });
    }
  }

  /**
   * Evidência real de produção: `findMany()` SEM filtro (trazia as ~36 mil
   * linhas inteiras do Postgres em TODA busca) causou HTTP 504 (30s+) na
   * consulta "adidas" assim que o catálogo real (~30k produtos da Adidas)
   * entrou no banco. Corrigido: filtro grosseiro no PRÓPRIO SQL (marca/
   * categoria/palavras-chave via ILIKE + faixa de preço) reduz o que viaja
   * do banco pra memória; o filtro FINO (matchesQuery, mesma semântica do
   * InMemoryFeedStore — overlap de tokens) roda depois, sobre um conjunto já
   * pequeno. LIMIT de segurança: nenhum conector precisa devolver milhares de
   * candidatos pro Ranking Engine decidir.
   *
   * Causa raiz comprovada (Sprint FSKE, "ar condicionado samsung" sumia):
   * marca entrava como só MAIS UM ramo do OR geral, competindo com as
   * palavras-chave pelo mesmo orçamento de SEARCH_LIMIT. Evidência ao vivo:
   * pra "ar samsung" e "condicionado samsung" o SQL sempre batia no teto de
   * 300 linhas (orLength=7 igual nos dois), mas o filtro fino aprovava 300/300
   * num caso e 0/300 no outro — ou seja, o LOTE de 300 linhas devolvido era
   * completamente diferente: "condicionado" é raro (o teto captura sobretudo
   * matches reais), "ar" é um substring comum que bate em milhares de linhas
   * de QUALQUER marca no catálogo inteiro (~36 mil produtos, Adidas sozinha
   * tem ~30 mil) — sem ORDER BY, a ordem física devolvida nem sempre inclui
   * as ~15 linhas reais da Samsung. Correção estrutural (beneficia qualquer
   * marca/categoria com o mesmo padrão, não é exceção pontual): quando a
   * marca é conhecida, ela ANCORA a busca (AND) e as palavras-chave só
   * REFINAM dentro do universo já restrito àquela marca — o universo cai de
   * ~36 mil para algumas centenas/milhares antes do corte, então um token
   * curto/comum não afoga mais o SEARCH_LIMIT com linhas de outras marcas.
   */
  /**
   * BUSCA EM CASCATA (Cobertura de Busca, 03/12/2026). A marca que o Intent
   * Engine INFERE do modelo ("RTX 4060" → NVIDIA, "PlayStation 5" → Sony)
   * ancorava a busca e zerava o pool: as lojas cadastram a marca como
   * "Inno3D"/"PNY"/"PlayStation". Evidência em produção: "rtx" sem marca
   * achava 41, "geforce" (marca NVIDIA) achava 0; "playstation" achava 2
   * consoles PS5, "PlayStation 5" (marca Sony) achava 0.
   * Regra: marca ESCRITA pelo usuário nunca é removida. Marca só inferida
   * ancora a 1ª tentativa; se ela trouxer pouco, a 2ª roda sem âncora e
   * SOMA ao resultado. Quem decide se o produto é o certo continua sendo a
   * relevância (modelo, capacidade, voltagem…) — nada é trocado por outro.
   */
  async search(query: ProductQuery): Promise<Product[]> {
    const first = await this.searchOnce(query);
    if (!query.brand || first.length >= CASCADE_MIN_RESULTS || brandWrittenInKeywords(query)) return first;
    const second = await this.searchOnce({ ...query, brand: undefined, fskeBoostTerms: [] });
    const seen = new Set(first.map((p) => p.id));
    return [...first, ...second.filter((p) => !seen.has(p.id))];
  }

  private async searchOnce(query: ProductQuery): Promise<Product[]> {
    // RETRIEVAL_POOL, não "limite de resultados": é a recuperação interna,
    // sempre reordenada por relevância ANTES de Search Quality/Ranking (ver
    // score abaixo). Reconstrução do motor de busca — "air fryer" comprovava
    // o bug: com um único OR solto e take=300 sem ORDER BY, os 300 vagas
    // eram tomados por "Tênis Nike Air Max" (bate em "air") antes de products
    // reais de air fryer serem sequer lidos do banco.
    const RETRIEVAL_POOL = 1200;
    // Hífen -> espaço: bug real de produção ("placa-mãe" zerava, achado=430,
    // final=0). O tokenizador preserva o hífen no keyword, mas o `contains`
    // do Postgres é substring LITERAL — "placa-mãe" nunca bate num título
    // real escrito "Placa Mãe ASUS..." (espaço, não hífen). Normaliza aqui,
    // não no tokenizador (mudar o tokenizador afetaria todo o resto do
    // pipeline) — vale pra QUALQUER termo composto por hífen, não é
    // hardcode de "placa-mãe".
    // Query Canônica (Fase 18): mesmo mecanismo de dedup usado na saída do
    // Intent Engine — chamado de novo aqui porque `query.keywords` pode vir
    // de outros caminhos além do IntentEngine (ex.: fallback de
    // canonicalTokens(effectiveText) no discovery-service), então o
    // retrieval nunca pode assumir que já chegou canônico.
    const keywords = canonicalizeKeywords(query.keywords ?? []);
    // FSKE (Fusion Shopping Knowledge Engine): termos da categoria semântica
    // resolvida (ex.: "ar condicionado", "split", "windfree" pra
    // climatização) só entram aqui DENTRO do universo já ancorado por marca
    // — nunca no OR livre sem marca, onde reintroduziriam o mesmo problema
    // de afogamento que a ancoragem por marca corrigiu.
    const boostTerms = query.brand ? (query.fskeBoostTerms ?? []) : [];
    // Exclui o(s) termo(s) que É a própria marca do refinamento — sem isso,
    // "tênis nike" bastava bater com "nike" (já garantido pelo AND abaixo),
    // tornando "tênis" decorativo e deixando passar qualquer produto Nike
    // (short, camisa, meia). O refinamento precisa de um termo DIFERENTE.
    const brandLower = query.brand?.trim().toLowerCase();
    const refineKeywords =
      brandLower != null
        ? keywords.filter((k) => {
            const kLower = k.trim().toLowerCase();
            // hasWord, não .includes(): "calvin" é PARTE de "Calvin Klein" de
            // propósito (marca composta) — mas continua exigindo fronteira de
            // palavra dos dois lados, não substring arbitrário.
            return kLower !== brandLower && !hasWord(brandLower, kLower) && !hasWord(kLower, brandLower);
          })
        : keywords;
    // Palavras de uso ("trabalho", "estudo") não identificam o produto — ver USE_ONLY_TERMS.
    const refineTerms = [...refineKeywords, ...boostTerms].filter((k) => !USE_ONLY_TERMS.has(k.trim().toLowerCase()));
    // AND estrito ANCORADO NO TÍTULO (não brand/category): bug real de
    // produção — "mouse gamer"/"teclado mecânico"/"monitor gamer" traziam
    // produto genérico (mouse de escritório, teclado de membrana, monitor de
    // pressão arterial) porque o segundo termo ("gamer"/"mecânico") batia
    // via CATEGORY (rótulo amplo de departamento do merchant, ex. categoria
    // "Periféricos Gamer" contendo QUALQUER mouse) em vez de estar no título
    // do produto específico. Título é o sinal mais forte de identidade real
    // do produto; category/brand continuam disponíveis no FALLBACK OR (mais
    // permissivo, só usado quando o AND estrito não junta pool suficiente) —
    // não perde recall, só deixa de deixar um rótulo de departamento
    // satisfazer sozinho uma combinação AND de alta precisão.
    // Equivalentes de varejo ("fritadeira sem óleo" ↔ "air fryer") — Qualidade de Busca 02/12/2026.
    // Cobertura de Busca (03/12/2026): frase sem equivalente vira AND de
    // palavras (cada uma com variantes de acento) — "intel core i5" casa com
    // "Intel® Core™ i5", "placa de video" com "Placa de Vídeo".
    const titleHas = (w: string) => ({ OR: accentVariants(w).map((e) => ({ title: { contains: e, mode: "insensitive" } })) });
    const fieldOrStrict = (k: string): any[] => {
      const eq = retrievalEquivalents(k);
      if (eq.length > 1) return eq.flatMap(accentVariants).map((e) => ({ title: { contains: e, mode: "insensitive" } }));
      const words = phraseWords(k);
      if (words.length === 0) return [{ title: { contains: k, mode: "insensitive" } }];
      return [{ AND: words.map(titleHas) }];
    };
    const fieldOr = (k: string) => [
      ...fieldOrStrict(k),
      { brand: { contains: k, mode: "insensitive" } },
      { category: { contains: k, mode: "insensitive" } },
    ];
    // Âncora de marca: campo marca OU título ("Notebook Dell…" com marca = loja).
    // Marca curta ("lg", "hp") só no campo marca: "lg" é substring de "algodão".
    const brandAnchor = (b: string) =>
      b.trim().length >= 4
        ? { OR: [{ brand: { contains: b, mode: "insensitive" } }, { title: { contains: b, mode: "insensitive" } }] }
        : { brand: { contains: b, mode: "insensitive" } };

    const baseWhere: any = {};
    const activeKeys = await this.activeMerchantKeys();
    if (activeKeys) baseWhere.merchantKey = { in: activeKeys };
    if (query.priceMax != null || query.priceMin != null) {
      baseWhere.priceBRL = {};
      if (query.priceMax != null) baseWhere.priceBRL.lte = query.priceMax;
      if (query.priceMin != null) baseWhere.priceBRL.gte = query.priceMin;
    }

    // ESTRATÉGIA PRIMÁRIA — combinação de tokens (Reconstrução do motor de
    // busca, Regra 3-C): exige TODOS os termos de refino, não QUALQUER um.
    // "air"+"fryer" juntos têm prioridade enorme sobre "air" sozinho — é
    // isso que impede "Tênis Nike Air Max" de tomar o lugar de air fryers
    // reais no pool de recuperação. Com marca, o AND já inclui a marca (igual
    // ao comportamento anterior); sem marca, só vira AND quando há >=2 termos
    // pra combinar (1 termo isolado não tem "combinação" possível).
    const andConditions = refineTerms.map((k) => ({ OR: fieldOrStrict(k) }));
    const andWhere: any = { ...baseWhere };
    if (query.brand) andWhere.AND = [brandAnchor(query.brand), ...andConditions];
    else if (andConditions.length > 1) andWhere.AND = andConditions;
    const shouldRunAnd = query.brand != null || andConditions.length > 1;

    let rows: any[] = shouldRunAnd ? await this.prisma.feedProduct.findMany({ where: andWhere, take: RETRIEVAL_POOL }) : [];

    // ESTRATÉGIA DE FALLBACK — nunca aceitar recall zero por rigidez demais
    // (Regra 2): se o AND devolveu pouco (ou nem rodou, caso de 0-1 termo),
    // complementa com o OR solto de sempre — SOMA ao pool, nunca substitui.
    const MIN_POOL_BEFORE_FALLBACK = 40;
    if (rows.length < MIN_POOL_BEFORE_FALLBACK) {
      const keywordOr = refineTerms.flatMap(fieldOr);
      if (query.brand || keywordOr.length > 0) {
        const orWhere: any = { ...baseWhere };
        if (query.brand) {
          orWhere.AND = [brandAnchor(query.brand)];
          if (keywordOr.length > 0) orWhere.AND.push({ OR: keywordOr });
        } else {
          orWhere.OR = keywordOr;
        }
        const orRows = await this.prisma.feedProduct.findMany({ where: orWhere, take: RETRIEVAL_POOL });
        const seen = new Set(rows.map((r: any) => r.id));
        for (const r of orRows) if (!seen.has(r.id)) { rows.push(r); seen.add(r.id); }
      }
    }

    const all = rows.map((r: any) =>
      feedRecordToProduct({
        merchantKey: r.merchantKey, merchantName: r.merchantName, externalId: r.externalId,
        gtin: r.gtin, title: r.title, description: r.description, brand: r.brand,
        category: r.category, priceBRL: r.priceBRL, imageUrl: r.imageUrl,
        deeplink: r.deeplink, inStock: r.inStock,
      }),
    );
    const kept = all.filter((p: Product) => matchesQuery(p, query));

    // SCORE DE RELEVÂNCIA (Regra 4): ordena pelo número de termos de refino
    // que o produto realmente contém, ANTES de Search Quality/Ranking rodarem
    // — nunca depois. Garante que "air fryer" real (2 termos) fique à frente
    // de "Nike Air Max" (1 termo) mesmo quando os dois sobrevivem ao filtro
    // fino, e que o corte de apresentação nunca trunque os matches fortes.
    if (refineTerms.length > 0) {
      // Score em DOIS níveis, título sempre pesa mais que brand/category:
      // bug real de produção — "mouse gamer" trazia "Mouse Maxprint" (sem
      // "gamer" em lugar nenhum) empatado/à frente de "Mouse Gamer Rgb
      // Lehmox" (as 2 palavras no próprio título) porque o score antigo
      // somava QUALQUER campo igual, e o Ranking (preço/popularidade,
      // arquivo intocado) decidia o desempate — um mouse comum mais barato
      // vencia um mouse gamer real só por ser mais barato. titleScore conta
      // só o que está no TÍTULO (identidade real do produto); fullScore
      // (título+descrição+marca+categoria) só desempata DENTRO do mesmo
      // titleScore — nunca deixa um match fraco (só rótulo de
      // departamento) empatar com um match forte (termo no próprio nome).
      const relevance = (p: Product) => {
        const titleTokens = canonicalTokens(p.title);
        const fullSet = tokenSet([p.title, p.description, p.brand.name, p.category.name].join(" "));
        let titleScore = 0;
        let fullScore = 0;
        for (const term of refineTerms) {
          const termTokens = canonicalTokens(term);
          if (overlap(termTokens, new Set(titleTokens)) > 0) titleScore++;
          if (overlap(termTokens, fullSet) > 0) fullScore++;
        }
        return { titleScore, fullScore };
      };
      kept.sort((a: Product, b: Product) => {
        const ra = relevance(a);
        const rb = relevance(b);
        if (rb.titleScore !== ra.titleScore) return rb.titleScore - ra.titleScore;
        return rb.fullScore - ra.fullScore;
      });
    }

    return kept;
  }

  async getMerchantState(merchantKey: string): Promise<FeedMerchantState | null> {
    const m = await this.prisma.feedMerchant.findUnique({ where: { merchantKey } });
    if (!m) return null;
    return {
      merchantKey: m.merchantKey, merchantName: m.merchantName, awinAdvertiserId: m.awinAdvertiserId,
      feedId: m.feedId, status: m.status, productCount: m.productCount,
      lastSyncAt: m.lastSyncAt ? m.lastSyncAt.toISOString() : null,
      lastDurationMs: m.lastDurationMs, lastError: m.lastError,
      retryCount: m.retryCount ?? 0, nextRetryAt: m.nextRetryAt ? m.nextRetryAt.toISOString() : null,
    };
  }

  async upsertMerchantState(state: FeedMerchantState): Promise<void> {
    await this.prisma.feedMerchant.upsert({
      where: { merchantKey: state.merchantKey },
      create: {
        merchantKey: state.merchantKey, merchantName: state.merchantName, awinAdvertiserId: state.awinAdvertiserId,
        feedId: state.feedId, status: state.status, productCount: state.productCount,
        lastSyncAt: state.lastSyncAt ? new Date(state.lastSyncAt) : null,
        lastDurationMs: state.lastDurationMs, lastError: state.lastError,
        retryCount: state.retryCount, nextRetryAt: state.nextRetryAt ? new Date(state.nextRetryAt) : null,
      },
      update: {
        merchantName: state.merchantName, awinAdvertiserId: state.awinAdvertiserId, feedId: state.feedId,
        status: state.status, productCount: state.productCount,
        lastSyncAt: state.lastSyncAt ? new Date(state.lastSyncAt) : null,
        lastDurationMs: state.lastDurationMs, lastError: state.lastError,
        retryCount: state.retryCount, nextRetryAt: state.nextRetryAt ? new Date(state.nextRetryAt) : null,
      },
    });
  }

  async allMerchantStates(): Promise<FeedMerchantState[]> {
    const rows = await this.prisma.feedMerchant.findMany();
    return rows.map((m: any) => ({
      merchantKey: m.merchantKey, merchantName: m.merchantName, awinAdvertiserId: m.awinAdvertiserId,
      feedId: m.feedId, status: m.status, productCount: m.productCount,
      lastSyncAt: m.lastSyncAt ? m.lastSyncAt.toISOString() : null,
      lastDurationMs: m.lastDurationMs, lastError: m.lastError,
      retryCount: m.retryCount ?? 0, nextRetryAt: m.nextRetryAt ? m.nextRetryAt.toISOString() : null,
    }));
  }

  async totalProductCount(): Promise<number> {
    return this.prisma.feedProduct.count();
  }
}

let instance: FeedProductStore | null = null;

/** Composition root do store — mesmo padrão de buildRepository() do container.ts. */
export function getFeedStore(): FeedProductStore {
  if (instance) return instance;
  const { config } = require("@/kernel/config");
  if (config.database.enabled) {
    try {
      instance = new PrismaFeedStore();
      return instance;
    } catch {
      // sem Prisma disponível -> cai pra memória, igual buildRepository()
    }
  }
  instance = new InMemoryFeedStore();
  return instance;
}

/** Só para testes. */
export function _resetFeedStoreForTests(): void {
  instance = null;
}
