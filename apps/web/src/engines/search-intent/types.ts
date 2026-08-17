/**
 * Search Intent — contrato formal (Reconstrução do núcleo de busca)
 * Representação estruturada da intenção de busca e do papel de um produto
 * candidato. Não substitui os mecanismos de matching já existentes
 * (hasWord/unorderedPhraseMatch/QUERY_RULES) — formaliza o CONTRATO entre
 * eles, para que cada camada do pipeline possa ser testada isoladamente
 * (query -> intent, product -> profile, intent x profile -> eligibility)
 * em vez de só o resultado final de ponta a ponta.
 */

/** Papel que um objeto (da query ou de um produto) desempenha em relação ao que foi pedido. */
export type ProductRole =
  | "primary_product" // é o produto principal pedido
  | "accessory" // acessório/peça compatível com o produto principal (capa, carregador, controle)
  | "packaging" // embalagem/caixa vazia do produto (não o produto em si)
  | "media" // livro/mídia/conteúdo que apenas menciona ou fala sobre o produto
  | "toy" // miniatura/brinquedo/colecionável do produto
  | "unknown"; // sem evidência suficiente para decidir — NUNCA tratado como "false"/incompatível

/**
 * Intenção estruturada extraída da query. `role` aqui é o papel que o
 * usuário está PEDINDO (ex.: "capa para iphone" -> role="accessory"),
 * não o papel de nenhum produto específico.
 */
export interface SearchIntent {
  originalQuery: string;
  /** Objeto/cabeça da consulta — o que o usuário está pedindo literalmente ("capa", "iphone", "memoria ram"). */
  object: string;
  /** Papel implícito na estrutura da própria consulta. */
  role: ProductRole;
  /**
   * Alvo de compatibilidade, quando a consulta usa uma estrutura relacional
   * ("X para Y", "X for Y", "X compatível com Y"): `object` é o que se
   * busca, `compatibilityTarget` é aquilo com que deve ser compatível.
   * null quando a consulta não tem essa estrutura (é o produto principal).
   */
  compatibilityTarget: string | null;
}

/**
 * Perfil normalizado de um produto candidato — a mesma pergunta ("isso é o
 * produto ou só fala sobre ele?") do lado do candidato. Campos booleanos
 * nunca aparecem como `false` quando não há evidência: a ausência de sinal
 * é representada por `role: "unknown"`, nunca inferida como contradição.
 */
export interface ProductProfile {
  title: string;
  brand: string | null;
  category: string | null;
  /** Papel inferido a partir de evidência textual (título, nunca descrição de terceiro ruidosa). */
  role: ProductRole;
  /** Termo(s) que evidenciaram o role (para observabilidade/depuração). */
  roleEvidence: string | null;
}
