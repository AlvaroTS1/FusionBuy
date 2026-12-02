import { deaccentLower } from "@/engines/query/normalize";
import { hasWord, findWord, matchingWords, unorderedPhraseMatch, matchingPhrases, modelCodeIn, titleLeadsWithQueryProduct } from "@/engines/query/text-match";
import { detectCategoryStrict, extractKnowledge, type BroadCategory } from "@/engines/product-knowledge";
import type { Product } from "@/engines/product-index/types";

export type IntentDiscardReason = "category_mismatch" | "accessory_not_main" | "intent_mismatch";

export interface IntentRule {
  id: string;
  trigger: string[];
  positive: string[];
  negative: string[];
  category?: BroadCategory;
}

export interface ProductIntentEvaluation {
  keep: boolean;
  score: number;
  reason: IntentDiscardReason | null;
  detail: string;
  /** Observabilidade (nunca usado para decidir keep/reject fora deste módulo): tipos que o TEXTO da busca pediu explicitamente. */
  requestedTypes: string[];
  /** Observabilidade: tipo que o candidato mostrou evidência positiva de ser, se algum. */
  candidateType: string | null;
}

const STOPWORDS = new Set([
  "a", "ao", "aos", "as", "ate", "com", "como", "da", "das", "de", "do", "dos", "e", "em", "for", "la", "las",
  "lo", "los", "na", "nas", "no", "nos", "o", "of", "os", "para", "por", "pra", "pro", "que", "sem", "the", "um",
  "uma", "unas", "unos", "y",
]);

/**
 * PRODUCT ROLE — modelo generalizado (Fase 1 da reconstrução final)
 * Cada papel SECUNDÁRIO (tudo que não é o produto principal em si) tem sua
 * PRÓPRIA lista de evidência textual. Isto substitui o antigo par
 * GLOBAL_ACCESSORY_TERMS/ARTIFACT_ROLE_TERMS (que já tinha começado essa
 * separação só pra embalagem/mídia/miniatura) por um modelo que cobre TODOS
 * os papéis de uma vez, com a MESMA lógica relacional já validada: um termo
 * só desqualifica o candidato quando a PRÓPRIA consulta não pediu aquele
 * papel (ver `roleCompatibility()` abaixo, que é o único lugar que decide
 * aceitar/rejeitar/penalizar — nenhuma lista sozinha decide nada).
 */
export type SecondaryRole = "accessory" | "replacement_part" | "packaging" | "media" | "toy" | "service";

// "bundle" saiu (Cobertura de Busca, 03/12/2026): no varejo é o PRODUTO com
// brinde ("Console Playstation 5 Slim Bundle") — o PS5 real era descartado
// como acessório. Bundle de acessórios continua pego por capa/skin/cover.
export const ACCESSORY_TERMS = [
  "accessories", "accessory", "accesorio", "accesorios", "adaptador", "adaptador usb", "adapter", "adhesive",
  "adesivo", "airtag holder", "almohadilla", "almofada", "analogue stick", "analog stick", "arm", "arm band",
  "armario", "aro", "aux cable", "bag", "baguette", "band", "bandeja", "battery", "bateria", "bezel", "bolsa",
  "bolso", "borracha", "bracelet", "brazo", "bumper", "cable", "cabo",
  "cabo de energia", "cabo displayport", "cabo hdmi", "cabo lightning", "cabo usb", "cadarco", "cadarcos",
  "caja", "cam protector", "camera protector", "cap", "capa", "capinha", "car charger", "carcaca", "carregador",
  "case", "charger", "charging dock", "charging pad", "charging station", "chassis", "cleaner", "cloth", "cobertor",
  "compatibel", "compatible", "compatible with", "compativel", "compativel com", "controle", "controller", "cover",
  "cradle", "cushion", "decal", "dock", "docking", "docking station", "drone bag", "drone case", "film",
  "filtro", "filter", "finger sleeve", "flex cable", "footrest", "for iphone", "for laptop", "for macbook",
  "for ps5", "for samsung", "for xbox", "forma", "frame", "gaiter", "gamepad", "gel protector", "glass", "grelha",
  "grill", "grip", "guard", "handle", "headband", "helice", "helmet mount",
  "holder", "housing", "hub", "housing cover", "ima", "iman", "imanes", "keycap", "keycaps", "kit", "kit limpeza",
  "laptop bag", "laptop case", "laptop cover", "laptop sleeve", "lace", "laces", "lens", "lens protector", "lente", "lentes", "lid", "liner",
  "liners", "liquid cleaner", "luva", "magsafe charger", "magnet", "magnetic case",
  "mouse pad", "mochila", "mount", "pad", "palm rest", "palmilha", "paper", "paper insert",
  "pelicula", "pen", "pencil case", "plate", "plug", "porta capsula", "power adapter",
  "power bank", "power cable", "protector", "protetor", "rear cover", "refill",
  "ring light", "router stand", "screen guard", "screen protector", "shell", "shield", "shoe cleaner",
  "shoelace", "sleeve", "skin", "soporte", "stand", "station", "sticker", "strap",
  "support", "suporte", "suspension arm", "tempered glass", "thumb grip", "thumbstick", "top cover", "touch pen",
  "touchscreen glass", "tripod", "tpu case", "tray", "vertical stand", "visor", "watch band",
  "wheel", "wrist rest", "yoke", "zip case",
];

/**
 * Peça de reposição/interna — DIFERENTE de acessório externo (Fase 1):
 * "Registro Máquina De Lavar" ou "Pé Para Microondas" não são acessórios
 * que se compram JUNTO do produto (como uma capa), são peças de reposição
 * do próprio aparelho — papel distinto o suficiente pra merecer sua própria
 * evidência (uma busca por "peça para X" pede isto especificamente).
 */
export const REPLACEMENT_PART_TERMS = [
  "part", "parts", "replacement", "replacement part", "spare part", "repuesto", "logic board", "placa controladora",
  "peca", "peca de reposicao", "reposicao",
  "registro", "valvula", "válvula", "valve", "conexao hidraulica", "conexão hidráulica", "engate rapido", "engate rápido", "mangueira",
  // Frases (não palavra solta): "pé"/"perna" sozinhos são palavras comuns
  // demais em português pra virar termo de papel sem contexto (colidiria
  // com produtos legítimos). "pé para X"/"perna para X" é o padrão real
  // como o catálogo nomeia peças de reposição — frase de 2+ palavras,
  // risco de colisão muito menor que a palavra solta.
  "pe para", "perna para",
  // Peça de reposição de TELA/CÂMERA/BATERIA de qualquer aparelho (Fase 6)
  // — frases de 2+ palavras (baixo risco de colisão, mesma disciplina de
  // PACKAGING_TERMS "caixa vazia"): "câmera"/"tela" soltas não podem virar
  // sinal de peça (uma busca por "câmera digital" quebraria), mas o padrão
  // real de título de peça de reposição sempre usa a frase composta. Bug
  // real de produção: "OEM For Apple iPhone 16 Pro Back Camera Rear
  // Camera" não tinha NENHUM sinal de replacement_part.
  "back camera", "front camera", "rear camera", "camera replacement", "camera assembly",
  "lcd display", "lcd screen", "touch screen", "screen digitizer", "digitizer assembly", "screen assembly", "screen replacement",
  "battery replacement", "speaker replacement", "charging port replacement",
];

