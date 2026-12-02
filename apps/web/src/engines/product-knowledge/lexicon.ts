/**
 * Product Knowledge Engine · Léxico (Sprint Vision)
 * Dados determinísticos sobre CATEGORIAS, MARCAS e LINHAS DE MODELO reais.
 * Nenhuma IA. Tudo em forma normalizada (minúsculo, sem acento).
 *
 * Este léxico é PROPOSITALMENTE separado do léxico da Query Engine
 * (@/engines/query/lexicon) — a Query Engine mapeia sinônimos de busca; este
 * aqui modela conhecimento de domínio (que marca fabrica o quê, que linha
 * pertence a qual fabricante) para detectar categoria/marca/modelo e
 * combinações impossíveis. Nunca inventa: se não está aqui, retorna null.
 */

/** Categorias amplas (Objetivo 7). "hardware" cobre componentes de PC. */
export type BroadCategory =
  | "hardware"
  | "notebook"
  | "celular"
  | "tv"
  | "audio"
  | "games"
  | "eletrodomestico"
  | "calcados"
  | "roupa"
  | "perfume"
  | "beleza"
  | "monitor"
  | "periferico"
  | "relogio"
  | "camera"
  | "drone"
  | "movel";

/** Token canônico -> categoria ampla. Chaves em forma normalizada. */
export const CATEGORY_TOKENS: Record<string, BroadCategory> = {
  // hardware / componentes
  ssd: "hardware", hd: "hardware", nvme: "hardware", processador: "hardware", cpu: "hardware",
  "placa de video": "hardware", gpu: "hardware", "memoria ram": "hardware", ram: "hardware",
  "placa mae": "hardware", fonte: "hardware", gabinete: "hardware", cooler: "hardware", watercooler: "hardware",
  // notebook / computador
  notebook: "notebook", laptop: "notebook", ultrabook: "notebook", macbook: "notebook",
  // "pc" sozinho é ambíguo (desktop OU notebook) — bug real de produção:
  // "pc" mapeado direto pra "notebook" fazia "PC Gamer" (desktop) ser
  // rejeitado por category_mismatch contra um desktop real de categoria
  // "hardware". "hardware" é o balde mais correto pra PC genérico (mais
  // perto de "computador" que "notebook especificamente").
  pc: "hardware",
  // celular
  celular: "celular", smartphone: "celular", iphone: "celular",
  // tv
  tv: "tv", televisao: "tv", televisor: "tv",
  // audio
  fone: "audio", headset: "audio", headphone: "audio", caixa: "audio", soundbar: "audio", airpods: "audio",
  // games
  console: "games", playstation: "games", xbox: "games", nintendo: "games", controle: "games",
  // eletrodoméstico
  geladeira: "eletrodomestico", fogao: "eletrodomestico", microondas: "eletrodomestico",
  airfryer: "eletrodomestico", "air fryer": "eletrodomestico", cafeteira: "eletrodomestico",
  aspirador: "eletrodomestico", liquidificador: "eletrodomestico", "maquina de lavar": "eletrodomestico",
  // Sprint Samsung Galaxy: sem estes, "ar condicionado"/"cooktop"/"lava e
  // seca"/"lava-loucas" ficavam sem categoria reconhecida (pc=null) e
  // passavam por "benefício da dúvida" mesmo numa busca de celular.
  "ar condicionado": "eletrodomestico", cooktop: "eletrodomestico",
  "lava e seca": "eletrodomestico", "lava-loucas": "eletrodomestico", "lava loucas": "eletrodomestico",
  // calçados / roupa
  tenis: "calcados", chuteira: "calcados", sapato: "calcados", sandalia: "calcados",
  camiseta: "roupa", camisa: "roupa", calca: "roupa", jaqueta: "roupa", moletom: "roupa",
  // perfume / beleza
  perfume: "perfume", colonia: "perfume", desodorante: "beleza", shampoo: "beleza", batom: "beleza",
  // periféricos / monitor
  mouse: "periferico", teclado: "periferico", webcam: "periferico", monitor: "monitor",
  // relógio / câmera / drone
  relogio: "relogio", smartwatch: "relogio", camera: "camera", gopro: "camera", drone: "drone",
  // móveis
  cadeira: "movel", mesa: "movel", poltrona: "movel", estante: "movel",
};

/** Marcas conhecidas (Objetivo 8), em forma normalizada. */
export const KNOWN_BRANDS = new Set<string>([
  // hardware
  "nvidia", "amd", "intel", "kingston", "corsair", "asus", "gigabyte", "msi", "asrock",
  "western digital", "wd", "seagate", "crucial", "adata", "sandisk", "xpg", "redragon", "hyperx",
  // computadores / celulares
  "dell", "lenovo", "acer", "hp", "samsung", "apple", "xiaomi", "motorola", "lg", "sony", "positivo",
  "asus", "microsoft", "google", "nokia", "realme",
  // periféricos / áudio
  "logitech", "razer", "jbl", "sennheiser", "bose", "steelseries", "multilaser",
  // esporte / moda
  "nike", "adidas", "puma", "mizuno", "asics", "olympikus", "fila", "new balance", "under armour",
  // perfumaria / beleza
  "dior", "chanel", "boticario", "natura", "avon", "loreal",
  // eletro
  "electrolux", "brastemp", "consul", "philips", "mondial", "britania", "midea", "panasonic",
  // relógio / câmera / drone
  "garmin", "casio", "canon", "nikon", "gopro", "dji",
  // games
  "nintendo", "dt3",
]);

