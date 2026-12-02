/**
 * Intelligent Query Engine · Léxico (Sprint 6)
 * Dicionários determinísticos: stopwords, sinônimos, categorias e entidades.
 * Tudo em forma NORMALIZADA (minúsculo, sem acento) para casar com o normalizador.
 * Nenhuma IA, nenhum embedding, nenhum GPT.
 */

// Stopwords em forma normalizada (sem acento). "ate" (de "até") entra aqui — era a
// causa do bug de substring "ate" ⊂ "bateria".
export const STOPWORDS = new Set([
  "a", "o", "as", "os", "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das",
  "para", "pra", "pro", "por", "com", "sem", "ate", "e", "ou", "no", "na", "nos", "nas",
  "em", "que", "meu", "minha", "meus", "minhas", "quero", "queria", "gostaria", "preciso",
  "comprar", "procurando", "procuro", "busco", "buscando", "reais", "real", "r", "the",
  "algum", "alguma", "melhor", "bom", "boa", "mais", "menos", "muito", "muita", "ao", "aos",
  "seu", "sua", "me", "custa", "valor", "faixa", "torno", "volta", "cerca", "aproximadamente",
]);

// Palavras-número (pt-BR), normalizadas — usadas para orçamento e removidas dos tokens.
export const NUMBER_WORDS = new Set([
  "zero", "um", "uma", "dois", "duas", "tres", "quatro", "cinco", "seis", "sete", "oito",
  "nove", "dez", "onze", "doze", "treze", "quatorze", "catorze", "quinze", "dezesseis",
  "dezessete", "dezoito", "dezenove", "vinte", "trinta", "quarenta", "cinquenta", "sessenta",
  "setenta", "oitenta", "noventa", "cem", "cento", "duzentos", "trezentos", "quatrocentos",
  "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos", "mil", "milhao",
  "milhoes", "milhoes", "e",
]);

// Sinônimos de frase (multi-palavra) — aplicados sobre a string normalizada.
export const PHRASE_SYNONYMS: Array<[RegExp, string]> = [
  [/\bcomputador portatil\b/g, "notebook"],
  [/\bnote book\b/g, "notebook"],
  [/\bsapatilha esportiva\b/g, "tenis"],
  [/\brunning shoe\b/g, "tenis corrida"],
  [/\bsmart tv\b/g, "tv"],
  [/\btelevisor\b/g, "tv"],
  [/\bgeladeira duplex\b/g, "geladeira"],
  [/\bfone de ouvido\b/g, "fone"],
  [/\bplay station\b/g, "playstation"],
  // Qualidade de Busca (02/12/2026): equivalências reais do varejo brasileiro.
  // Aplicadas dos DOIS lados (consulta e título) — "Fritadeira Elétrica Sem
  // Óleo" e "Air Fryer" viram o mesmo produto; especificidade (marca, litros,
  // voltagem) continua nos outros tokens.
  [/\bfritadeira (eletrica )?sem oleo\b/g, "air fryer"],
  [/\bairfryer\b/g, "air fryer"],
  [/\brelogio inteligente\b/g, "smartwatch"],
  [/\bsmart watch\b/g, "smartwatch"],
];

/**
 * Equivalentes de RECUPERAÇÃO (SQL `contains`, sem normalização de acento):
 * um termo da consulta casa com qualquer grafia equivalente no título.
 * Só amplia o retrieval; a relevância final continua decidindo a ordem.
 */
const AIR_FRYER = ["air fryer", "airfryer", "fritadeira sem óleo", "fritadeira sem oleo", "fritadeira elétrica sem óleo", "fritadeira eletrica sem oleo"];
const SMARTWATCH = ["smartwatch", "smart watch", "relógio inteligente", "relogio inteligente"];
export const RETRIEVAL_EQUIVALENTS: Record<string, string[]> = {
  "air fryer": AIR_FRYER,
  airfryer: AIR_FRYER,
  "fritadeira sem óleo": AIR_FRYER,
  "fritadeira sem oleo": AIR_FRYER,
  "fritadeira elétrica sem óleo": AIR_FRYER,
  smartwatch: SMARTWATCH,
  "smart watch": SMARTWATCH,
  "relógio inteligente": SMARTWATCH,
  "relogio inteligente": SMARTWATCH,
  // "Apple Watch" vira "relógio" no Intent Engine, mas o título diz "Watch".
  relógio: ["relógio", "relogio", "watch"],
  relogio: ["relógio", "relogio", "watch"],
};

export function retrievalEquivalents(term: string): string[] {
  return RETRIEVAL_EQUIVALENTS[term.trim().toLowerCase()] ?? [term];
}

/**
 * Cobertura de Busca (03/12/2026). O `contains` do Postgres diferencia
 * acento: "placa de video" voltava 0 linhas e "placa de vídeo" 30. Grafias
 * do varejo para as palavras mais comuns; só amplia a recuperação.
 */
const ACCENTED: Record<string, string> = {
  video: "vídeo", relogio: "relógio", oleo: "óleo", eletrica: "elétrica", eletrico: "elétrico",
  tenis: "tênis", maquina: "máquina", cafe: "café", agua: "água", camera: "câmera", portatil: "portátil",
  sofa: "sofá", colchao: "colchão", fogao: "fogão", memoria: "memória", audio: "áudio", lampada: "lâmpada",
  escritorio: "escritório", bebe: "bebê", ceramica: "cerâmica", eletronico: "eletrônico",
  reclinavel: "reclinável", bone: "boné", calcado: "calçado", calca: "calça", oculos: "óculos", sutia: "sutiã",
};
function deaccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
export function accentVariants(word: string): string[] {
  const plain = deaccent(word);
  const accented = ACCENTED[plain];
  const out = new Set([word.toLowerCase(), plain]);
  if (accented) out.add(accented);
  return Array.from(out);
}

