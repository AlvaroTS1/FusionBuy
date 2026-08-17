/**
 * Fusion Shopping Knowledge Engine (FSKE)
 * Camada semântica permanente do Fusion Buy — entre o Query Engine e o Feed
 * Store. 100% determinístico: zero IA, zero LLM, zero embeddings, zero
 * banco vetorial, zero chamada externa. Toda a base de conhecimento
 * (marcas/categorias/famílias/aliases/relações negativas) é carregada uma
 * única vez a partir de JSON versionado (knowledge/) e mantida em memória.
 *
 * Uso típico:
 *   const fske = resolveShoppingKnowledge("Samsung Galaxy S25");
 *   // fske.category === "smartphones", fske.family === "samsung-galaxy",
 *   // fske.line === "s", fske.brand === "samsung"
 *
 *   const { score } = scoreProduct(fske, { title, brandName, categoryName });
 *
 * Nenhum engine existente é reescrito por causa do FSKE — ele só produz um
 * resultado adicional que outros engines (Feed Store, composição de
 * relevância) podem opcionalmente consumir.
 */
export { resolveShoppingKnowledge } from "./category-resolver";
export { scoreProduct } from "./semantic-matcher";
export { categoryTerms } from "./knowledge";
export { getDiscoveryPanel } from "./discovery";
export type {
  BrandId,
  CategoryId,
  DetectedLine,
  DiscoveryPanel,
  DiscoveryPanelKind,
  FamilyId,
  FskeResult,
  LineId,
  RefinementOption,
  SemanticScore,
} from "./types";
export type { ScorableProduct } from "./semantic-matcher";