/**
 * Linhas de MODELO (Objetivo 9) exclusivas de um fabricante. Se a linha
 * aparece, sabemos marca + categoria com alta confiança. Usado também para
 * detectar produto impossível (Objetivo 6).
 */
export interface ModelLine {
  maker: string; // marca normalizada
  category: BroadCategory;
}
export const MODEL_LINES: Record<string, ModelLine> = {
  rtx: { maker: "nvidia", category: "hardware" },
  gtx: { maker: "nvidia", category: "hardware" },
  geforce: { maker: "nvidia", category: "hardware" },
  radeon: { maker: "amd", category: "hardware" },
  ryzen: { maker: "amd", category: "hardware" },
  threadripper: { maker: "amd", category: "hardware" },
  iphone: { maker: "apple", category: "celular" },
  ipad: { maker: "apple", category: "notebook" },
  macbook: { maker: "apple", category: "notebook" },
  galaxy: { maker: "samsung", category: "celular" },
  // Etapa 3 (02/12/2026): "Galaxy Watch" virava categoria celular e os relógios
  // Galaxy Watch6/Watch8 do catálogo eram descartados (category_mismatch).
  // Linhas mais longas são testadas antes (detectCategory/detectModel).
  "galaxy watch": { maker: "samsung", category: "relogio" },
  "galaxy tab": { maker: "samsung", category: "notebook" },
  "galaxy buds": { maker: "samsung", category: "audio" },
  "apple watch": { maker: "apple", category: "relogio" },
  redmi: { maker: "xiaomi", category: "celular" },
  playstation: { maker: "sony", category: "games" },
  ps5: { maker: "sony", category: "games" },
  xbox: { maker: "microsoft", category: "games" },
};

/**
 * O que cada marca REALMENTE fabrica (para detectar impossível). Só marcas
 * onde a incompatibilidade é clara e demonstrável — na dúvida, não bloqueia.
 */
export const BRAND_MAKES: Record<string, Set<BroadCategory>> = {
  nvidia: new Set(["hardware"]),
  amd: new Set(["hardware"]),
  intel: new Set(["hardware"]),
  kingston: new Set(["hardware"]),
  corsair: new Set(["hardware", "periferico"]),
  samsung: new Set(["celular", "tv", "hardware", "eletrodomestico", "monitor", "relogio", "audio", "notebook"]),
  apple: new Set(["celular", "notebook", "audio", "relogio"]),
  lg: new Set(["tv", "celular", "eletrodomestico", "monitor"]),
  motorola: new Set(["celular"]),
  xiaomi: new Set(["celular", "relogio", "eletrodomestico"]),
  nike: new Set(["calcados", "roupa"]),
  adidas: new Set(["calcados", "roupa"]),
  dior: new Set(["perfume", "beleza"]),
  garmin: new Set(["relogio"]),
  dji: new Set(["drone", "camera"]),
  // Fabricantes de PC/notebook — não fazem celular/console (iPhone Dell = impossível).
  dell: new Set(["notebook", "monitor"]),
  lenovo: new Set(["notebook"]),
  acer: new Set(["notebook", "monitor"]),
  hp: new Set(["notebook", "monitor"]),
};

/**
 * Marcas famosas que NÃO são de tecnologia. Categoria tech + uma destas =
 * impossível ("SSD Coca-Cola"). Lista curta e honesta — não é exaustiva.
 */
export const NON_TECH_BRANDS = new Set<string>([
  "coca-cola", "cocacola", "pepsi", "nestle", "nescau", "heineken", "ambev",
  "mcdonalds", "burger king", "nutella", "omo", "colgate", "gillette",
]);

/** Categorias de tecnologia (para o teste de marca não-tech). */
export const TECH_CATEGORIES = new Set<BroadCategory>([
  "hardware", "notebook", "celular", "games", "monitor", "periferico", "tv", "audio", "camera", "drone",
]);

/**
 * Marcas "integradoras": legitimamente combinam componentes de terceiros
 * (ex.: notebook Dell com placa RTX da NVIDIA). Não disparam "impossível".
 * Samsung NÃO entra aqui de propósito: ela não é fabricante de PCs gamer com
 * GPU dedicada — "RTX Samsung" é impossível (Samsung não faz placa de vídeo).
 */
export const PC_INTEGRATORS = new Set<string>([
  "dell", "lenovo", "acer", "hp", "asus", "positivo", "gigabyte", "msi",
]);

/**
 * Marcas que REALMENTE fabricam componentes de PC (GPU/CPU/RAM/SSD/PSU). Usada
 * só para o detector de impossível: uma linha de GPU/CPU (RTX/Ryzen) só pode
 * vir acompanhada de uma dessas marcas — nunca de uma marca de celular/eletro.
 */
export const PC_COMPONENT_MAKERS = new Set<string>([
  "nvidia", "amd", "intel", "kingston", "corsair", "asus", "gigabyte", "msi",
  "asrock", "xpg", "adata", "crucial", "western digital", "wd", "seagate", "sandisk", "redragon",
]);
