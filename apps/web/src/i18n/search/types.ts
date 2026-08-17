/** Glossário de busca de um idioma -> português (canônico interno). */
export interface SearchDictionary {
  /** Frases de 2+ palavras, casadas ANTES das palavras soltas (mais específico vence). */
  phrases: Record<string, string>;
  /** Palavras soltas, fallback pra tudo que a frase não cobriu. */
  words: Record<string, string>;
}