/** Embalagem/caixa vazia — nunca o produto em si (Fase 18, mantido). */
export const PACKAGING_TERMS = ["box", "boxes", "caixa", "empty box", "caixa vazia", "embalagem vazia", "unopened box"];

/**
 * Mídia/conteúdo/impresso sobre o produto — livro, manual, pôster,
 * demo/CD (Fase 18 + generalização Fase 1: manual/guia agora entram aqui,
 * não mais na cesta genérica de acessório — um manual É conteúdo, não uma
 * peça física que se acopla ao produto).
 */
export const MEDIA_TERMS = [
  "book", "book cover", "ebook", "hardcover", "paperback", "livro", "guia", "guia de usuario", "manual", "user guide",
  "wall art", "poster", "canvas print", "framed print", "art print", "quadro decorativo",
  "miniature", "miniatura", "mini brands", "toy", "brinquedo", "collectible", "colecionavel",
  "demo cd", "demo disc", "demo disk", "cd-rom",
  // Discos de música/filme (diagnóstico 01/12/2026: "liquidificador" trazia
  // um CD no topo). Uma busca que PEDE "cd"/"dvd" continua aceitando — o
  // Role Gate só rejeita quando a consulta pediu o produto principal.
  "cd", "audio cd", "music cd", "dvd", "blu-ray disc", "vinyl", "vinil", "disco de vinil", "lp record",
];

/** Serviço/garantia — nunca o produto físico (Fase 18, mantido). */
// Montagem/instalação (diagnóstico 01/12/2026): "cadeira gamer" trazia
// "Serviço de montagem" no topo. Só frases compostas — "fácil montagem" num
// título de cadeira real NÃO pode virar serviço.
export const SERVICE_TERMS = [
  "garantia estendida", "garantia", "extended warranty", "warranty", "seguro", "protection plan", "plano de protecao",
  "servico de montagem", "servico de instalacao", "servicos de montagem", "servicos de instalacao",
  "montagem de moveis", "assembly service", "installation service",
];

const ROLE_TERMS: Record<SecondaryRole, string[]> = {
  accessory: ACCESSORY_TERMS,
  replacement_part: REPLACEMENT_PART_TERMS,
  packaging: PACKAGING_TERMS,
  media: MEDIA_TERMS,
  service: SERVICE_TERMS,
  toy: [], // miniatura/toy vive em MEDIA_TERMS por ora (evidência textual idêntica); role próprio mantido no contrato de tipos p/ evolução futura.
};

/** Compatibilidade retroativa (search-intent/*, testes) — união de todos os papéis secundários. */
export const GLOBAL_ACCESSORY_TERMS = [...ACCESSORY_TERMS, ...SERVICE_TERMS, ...REPLACEMENT_PART_TERMS];
export const ARTIFACT_ROLE_TERMS = [...PACKAGING_TERMS, ...MEDIA_TERMS];

function detectRole(text: string): { role: SecondaryRole; term: string } | null {
  for (const role of Object.keys(ROLE_TERMS) as SecondaryRole[]) {
    const term = findWord(text, ROLE_TERMS[role]);
    if (term) return { role, term };
  }
  return null;
}

/**
 * ROLE GATE GENERALIZADO (Fase 1) — o ÚNICO lugar que decide
 * aceitar/rejeitar/penalizar por papel. Substitui os `if`s dispersos de
 * accessory-only por uma matriz explícita:
 *
 *   query=primary_product, candidato=qualquer papel secundário  -> REJEITA
 *   query=X (papel secundário), candidato=X (mesmo papel)       -> ACEITA
 *   query=X, candidato=unknown (sem evidência)                  -> ACEITA (ausência != contradição)
 *   query=X, candidato=Y (papel secundário DIFERENTE)           -> REJEITA
 *   query=X, candidato=unknown MAS com evidência FORTE de tipo
 *     primário (candidateType) do alvo de compatibilidade        -> REJEITA
 *     (esse é o caso "capa para iphone" vs iPhone de verdade)
 *
 * Nunca "apenas penaliza": ausência de evidência nunca é penalizada (regra
 * de ouro ausência != contradição); presença de evidência POSITIVA de papel
 * incompatível é sempre rejeição direta — um resultado de papel errado no
 * topo é o tipo de erro que destrói confiança, não algo pra só descontar
 * pontos e deixar sobreviver mais abaixo.
 */
export interface RoleDecision {
  accept: boolean;
  requestedRole: SecondaryRole | "primary_product";
  candidateRole: SecondaryRole | "unknown";
  reason: string;
}

// Papéis que podem ser só DESCRIÇÃO do produto pedido quando o título começa
// por ele ("Relógio … Pulseira", "Relógio … Caixa Aço"). Mídia e serviço nunca:
// "Liquidificador - Audio CD" continua sendo um CD.
const DESCRIPTIVE_ROLES = new Set<SecondaryRole>(["accessory", "packaging"]);

export function roleCompatibility(queryText: string, product: Product, hasPrimaryTypeEvidence: boolean): RoleDecision {
  const requested = detectRole(normalizeText(queryText));
  const candidate = detectRole(normalizeText(product.title));
  const requestedRole = requested?.role ?? "primary_product";
  const candidateRole = candidate?.role ?? "unknown";

  if (requestedRole === "primary_product") {
    if (candidateRole !== "unknown" && !(DESCRIPTIVE_ROLES.has(candidateRole) && titleLeadsWithQueryProduct(queryText, product.title, [product.brand.name]))) {
      return { accept: false, requestedRole, candidateRole, reason: `candidato tem papel "${candidateRole}" (${candidate!.term}), busca pediu o produto principal` };
    }
    return { accept: true, requestedRole, candidateRole, reason: "sem evidência de papel secundário" };
  }

  if (candidateRole === requestedRole) {
    return { accept: true, requestedRole, candidateRole, reason: `papel compatível (${candidate!.term})` };
  }
  if (candidateRole !== "unknown") {
    return { accept: false, requestedRole, candidateRole, reason: `candidato tem papel "${candidateRole}" (${candidate!.term}), busca pediu "${requestedRole}"` };
  }
  if (hasPrimaryTypeEvidence) {
    return { accept: false, requestedRole, candidateRole, reason: `candidato é o produto principal, busca pediu "${requestedRole}"` };
  }
  return { accept: true, requestedRole, candidateRole, reason: "papel do candidato desconhecido; ausência de evidência não é contradição" };
}

