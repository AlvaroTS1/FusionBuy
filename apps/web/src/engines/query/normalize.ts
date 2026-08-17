/**
 * Intelligent Query Engine · Normalização
 * Remove acentos, caixa, pontuação, emoji e espaços redundantes.
 * `deaccentLower` preserva pontuação/dígitos (para orçamento);
 * `normalize` produz texto limpo só com [a-z0-9] e espaços.
 */

/** minúsculo + sem acentos, preservando pontuação e dígitos. */
export function deaccentLower(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, ""); // remove marcas de acento
}

/** texto totalmente normalizado: só letras/dígitos separados por espaço único. */
export function normalize(input: string): string {
  return deaccentLower(input)
    .replace(/[^a-z0-9]+/g, " ") // pontuação, emoji, símbolos -> espaço
    .trim()
    .replace(/\s+/g, " ");
}