/**
 * Palavras de USO, não de produto ("notebook para trabalho"). Não podem ser
 * exigidas no título na recuperação: "trabalho" enchia o pool de mochilas
 * ("Mochila Notebook Executiva Trabalho") e a busca ficava vazia. Continuam
 * na consulta para o score. "gamer" e "escritório" ficam de fora: mudam o
 * produto (cadeira gamer, cadeira de escritório).
 */
export const USE_ONLY_TERMS = new Set(["trabalho", "trabalhar", "estudo", "estudos", "estudar", "faculdade", "viagem", "viajar", "dia a dia"]);

/** Palavras que não identificam o produto dentro de uma frase ("placa DE vídeo"). */
const PHRASE_FILLER = new Set(["de", "do", "da", "dos", "das", "para", "pra", "com", "e", "o", "a", "em", "the", "for", "with"]);

/**
 * Palavras de uma frase de consulta para o AND da recuperação. A frase
 * literal falhava com grafias reais: "intel core i5" × "Intel® Core™ i5",
 * "tune 520bt" × "Tune T520BTB". Exigir cada palavra mantém a precisão
 * (todas precisam estar no título) sem depender da frase exata.
 */
export function phraseWords(term: string): string[] {
  return term
    .toLowerCase()
    .split(/[\s/]+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+]+$/gu, ""))
    .filter((w) => w.length > 0 && !PHRASE_FILLER.has(deaccent(w)));
}

// Sinônimos de token (1 palavra) → forma canônica (que aparece no catálogo).
export const TOKEN_SYNONYMS: Record<string, string> = {
  laptop: "notebook",
  ultrabook: "notebook",
  televisao: "tv",
  televisoes: "tv",
  celular: "smartphone",
  smartphones: "smartphone",
  fones: "fone",
  headphone: "fone",
  headphones: "fone",
  headset: "fone",
  refrigerador: "geladeira",
  jogging: "corrida",
  running: "corrida",
  runningshoe: "tenis",
  sapatilha: "tenis",
  ps5: "playstation",
};

// Token canônico → categoria (nomes iguais aos do catálogo).
export const CATEGORY_OF: Record<string, string> = {
  notebook: "Notebooks",
  smartphone: "Celulares",
  tv: "TVs",
  fone: "Áudio",
  geladeira: "Eletrodomésticos",
  tenis: "Calçados Esportivos",
  corrida: "Calçados Esportivos",
  cadeira: "Móveis",
  mesa: "Móveis",
};

export const BRANDS = new Set([
  "nike", "adidas", "asics", "mizuno", "olympikus", "puma", "fila",
  "apple", "iphone", "samsung", "galaxy", "xiaomi", "motorola", "moto", "lg", "sony",
  "dell", "lenovo", "acer", "asus", "hp", "logitech", "jbl", "philips", "electrolux",
  "brastemp", "consul", "dt3",
]);

/**
 * Aliases de marca: linhas de produto que as pessoas usam como se fossem a
 * marca (iPhone é um produto da Apple, Galaxy da Samsung). Canonicaliza para a
 * marca REAL, para que a intenção do usuário e os produtos do marketplace
 * (que trazem "Apple iPhone 16") batam no Decision Engine.
 */
export const BRAND_ALIASES: Record<string, string> = {
  iphone: "apple",
  galaxy: "samsung",
  redmi: "xiaomi",
  moto: "motorola",
};

export const COLORS = new Set([
  "preto", "branco", "azul", "vermelho", "verde", "cinza", "prata", "prateado", "dourado",
  "rosa", "amarelo", "roxo", "laranja", "marrom", "bege", "inox",
]);

export const GENDERS: Record<string, string> = {
  masculino: "masculino", masculina: "masculino", homem: "masculino", homens: "masculino",
  feminino: "feminino", feminina: "feminino", mulher: "feminino", mulheres: "feminino",
  unissex: "unissex", infantil: "infantil", crianca: "infantil",
};

export const SPORTS = new Set([
  "corrida", "caminhada", "futebol", "basquete", "academia", "trilha", "ciclismo", "natacao", "volei",
]);

export const USES: Record<string, string> = {
  trabalho: "trabalho", escritorio: "trabalho", profissional: "trabalho",
  jogos: "jogos", gamer: "jogos", jogar: "jogos", gaming: "jogos",
  estudo: "estudo", estudar: "estudo", faculdade: "estudo",
  viagem: "viagem", viajar: "viagem",
  casa: "casa", domestico: "casa",
};

export const FEATURES = new Set([
  "bluetooth", "wireless", "wifi", "4k", "8k", "oled", "qled", "led", "120hz", "144hz",
  "5g", "gamer", "ergonomica", "ergonomico", "frostfree", "inox", "curvo", "ssd", "nfc",
]);

export const CONDITIONS: Record<string, string> = {
  novo: "novo", nova: "novo", lacrado: "novo", usado: "usado", seminovo: "seminovo",
};

// Palavras invariáveis no plural (ou cujo display não deve ser "singularizado").
export const PLURAL_INVARIANT = new Set([
  "tenis", "lapis", "onibus", "oculos", "virus", "atlas", "pires", "gps",
  "adidas", "asics", "jbl", "dt3", "5g", "4k", "8k",
]);