/**
 * OBJECT MATCHING (Fase 5) — camada SEPARADA do Role Gate, granularidade
 * mais fina: dois candidatos podem ter o MESMO `role` (ex.: "accessory")
 * mas serem OBJETOS diferentes ("película" != "capa"). Sem isto, "película
 * iPhone" aceitava "Capa Silicone iPhone" — os dois batiam em
 * role=accessory, e nada distinguia o objeto específico pedido.
 *
 * Dados separados da lógica (mesmo padrão de QUERY_RULES/ROLE_TERMS): pra
 * adicionar um objeto novo, só se adiciona uma entrada aqui — o motor
 * (`objectCompatibility`) nunca muda. Cada entrada é um grupo de sinônimos
 * DENTRO do mesmo role — objetos de roles diferentes já são resolvidos
 * pelo Role Gate, não precisam de entrada aqui.
 */
const OBJECT_TAXONOMY: Array<{ id: string; terms: string[] }> = [
  { id: "screen_protector", terms: ["pelicula", "screen protector", "tempered glass", "vidro temperado", "gel protector", "cam protector", "camera protector", "lens protector"] },
  { id: "phone_case", terms: ["capa", "capinha", "case", "cover", "bumper", "tpu case", "magnetic case", "zip case"] },
  { id: "charger", terms: ["carregador", "charger", "car charger", "power adapter", "magsafe charger", "charging dock", "charging pad", "charging station", "power bank"] },
  { id: "cable", terms: ["cabo", "cable", "aux cable", "cabo usb", "cabo hdmi", "cabo lightning", "cabo displayport", "cabo de energia", "power cable", "flex cable"] },
  { id: "adapter", terms: ["adaptador", "adapter", "adaptador usb"] },
  { id: "stand", terms: ["suporte", "stand", "mount", "holder", "dock", "cradle", "tripod", "vertical stand", "router stand"] },
  { id: "battery", terms: ["bateria", "battery"] },
  { id: "remote_control", terms: ["controle remoto", "remote control"] },
  { id: "manual_media", terms: ["manual", "user guide", "guia de usuario", "livro", "book"] },
  // Objeto de alto valor real (Fase 6): "carregador notebook"/"bateria
  // notebook" aceitavam "Bolsa Para Notebook" porque bag/mochila tinha
  // role=accessory (mesmo papel de carregador/bateria) mas NENHUM objeto
  // correspondente na taxonomia — ficava "unknown" e passava. Não é lista
  // infinita: bolsa é um objeto de acessório genuinamente distinto e
  // recorrente (roupa/eletrônico/qualquer "leva junto"), não um caso
  // pontual de um produto só.
  { id: "bag", terms: ["bag", "bolsa", "bolso", "mochila", "backpack", "sleeve", "pouch", "laptop bag", "laptop sleeve"] },
];

function detectObject(text: string): { id: string; term: string } | null {
  for (const entry of OBJECT_TAXONOMY) {
    const term = findWord(text, entry.terms);
    if (term) return { id: entry.id, term };
  }
  return null;
}

export interface ObjectDecision {
  accept: boolean;
  queryObject: string | null;
  candidateObject: string | null;
  reason: string;
}

/**
 * `objectCompatibility()` — chamada SÓ quando o Role Gate já aceitou o
 * candidato (mesma camada conceitual, um degrau mais fino). Mesma
 * filosofia de "ausência != contradição": só rejeita quando os dois lados
 * têm objeto POSITIVAMENTE identificado e são DIFERENTES. Se a consulta
 * não especifica objeto (`queryObject=null`, ex.: "controle para TV" onde
 * "controle" já é o próprio role, sem subtipo) ou o candidato não mostra
 * evidência de objeto específico, não há base pra rejeitar.
 *
 * Acento: `normalizeText` (usada pra derivar os dois lados) já deaccenta —
 * "película"/"pelicula" produzem o MESMO queryObject aqui, garantindo que
 * esta camada de decisão nunca diverge por acento, independente do que a
 * fase de retrieval (que pode envolver LLM) tenha feito com as keywords.
 */
export function objectCompatibility(queryText: string, product: Product): ObjectDecision {
  const queryObj = detectObject(normalizeText(queryText));
  const candidateObj = detectObject(normalizeText(product.title));

  if (!queryObj) {
    return { accept: true, queryObject: null, candidateObject: candidateObj?.id ?? null, reason: "consulta não especifica objeto — sem base para rejeitar" };
  }
  if (!candidateObj) {
    return { accept: true, queryObject: queryObj.id, candidateObject: null, reason: "candidato sem evidência de objeto — ausência não é contradição" };
  }
  if (candidateObj.id === queryObj.id) {
    return { accept: true, queryObject: queryObj.id, candidateObject: candidateObj.id, reason: `objeto compatível (${candidateObj.term})` };
  }
  return {
    accept: false, queryObject: queryObj.id, candidateObject: candidateObj.id,
    reason: `candidato é "${candidateObj.id}" (${candidateObj.term}), busca pediu "${queryObj.id}" (${queryObj.term})`,
  };
}

const NOTEBOOK_STATIONERY_TERMS = [
  "agenda", "block notes", "bloc de notas", "bloc notes", "booklet", "bullet journal", "caderno", "caderno espiral",
  "caderno universitario", "cahier", "carnet", "composition book", "cuaderno", "daily planner", "diario", "fichario",
  "journal", "journal set", "libreta", "memo", "memo pad", "notepad", "notebook paper", "notebook set",
  "notes", "office supply", "organizer", "paper notebook", "planner", "plannner", "ruled", "school notebook",
  "sketchbook", "spiral", "spiral notebook", "stationery", "study journal", "writing pad",
];

const CONSOLE_SOFTWARE_TERMS = [
  "digital code", "dlc", "download code", "expansion pack", "game", "game key", "game of the year", "jogo",
  "season pass", "software", "video game", "video games",
];

const CONSOLE_HARDWARE_TERMS = [
  "console", "console slim", "console system", "gaming console", "video game console", "videogame console",
];

