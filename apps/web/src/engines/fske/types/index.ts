/**
 * Fusion Shopping Knowledge Engine (FSKE) · Tipos
 * Camada semântica determinística — zero IA, zero rede, tudo em memória.
 */

export type CategoryId = string;
export type BrandId = string;
export type FamilyId = string;
export type LineId = string;

export interface CategoryNode {
  id: CategoryId;
  label: string;
  parent: CategoryId | null;
  terms: string[];
  /** Emoji — puramente apresentacional (Fusion Discovery Experience). */
  icon?: string;
}

export interface BrandNode {
  id: BrandId;
  label: string;
  /** Categorias que esta marca legitimamente produz. */
  categories: CategoryId[];
}

export interface FamilyLine {
  id: LineId;
  label: string;
  /** Prefixos alfabéticos da linha (ex.: "s" casa "s25", "s26"...); "fold"/"z fold" casam por si só. */
  prefixes: string[];
}

export interface FamilyNode {
  id: FamilyId;
  label: string;
  brand: BrandId;
  /** Uma família normalmente vive numa categoria; a Linha Branca cobre várias. */
  category: CategoryId | CategoryId[];
  terms: string[];
  lines?: Record<LineId, FamilyLine>;
  /** Emoji — puramente apresentacional (Fusion Discovery Experience). */
  icon?: string;
}

/** Uma detecção de linha específica dentro de uma família (ex.: "S" em "Galaxy S25"). */
export interface DetectedLine {
  family: FamilyId;
  line: LineId;
  label: string;
}

/** Saída do FSKE para uma consulta de compra. */
export interface FskeResult {
  /** Texto original recebido. */
  rawText: string;
  /** Categoria ampla resolvida (ou null se não identificada). */
  category: CategoryId | null;
  /** Família de produto resolvida (ex.: "samsung-galaxy"), ou null. */
  family: FamilyId | null;
  /** Linha dentro da família (ex.: "s" de Galaxy S), ou null. */
  line: LineId | null;
  /** Marca resolvida (ex.: "samsung"), ou null. */
  brand: BrandId | null;
  /** Termos alternativos que resolvem para a mesma entidade. */
  aliases: string[];
  /** Categorias que devem ser priorizadas (normalmente [category]). */
  semanticBoost: CategoryId[];
  /** Categorias que NUNCA devem competir com a intenção resolvida. */
  semanticDownrank: CategoryId[];
  /** 0-100 — confiança da resolução (família+linha > categoria+marca > categoria > nada). */
  confidence: number;
}

/** Pontuação semântica de um produto candidato contra um FskeResult. */
export interface SemanticScore {
  /** 0-100. */
  score: number;
  /** true quando o produto caiu numa categoria que NUNCA deve competir com a intenção (ex.: cooktop numa busca de celular) — sinal explícito, não um limiar numérico frágil. */
  downranked: boolean;
  /** Motivos legíveis (auditoria/explicabilidade), na ordem em que pesaram. */
  reasons: string[];
}

/**
 * Fusion Discovery Experience — uma opção clicável do painel de refinamento.
 * `query` é o texto que substitui a busca atual quando o usuário clica (o
 * MESMO mecanismo de busca já existente, nunca um caminho novo).
 */
export interface RefinementOption {
  label: string;
  query: string;
  icon: string | null;
}

/**
 * Que TIPO de pergunta o painel representa — a UI usa isso pra escolher o
 * template de frase certo no dicionário de i18n (o FSKE nunca monta texto de
 * interface pronto: só marca/família/categoria são dados, a frase é cópia).
 */
export type DiscoveryPanelKind = "brand" | "family-line" | "category-brand";

/** Painel de refinamento — null quando a busca já é específica o bastante. */
export interface DiscoveryPanel {
  kind: DiscoveryPanelKind;
  /** O assunto da pergunta (ex.: "Samsung", "Galaxy Smartphones", "Notebooks") — interpolado no template de i18n. */
  subject: string;
  options: RefinementOption[];
}
