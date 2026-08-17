/**
 * Fusion Intent Clarification Engine™ · Contratos
 * Motor 100% novo e desacoplado. Roda ANTES do Query/Intent Engine — não
 * importa nem depende deles. Comunicação com o resto do sistema é só por
 * estes contratos (tipos simples) + composição no ponto de entrada (cliente).
 *
 * Princípio da Sprint: nunca inventar, nunca exagerar, nunca omitir. Este
 * motor só faz uma pergunta quando genuinamente não sabe o suficiente —
 * nunca finge certeza que não tem.
 */

export interface ClarificationOption {
  /** Texto do chip mostrado ao usuário (ex.: "SSD NVMe"). */
  label: string;
  /** Texto que enriquece a consulta original quando esta opção é escolhida. */
  enrich: string;
}

export interface ClarificationQuestion {
  /** Categoria detectada (chave interna da regra), ex.: "ssd". */
  categoryKey: string;
  /** Pergunta com personalidade (emoji + tom leve), nunca genérica de formulário. */
  prompt: string;
  options: ClarificationOption[];
  /**
   * Nota opcional baseada em histórico REAL do Memory Engine (Objetivo 2),
   * ex.: "Percebi que você normalmente procura hardware. Quer que eu já
   * procure SSD NVMe?". Só aparece quando há histórico suficiente — nunca
   * fabricado. Some/vazio quando não há sinal de memória aplicável.
   */
  memoryNote?: string;
}

export interface ClarificationResult {
  needsClarification: boolean;
  /** Só preenchido quando needsClarification = true. */
  question?: ClarificationQuestion;
  /** Motivo determinístico (auditável) da decisão — nunca "a IA achou". */
  reason: "clear" | "known_ambiguous_category" | "ambiguous_brand_term" | "too_short";
}

/**
 * Porta somente-leitura para o Memory Engine (Objetivo 2). Este motor NUNCA
 * importa a classe concreta do Memory Engine — apenas este contrato mínimo,
 * estruturalmente igual ao retorno real de `MemoryEngine.topPreferences()`.
 * Sem histórico suficiente, o motor funciona normalmente (memória é opcional).
 */
export interface MemoryHint {
  categories: string[];
  brands: string[];
}

/** Uma entrada da tabela extensível de categorias (centenas possíveis). */
export interface CategoryRule {
  /** Chave interna estável (usada em métricas/testes), ex.: "ssd". */
  key: string;
  /** Tokens canônicos que disparam esta regra (após tokenização da Query Engine). */
  triggers: string[];
  /** Uma ou mais variações de pergunta (o motor varia o tom, nunca repete robótico). */
  prompts: string[];
  options: ClarificationOption[];
  /**
   * Palavras (minúsculas) que, se aparecerem numa categoria/marca do
   * histórico do Memory Engine, disparam a nota personalizada (Objetivo 2).
   * Opcional — sem isso, a regra funciona normalmente, só sem a nota.
   */
  familyHints?: string[];
}