export const QUERY_RULES: IntentRule[] = [
  {
    id: "notebook",
    category: "notebook",
    trigger: ["notebook", "laptop", "ultrabook", "macbook", "latitude", "inspiron", "thinkpad", "ideapad", "elitebook", "probook", "vivobook", "zenbook", "legion", "nitro", "predator", "victus", "omen", "gram"],
    positive: ["notebook", "laptop", "ultrabook", "macbook", "pc laptop", "pc laptops", "netbook", "chromebook", "latitude", "inspiron", "thinkpad", "ideapad", "elitebook", "probook", "vivobook", "zenbook", "legion", "nitro", "predator", "victus", "omen", "gram"],
    negative: [...NOTEBOOK_STATIONERY_TERMS, "book cover", "laptop bag", "laptop case", "laptop sleeve", "messenger bag", "mochila notebook", "neoprene sleeve"],
  },
  {
    id: "ssd",
    category: "hardware",
    trigger: ["ssd", "nvme", "m2", "m.2", "solid state", "990 pro", "970 evo", "980 pro", "sn850", "nv2"],
    positive: ["ssd", "nvme", "m.2", "m2", "solid state", "pcie 4.0", "sata ssd", "internal ssd", "2280"],
    negative: ["adapter", "adaptador", "cable", "cabo", "case", "dissipador", "enclosure", "heatsink", "usb enclosure"],
  },
  {
    id: "gpu",
    category: "hardware",
    trigger: ["rtx", "gtx", "geforce", "radeon", "placa de video", "graphics card", "gpu"],
    positive: ["rtx", "gtx", "geforce", "radeon", "graphics card", "gpu", "placa de video", "video card"],
    negative: ["backplate", "cabo", "cable", "cooler", "fan", "mount", "support bracket", "water block"],
  },
  {
    id: "cpu",
    category: "hardware",
    trigger: ["ryzen", "threadripper", "processador", "processor", "cpu", "core i", "intel core"],
    positive: ["ryzen", "threadripper", "processor", "processador", "cpu", "intel core", "amd cpu"],
    negative: ["cooler", "fan", "heatsink", "motherboard", "placa mae", "socket kit", "thermal paste"],
  },
  {
    id: "celular",
    category: "celular",
    trigger: ["iphone", "celular", "smartphone", "galaxy", "samsung", "motorola", "xiaomi", "redmi", "pixel"],
    positive: ["iphone", "phone", "smartphone", "celular", "mobile phone", "galaxy", "motorola", "redmi", "xiaomi", "pixel"],
    negative: ["back glass", "battery", "cable", "cabo", "camera lens", "capa", "capinha", "case", "charger", "dock", "film", "pelicula", "screen protector", "suporte"],
  },
  {
    id: "console",
    category: "games",
    trigger: ["playstation", "ps5", "xbox", "switch", "nintendo", "console"],
    positive: ["console", "playstation", "ps5", "xbox", "series x", "series s", "nintendo switch", "gaming console"],
    negative: ["charger", "charging station", "controller", "controle", "cover", "dock replacement", "joycon", "skin", "stand", "suporte"],
  },
  {
    id: "monitor",
    category: "monitor",
    trigger: ["monitor", "display", "ultragear", "odyssey"],
    positive: ["monitor", "display", "gaming monitor", "ultrawide", "ultragear", "odyssey"],
    negative: ["arm", "braco articulado", "cabo", "displayport", "hdmi cable", "mount", "stand", "suporte"],
  },
  {
    id: "tenis",
    category: "calcados",
    trigger: ["tenis", "sneaker", "air max", "ultraboost", "stan smith", "running shoe"],
    positive: ["tenis", "shoe", "shoes", "sneaker", "running shoe", "air max", "ultraboost", "stan smith"],
    negative: [
      "cadarco", "cadarcos", "cleaner", "insole", "lace", "laces", "meia", "palmilha", "shoe cleaner", "sock", "socks",
      // Outro TIPO de calçado (diagnóstico 01/12/2026: "tênis de corrida" trazia sandália feminina no topo).
      "sandalia", "sandalias", "sandal", "sandals", "chinelo", "chinelos", "rasteira", "rasteirinha", "tamanco",
      "flip flop", "flip flops", "slide", "papete", "bota", "botas", "coturno", "scarpin", "sapatilha",
    ],
  },
  {
    id: "shorts",
    category: "roupa",
    trigger: ["shorts", "bermuda"],
    positive: ["shorts", "bermuda", "dri-fit", "dri fit"],
    negative: [],
  },
  {
    id: "geladeira",
    category: "eletrodomestico",
    trigger: ["geladeira", "refrigerador", "refrigerator", "fridge"],
    positive: ["geladeira", "refrigerador", "refrigerator", "fridge", "frost free"],
    negative: ["adesivo", "filter", "filtro", "ima", "magnet", "prateleira", "shelf"],
  },
  {
    id: "airfryer",
    category: "eletrodomestico",
    trigger: ["air fryer", "airfryer", "fritadeira sem oleo", "fritadeira eletrica sem oleo"],
    positive: ["air fryer", "airfryer", "fritadeira sem oleo", "fritadeira eletrica sem oleo", "fritadeira eletrica"],
    negative: ["basket liner", "forma", "grelha", "liner", "liners", "paper", "rack", "silicone mold"],
  },
  {
    id: "drone",
    category: "drone",
    trigger: ["drone", "mavic", "mini 4", "mini 3", "air 3", "fpv"],
    positive: ["drone", "quadcopter", "mavic", "mini 4", "mini 3", "air 3", "fpv"],
    negative: ["bag", "battery", "bolsa", "case", "helice", "propeller"],
  },
  {
    id: "tv",
    category: "tv",
    trigger: ["tv", "televisor", "televisao", "oled", "qled"],
    positive: ["tv", "televisor", "televisao", "oled", "qled", "smart tv"],
    negative: ["cabo", "cable", "controle remoto", "mount", "remote control", "remote cover", "stand", "suporte", "wall mount"],
  },
  // ---- Entradas abaixo: mesma estrutura de dados das anteriores, não uma
  // exceção de código. O mecanismo que consome isto (requestedRules /
  // findContradiction) é genérico — funciona para QUALQUER entrada aqui ou
  // ausente daqui (ver findContradiction: tipo desconhecido nunca é penalizado
  // por ausência, só por evidência POSITIVA de ser outra coisa conhecida).
  {
    id: "ram",
    category: "hardware",
    trigger: ["ram", "memoria ram", "ram memory", "ddr3", "ddr4", "ddr5", "dimm", "so-dimm", "sodimm"],
    positive: ["ram", "memoria ram", "ram memory", "memory module", "ddr3", "ddr4", "ddr5", "dimm", "so-dimm", "sodimm", "pc3", "pc4", "pc5"],
    negative: ["adapter", "adaptador", "cable", "cabo", "cooler", "heatsink", "riser"],
  },
  {
    id: "motherboard",
    category: "hardware",
    trigger: ["placa mae", "placa-mae", "motherboard", "mainboard"],
    positive: ["placa mae", "placa-mae", "motherboard", "mainboard", "socket", "chipset", "atx", "matx", "itx"],
    negative: ["backplate", "bracket", "standoff", "support"],
  },
  {
    id: "psu",
    category: "hardware",
    trigger: ["fonte", "psu", "power supply", "fonte de alimentacao"],
    // "fonte" saiu do positive (fica só no trigger): bug real de produção —
    // "Condicionador...Fonte da Nutrição" (produto de beleza, "Fonte" é
    // parte do NOME PRÓPRIO da linha) satisfazia a evidência positiva de
    // PSU só por conter a palavra solta "fonte". Termos de spec real
    // (80 plus/bronze/watts/etc.) já são evidência forte o bastante sozinhos.
    positive: ["psu", "power supply", "80 plus", "bronze", "gold", "platinum", "modular", "watts", "w)", "atx"],
    negative: ["cabo", "cable", "extensor", "sleeved cable kit"],
  },
  {
    id: "gabinete",
    category: "hardware",
    trigger: ["gabinete", "case gamer", "pc case", "computer case"],
    positive: ["gabinete", "case gamer", "pc case", "computer case", "mid tower", "full tower", "atx case"],
    negative: ["fan only", "painel lateral avulso", "side panel only"],
  },
  {
    id: "teclado",
    category: "periferico",
    trigger: ["teclado", "keyboard"],
    positive: ["teclado", "keyboard", "mecanico", "mechanical", "switch", "hot-swap", "hotswap"],
    negative: ["capa", "case", "cover", "keycap", "keycaps", "silicone cover", "skin"],
  },
  {
    id: "mouse",
    category: "periferico",
    trigger: ["mouse gamer", "mouse"],
    positive: ["mouse", "dpi", "sensor optico", "gaming mouse"],
    negative: ["mouse pad", "mousepad", "bungee", "grip tape", "skate feet", "skates"],
  },
  {
    id: "soundbar",
    category: "audio",
    trigger: ["soundbar", "sound bar"],
    positive: ["soundbar", "sound bar", "canais", "subwoofer incluso"],
    negative: ["mount", "suporte", "wall bracket"],
  },
  {
    id: "smartwatch",
    category: "relogio",
    trigger: ["smartwatch", "smart watch", "galaxy watch", "apple watch", "relogio inteligente"],
    positive: ["smartwatch", "smart watch", "galaxy watch", "apple watch", "relogio inteligente"],
    negative: ["band", "correia", "pulseira", "strap", "watch band"],
  },
  {
    id: "camisa-futebol",
    category: "roupa",
    trigger: ["camisa de futebol", "camisa de time", "jersey"],
    positive: ["camisa", "jersey", "home kit", "away kit", "uniforme"],
    negative: ["chaveiro", "keychain", "miniatura", "pin"],
  },
  {
    id: "jaqueta",
    category: "roupa",
    trigger: ["jaqueta", "jacket", "corta-vento", "windbreaker"],
    positive: ["jaqueta", "jacket", "corta-vento", "windbreaker", "coat"],
    negative: ["patch", "zipper only", "zíper avulso"],
  },
  {
    id: "aspirador-robo",
    category: "eletrodomestico",
    trigger: ["aspirador robo", "aspirador de po robo", "robot vacuum"],
    positive: ["aspirador robo", "robot vacuum", "robo aspirador", "mapeamento", "mopping"],
    negative: ["filtro reposicao", "escova reposicao", "replacement brush", "replacement filter"],
  },
  {
    id: "perfume",
    category: "perfume",
    trigger: ["perfume", "colonia", "eau de parfum", "eau de toilette"],
    positive: ["perfume", "colonia", "eau de parfum", "eau de toilette", "fragrancia", "ml"],
    negative: ["tester tampa", "amostra", "sample vial"],
  },
  {
    id: "hidratante",
    category: "beleza",
    trigger: ["hidratante", "moisturizer", "creme hidratante"],
    positive: ["hidratante", "moisturizer", "creme hidratante", "locao"],
    negative: [],
  },
  {
    id: "shampoo",
    category: "beleza",
    trigger: ["shampoo"],
    positive: ["shampoo"],
    negative: ["dispenser vazio", "empty bottle", "frasco vazio"],
  },
  {
    id: "maquina-lavar",
    category: "eletrodomestico",
    trigger: ["maquina de lavar", "lavadora", "washing machine"],
    positive: ["maquina de lavar", "lavadora", "washing machine", "kg de roupa"],
    negative: ["mangueira avulsa", "hose only", "sabao", "detergente"],
  },
];

const UNIQUE_BLACKLIST_COUNT = new Set(
  [...GLOBAL_ACCESSORY_TERMS, ...NOTEBOOK_STATIONERY_TERMS, ...QUERY_RULES.flatMap((rule) => rule.negative)].map((term) => term.trim()).filter(Boolean),
).size;

function normalizeText(...parts: Array<string | null | undefined>): string {
  return deaccentLower(parts.filter(Boolean).join(" ")).replace(/\s+/g, " ").trim();
}

function tokenize(text: string): string[] {
  const base = text.split(/[^a-z0-9]+/).map((token) => token.trim()).filter(Boolean);
  // Mesma divisão letra+dígito glued->split de canonicalTokens (Reconstrução
  // do núcleo de busca): "rtx4060" também precisa produzir "rtx"+"4060" AQUI
  // — bug real encontrado nos testes de metamorfismo desta fase: "RTX4060"
  // (sem espaço) era rejeitado como não-específico o bastante porque este
  // tokenizador LOCAL não sabia que "rtx4060" e "rtx"+"4060" são a mesma
  // informação. Sem isso, o candidato real ("RTX 4060", com espaço no
  // catálogo) nunca contém a substring exata "rtx4060".
  const out: string[] = [];
  for (const token of base) {
    const glued = token.match(/^([a-z]{2,})(\d{2,})$/);
    if (glued) {
      // Substitui (não soma) o token colado pelas duas partes: exigir
      // "rtx4060" E "rtx" E "4060" simultaneamente rejeitaria qualquer
      // título real que escreva com espaço (nunca terá a substring colada)
      // — as duas partes soltas já bastam como evidência, e hasWord
      // reconhece as duas dentro de um título que também vier colado.
      if (!out.includes(glued[1])) out.push(glued[1]);
      if (!out.includes(glued[2])) out.push(glued[2]);
    } else if (!out.includes(token)) {
      out.push(token);
    }
  }
  return out;
}

// hasTerm/firstMatch/matchingTerms deste arquivo foram promovidos ao
// primitivo central @/engines/query/text-match (Auditoria Estrutural de
// Matching) — mesma lógica de fronteira, agora compartilhada por todo o
// projeto (search-quality/index.ts, e qualquer consumidor futuro) em vez de
// reimplementada localmente.
const hasTerm = hasWord;
const firstMatch = findWord;
const matchingTerms = matchingWords;

function buildSpecificTokens(queryText: string, brand: string | null, category: BroadCategory | null): string[] {
  return Array.from(
    new Set(
      tokenize(queryText).filter((token) => {
        if (STOPWORDS.has(token)) return false;
        if (brand && token === brand) return false;
        if (category && token === category) return false;
        if (token.length <= 2) return /\d/.test(token);
        // >=3 (não >=4): siglas curtas e reais do comércio — RAM, SSD, CPU,
        // GPU, IPS, RGB — são exatamente 3 letras. Excluí-las do matching
        // específico era o que fazia "RAM"/"SSD" nunca virarem um token
        // exigido — parâmetro geral, vale para qualquer categoria, não é
        // uma lista de siglas conhecidas.
        return /\d/.test(token) || token.length >= 3;
      }),
    ),
  );
}

function isSpecificQuery(queryText: string, tokens: string[]): boolean {
  return /\d/.test(queryText) || tokens.length >= 3;
}

function resolveDesiredCategory(text: string, category: BroadCategory | null): BroadCategory | null {
  return category ?? extractKnowledge(text).category ?? detectCategoryStrict(text);
}

/**
 * Tipos que o TEXTO da busca pediu explicitamente — nunca por equivalência de
 * categoria ampla. Essa era a causa raiz do bug de empilhamento: antes, uma
 * busca de "RAM" ativava as regras de SSD/GPU/CPU só por todas
 * compartilharem `category: "hardware"`, e cada uma penalizava o produto por
 * não ser ela. Agora só entra em jogo o(s) tipo(s) que o usuário
 * literalmente mencionou (`rule.trigger` batendo no TEXTO da query) — o
 * mecanismo é o mesmo para as 27 entradas cadastradas E para qualquer tipo
 * que ainda não tenha entrada (nesse caso, não é filtrado por tipo — ver
 * evaluateProductIntent, cai no matching genérico de atributos).
 */
// unorderedPhraseMatch, não hasTerm: frases de tipo ("robot vacuum") não
// podem exigir ordem exata — bug real de produção: "Vacuum Cleaning Robot"
// (mesmas palavras, ordem diferente) era rejeitado porque a regra só
// reconhecia "robot vacuum" literal. Vale pra trigger/positive/negative de
// QUALQUER regra, não é tratamento especial de aspirador.
function requestedRules(queryText: string): IntentRule[] {
  return QUERY_RULES.filter((rule) => rule.trigger.some((term) => unorderedPhraseMatch(queryText, term)));
}

/**
 * Evidência de CONTRADIÇÃO: o candidato bate nos termos POSITIVOS de outro
 * tipo conhecido e diferente do(s) pedido(s) — nunca a ausência de sinal do
 * tipo pedido. Isto é o substituto direto do antigo "para cada regra da
 * categoria, se não achar sinal, -18": ali a AUSÊNCIA de evidência de SSD já
 * penalizava um produto de RAM; aqui só a PRESENÇA de evidência real de ser
 * outra coisa (ex.: título tem "SSD"/"NVMe") conta contra o candidato.
 */
function findContradiction(product: Product, requestedIds: Set<string>): IntentRule | null {
  for (const rule of QUERY_RULES) {
    if (requestedIds.has(rule.id)) continue;
    if (matchingPhrasesInScope(product, rule.positive).length === 0) continue;
    return rule;
  }
  return null;
}

function productText(product: Product): string {
  return normalizeText(product.title, product.category.name, product.description, String(product.attributes["tipo"] ?? ""));
}

/**
 * Termos CURTOS (sigla de até 4 letras, sem espaço: "cpu"/"tv"/"ram"/"ssd")
 * só contam quando aparecem em título+categoria — nunca na descrição livre.
 * Bug real de produção: uma medidora a laser DEWALT venceu a busca por "CPU"
 * porque a palavra "CPU" apareceu solta em algum lugar da descrição (texto
 * de anúncio de terceiro, ruidoso, fora do controle do catálogo) — mesma
 * causa raiz documentada em identityText() acima, mas específica de siglas
 * curtas: uma palavra de 6+ letras ("threadripper") citada na descrição
 * ainda é sinal forte; uma sigla de 2-4 letras é fácil demais de aparecer
 * por acaso num texto de terceiros.
 */
function isShortAcronym(term: string): boolean {
  return !term.includes(" ") && term.length <= 4;
}

function matchingPhrasesInScope(product: Product, terms: readonly string[]): string[] {
  const identity = identityText(product);
  const full = productText(product);
  return terms.filter((term) => unorderedPhraseMatch(isShortAcronym(term) ? identity : full, term));
}

/**
 * Só campos de IDENTIDADE do produto (título + categoria) — NUNCA a
 * descrição livre. Bug real (Sprint Samsung Galaxy): a descrição/ficha
 * técnica de um produto PRINCIPAL quase sempre cita itens inclusos ou specs
 * ("bateria de longa duração", "cabo USB-C incluso", "compatível com capas
 * originais") — termos que também estão em GLOBAL_ACCESSORY_TERMS. Rodar o
 * blacklist de acessório contra a descrição inteira descartava o celular
 * Samsung Galaxy S26 como se ELE fosse o acessório, só por mencionar
 * "bateria"/"cabo" na própria ficha técnica. O que define se um item É um
 * acessório é o título (e a categoria), nunca a prosa de marketing.
 */
function identityText(product: Product): string {
  return normalizeText(product.title, product.category.name);
}

function candidateCategoryOf(product: Product): BroadCategory | null {
  const combined = productText(product);
  if (/\b(camera drones?|drone|quadcopter|mavic|avata|mini 4k)\b/.test(combined)) {
    return "drone";
  }
  return detectCategoryStrict(`${product.category.name} ${product.title}`);
}

function titleBrandMatches(product: Product, brand: string | null): boolean {
  if (!brand) return false;
  const normalizedBrand = normalizeText(brand);
  return normalizeText(product.brand.name) === normalizedBrand || hasTerm(productText(product), normalizedBrand);
}

export function getIntentBlacklistCount(): number {
  return UNIQUE_BLACKLIST_COUNT;
}

export function evaluateProductIntent(query: { text?: string; category: BroadCategory | null; brand: string | null }, product: Product): ProductIntentEvaluation {
  const normalizedQuery = normalizeText(query.text ?? "");
  if (!normalizedQuery) {
    return { keep: true, score: 100, reason: null, detail: "consulta vazia; filtro de intenção não aplicado", requestedTypes: [], candidateType: null };
  }

  const desiredCategory = resolveDesiredCategory(normalizedQuery, query.category);
  const requested = requestedRules(normalizedQuery);
  const candidateText = productText(product);
  const candidateCategory = candidateCategoryOf(product);
  // ROLE GATE GENERALIZADO (Fase 1): uma única decisão aceitar/rejeitar por
  // papel, cobrindo accessory/replacement_part/packaging/media/service —
  // ver roleCompatibility() para a matriz completa. `wantsAccessory` (nome
  // mantido por compatibilidade com o resto desta função) agora significa
  // "a consulta pediu QUALQUER papel secundário", não só acessório.
  const roleQuery = detectRole(normalizedQuery);
  const wantsAccessory = roleQuery !== null;
  const notebookStationeryHit = desiredCategory === "notebook" ? firstMatch(candidateText, NOTEBOOK_STATIONERY_TERMS) : null;
  const consoleSoftwareHit = desiredCategory === "games" ? firstMatch(candidateText, CONSOLE_SOFTWARE_TERMS) : null;
  const consoleHardwareHit = desiredCategory === "games" ? firstMatch(candidateText, CONSOLE_HARDWARE_TERMS) : null;
  const specificTokens = buildSpecificTokens(normalizedQuery, query.brand ? normalizeText(query.brand) : null, desiredCategory);
  const specific = isSpecificQuery(normalizedQuery, specificTokens);
  const specificMatches = specificTokens.filter((token) => hasTerm(candidateText, token) || modelCodeIn(candidateText, token));
  const digitTokens = specificTokens.filter((token) => /\d/.test(token));
  const digitMiss = digitTokens.some((token) => !hasTerm(candidateText, token) && !modelCodeIn(candidateText, token));

  let score = 50;
  const reasons: string[] = [];

  // "hardware" é um rótulo de ATRIBUTO (specs), não de PRODUTO — um notebook,
  // celular, TV ou monitor É FEITO de CPU/GPU/RAM, então uma query que cita
  // specs junto do tipo de aparelho ("Notebook Ryzen 7 RTX 4060 16GB RAM")
  // não pode ser tratada como categoria incompatível com o próprio aparelho
  // que ela descreve. Regra geral (a mesma lógica de "ausência de rótulo
  // idêntico não é evidência de incompatibilidade real" do resto deste
  // arquivo), não é hardcode de uma busca de notebook específica.
  const HARDWARE_HOST_CATEGORIES = new Set<BroadCategory>(["notebook", "celular", "tv", "monitor", "periferico", "games"]);
  const hardwareHostMismatch =
    (desiredCategory === "hardware" && candidateCategory != null && HARDWARE_HOST_CATEGORIES.has(candidateCategory)) ||
    (candidateCategory === "hardware" && desiredCategory != null && HARDWARE_HOST_CATEGORIES.has(desiredCategory));

  if (desiredCategory && candidateCategory === desiredCategory) {
    score += 25;
    reasons.push(`categoria compatível (${desiredCategory})`);
  } else if (hardwareHostMismatch) {
    // Neutro: nem bonus nem rejeição — quem decide daqui pra frente é o
    // matching de tipo/atributo (requestedRules), que é específico o
    // bastante pra separar "notebook" de "SSD avulso" de verdade.
  } else if (desiredCategory && candidateCategory && candidateCategory !== desiredCategory) {
    return {
      keep: false,
      score: 0,
      reason: "category_mismatch",
      detail: `"${product.title}" é ${candidateCategory}, mas a busca pede ${desiredCategory}`,
      requestedTypes: requested.map((r) => r.id), candidateType: null,
    };
  }

  if (query.brand) {
    if (titleBrandMatches(product, query.brand)) {
      score += 15;
      reasons.push(`marca compatível (${query.brand})`);
    } else {
      score -= 25;
      reasons.push(`marca incompatível (${query.brand})`);
    }
  }

  if (!wantsAccessory && notebookStationeryHit) {
    return {
      keep: false,
      score: Math.max(0, score - 70),
      reason: "intent_mismatch",
      detail: `"${product.title}" parece item de papelaria (${notebookStationeryHit}), não um notebook`,
      requestedTypes: requested.map((r) => r.id), candidateType: null,
    };
  }

  if (!wantsAccessory && consoleSoftwareHit && !consoleHardwareHit) {
    return {
      keep: false,
      score: Math.max(0, score - 70),
      reason: "intent_mismatch",
      detail: `"${product.title}" parece jogo/software (${consoleSoftwareHit}), não um console`,
      requestedTypes: requested.map((r) => r.id), candidateType: null,
    };
  }

  // ROLE GATE (Fase 1, parte 1): query pede o produto principal, candidato
  // já mostra evidência POSITIVA de papel secundário (accessory/
  // replacement_part/packaging/media/service) — rejeita direto, antes até
  // de checar tipo. Cobre os casos symétricos que antes só existiam para
  // acessório ("Pé Para Microondas" numa busca de "microondas", "Livro
  // Sobre Geladeiras" numa busca de "geladeira" — agora a MESMA regra vale
  // pra qualquer um dos 5 papéis, não só accessory).
  if (!wantsAccessory) {
    const roleGate = roleCompatibility(normalizedQuery, product, false);
    if (!roleGate.accept) {
      return {
        keep: false, score: Math.max(0, score - 80), reason: "accessory_not_main",
        detail: `"${product.title}" ${roleGate.reason}`,
        requestedTypes: requested.map((r) => r.id), candidateType: null,
      };
    }
  }

  // OBJECT MATCHING (Fase 5) — camada mais fina que role: dois candidatos
  // podem ter o MESMO papel ("accessory") mas serem objetos diferentes
  // ("película" != "capa"). Roda sempre, independente de wantsAccessory —
  // é um no-op quando a consulta não especifica objeto. Bug real de
  // produção corrigido: "película iphone" aceitando "Capa Silicone iPhone"
  // porque os dois só eram checados até o nível de role.
  const objectGate = objectCompatibility(normalizedQuery, product);
  if (!objectGate.accept) {
    return {
      keep: false, score: Math.max(0, score - 80), reason: "intent_mismatch",
      detail: `"${product.title}" ${objectGate.reason}`,
      requestedTypes: requested.map((r) => r.id), candidateType: null,
    };
  }

  // Mecanismo GENERALIZADO (substitui o antigo loop de empilhamento por
  // categoria): olha só para o(s) tipo(s) que o TEXTO da busca pediu
  // (`requested`) — nunca para "toda regra que compartilha a mesma
  // categoria ampla". Uma busca de RAM nunca mais ativa SSD/GPU/CPU; uma
  // busca de TV nunca mais é penalizada por não ser OLED/QLED especificamente.
  let candidateType: string | null = null;
  if (requested.length > 0) {
    const requestedIds = new Set(requested.map((r) => r.id));

    // Marcador negativo SÓ das regras pedidas (não de toda regra da categoria).
    for (const rule of requested) {
      const negativeHit = matchingPhrases(identityText(product), rule.negative)[0] ?? null;
      // Título que começa pelo produto pedido: o marcador só o descreve ("Tênis … Cadarço").
      if (negativeHit && !wantsAccessory && !titleLeadsWithQueryProduct(normalizedQuery, product.title, [product.brand.name])) {
        return {
          keep: false, score: Math.max(0, score - 70), reason: "intent_mismatch",
          detail: `"${product.title}" bate em marcador secundário (${negativeHit}) para a intenção ${rule.id}`,
          requestedTypes: requested.map((r) => r.id), candidateType: null,
        };
      }
    }

    const positiveByRequested = requested.flatMap((rule) => matchingPhrasesInScope(product, rule.positive));
    if (positiveByRequested.length > 0) {
      candidateType = requested.find((rule) => matchingPhrasesInScope(product, rule.positive).length > 0)!.id;
      // ROLE GATE (Fase 1, parte 2): candidateType já confirma evidência
      // FORTE de tipo primário (ex.: título bate nos termos positivos de
      // "celular") — se a consulta pediu qualquer papel secundário
      // (accessory/replacement_part/packaging/media/service) e o candidato
      // NÃO mostra evidência DAQUELE papel específico, ele é o produto
      // principal disfarçado, não um substituto. Bug real de produção
      // corrigido por esta regra: "capa para iphone" devolvendo iPhones de
      // verdade; generaliza pra "pé para microondas", "livro sobre
      // geladeira" etc. sem lista nova por caso.
      if (wantsAccessory) {
        const roleGate = roleCompatibility(normalizedQuery, product, true);
        if (!roleGate.accept) {
          return {
            keep: false, score: Math.max(0, score - 80), reason: "intent_mismatch",
            detail: `"${product.title}" ${roleGate.reason}`,
            requestedTypes: requested.map((r) => r.id), candidateType,
          };
        }
      }
      score += Math.min(20, positiveByRequested.length * 6);
      reasons.push(`tipo compatível (${candidateType})`);
    } else {
      // EVIDÊNCIA DE CONTRADIÇÃO (Fase 3/4): só rejeita por presença real de
      // sinal de OUTRO tipo específico conhecido — nunca pela mera ausência
      // do tipo pedido. "Memória RAM 32GB DDR4" nunca é penalizada por não
      // ser SSD/GPU/CPU (ausência não é evidência); mas "SSD NVMe 1TB" É
      // rejeitado numa busca de RAM porque o título bate nos termos
      // POSITIVOS da regra "ssd" — contradição real, não suposição.
      // Mesma exceção do role-mismatch acima: quando a busca pede um
      // ACESSÓRIO ("controle remoto Samsung"), um controle remoto real
      // nunca vai bater no tipo "tv"/"celular" (ele não É o aparelho,
      // é o acessório) — contradição de TIPO só faz sentido quando a busca
      // pediu o produto principal.
      const contradiction = wantsAccessory ? null : findContradiction(product, requestedIds);
      if (contradiction) {
        return {
          keep: false, score: Math.max(0, score - 70), reason: "intent_mismatch",
          detail: `"${product.title}" mostra sinais de ser ${contradiction.id}, não ${requested.map((r) => r.id).join("/")}`,
          requestedTypes: requested.map((r) => r.id), candidateType: contradiction.id,
        };
      }
      // Pediu um tipo explícito, o candidato não mostra sinal NEM do tipo
      // pedido NEM de nenhum outro tipo conhecido — mesma régua de antes
      // (bug real corrigido na sprint anterior: "Shorts Nike" sobrevivia a
      // "tênis Nike" com -18 só, agora é rejeição), só que sem empilhar.
      // Exceto quando a busca pede ACESSÓRIO (ver comentários acima): um
      // acessório real (controle remoto, capa, carregador) nunca vai bater
      // em nenhum tipo de aparelho conhecido, e isso é esperado — não é
      // ausência suspeita, é a natureza do que foi pedido.
      if (!wantsAccessory) {
        return {
          keep: false, score: Math.max(0, score - 70), reason: "intent_mismatch",
          detail: `"${product.title}" não mostra nenhum sinal de ser ${requested.map((r) => r.id).join("/")} — a busca pediu esse tipo explicitamente`,
          requestedTypes: requested.map((r) => r.id), candidateType: null,
        };
      }
    }
  }

  if (specific) {
    if (digitMiss) {
      return {
        keep: false,
        score: Math.max(0, score - 45),
        reason: "intent_mismatch",
        detail: `"${product.title}" não contém os tokens específicos exigidos pela busca (${digitTokens.join(", ")})`,
        requestedTypes: requested.map((r) => r.id), candidateType,
      };
    }
    if (specificMatches.length > 0) {
      score += Math.min(20, specificMatches.length * 5);
      reasons.push(`consulta específica compatível (${specificMatches.join(", ")})`);
    } else {
      score -= 20;
      reasons.push("sem match com termos específicos");
    }
  }

  score = Math.max(0, Math.min(100, score));
  const minScore = specific ? 70 : 45;

  if (score < minScore) {
    return {
      keep: false,
      score,
      reason: "intent_mismatch",
      detail: `"${product.title}" ficou com score ${score}, abaixo do mínimo ${minScore} para esta intenção`,
      requestedTypes: requested.map((r) => r.id), candidateType,
    };
  }

  return {
    keep: true,
    score,
    reason: null,
    detail: reasons.length > 0 ? reasons.join(" · ") : "compatível com a intenção",
    requestedTypes: requested.map((r) => r.id), candidateType,
  };
}
