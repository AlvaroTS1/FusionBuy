/**
 * Fusion Intent Clarification Engine™ · Tabela de categorias (Objetivo 1)
 * Estrutura de DADOS extensível para centenas de categorias — adicionar uma
 * nova categoria é só acrescentar uma entrada aqui, nunca exige tocar no
 * motor (ambiguity-detector.ts / intent-clarification-engine.ts).
 *
 * Cada regra é 100% determinística (zero IA, zero GPT) e nunca inventa
 * opções: as opções são sempre variações reais e genéricas da própria
 * categoria (ex.: SSD realmente existe em NVMe/SATA/Externo).
 */
import type { CategoryRule } from "./types";

export const CATEGORY_RULES: readonly CategoryRule[] = [
  {
    key: "ssd",
    triggers: ["ssd"],
    prompts: ["😄 SSD... beleza!\n\nMas me ajuda a te ajudar.\n\nQual deles?", "💾 SSD? Show!\n\nSó preciso de um empurrãozinho pra não te mostrar meio catálogo inteiro."],
    options: [
      { label: "SSD NVMe", enrich: "ssd nvme" },
      { label: "SSD SATA", enrich: "ssd sata" },
      { label: "SSD Externo", enrich: "ssd externo" },
      { label: "Quero apenas deixar meu PC mais rápido", enrich: "ssd upgrade pc mais rapido" },
    ],
    familyHints: ["hardware", "informatica", "informática", "notebook", "computador"],
  },
  {
    key: "notebook",
    triggers: ["notebook"],
    prompts: ["💻 Notebook para...", "💻 Notebook, boa escolha! Me conta rapidinho:"],
    options: [
      { label: "Trabalho", enrich: "notebook para trabalho" },
      { label: "Jogos", enrich: "notebook gamer" },
      { label: "Estudos", enrich: "notebook para estudos" },
      { label: "Programação", enrich: "notebook para programacao" },
      { label: "Engenharia", enrich: "notebook para engenharia" },
      { label: "Arquitetura", enrich: "notebook para arquitetura" },
      { label: "IA", enrich: "notebook para inteligencia artificial" },
      { label: "Edição de vídeo", enrich: "notebook para edicao de video" },
      { label: "Não sei ainda", enrich: "notebook uso geral" },
    ],
    familyHints: ["hardware", "informatica", "informática", "computador", "notebook"],
  },
  {
    key: "monitor",
    triggers: ["monitor"],
    prompts: ["🖥️ Monitor! Pra qual uso?", "🖥️ Monitor... me ajuda a filtrar:"],
    options: [
      { label: "Jogos", enrich: "monitor gamer" },
      { label: "Trabalho/escritório", enrich: "monitor para trabalho" },
      { label: "Design/edição", enrich: "monitor para design" },
      { label: "Não sei ainda", enrich: "monitor uso geral" },
    ],
  },
  {
    key: "tv",
    triggers: ["tv"],
    prompts: ["📺 TV nova! Qual o tamanho da sala (ou da sua ambição)?", "📺 TV... vamos afinar isso:"],
    options: [
      { label: "Até 43 polegadas", enrich: "tv 43 polegadas" },
      { label: "50 a 55 polegadas", enrich: "tv 50 55 polegadas" },
      { label: "65 polegadas ou mais", enrich: "tv 65 polegadas" },
      { label: "Não sei ainda", enrich: "tv uso geral" },
    ],
  },
  {
    key: "mouse",
    triggers: ["mouse"],
    prompts: ["🖱️ Mouse! Com ou sem fio, e pra quê?"],
    options: [
      { label: "Gamer", enrich: "mouse gamer" },
      { label: "Trabalho/escritório", enrich: "mouse para trabalho" },
      { label: "Sem fio", enrich: "mouse sem fio" },
      { label: "Não sei ainda", enrich: "mouse uso geral" },
    ],
  },
  {
    key: "teclado",
    triggers: ["teclado"],
    prompts: ["⌨️ Teclado! Mecânico, de membrana, ou nem sabe a diferença ainda? 😄"],
    options: [
      { label: "Mecânico", enrich: "teclado mecanico" },
      { label: "Membrana", enrich: "teclado membrana" },
      { label: "Gamer", enrich: "teclado gamer" },
      { label: "Não sei ainda", enrich: "teclado uso geral" },
    ],
  },
  {
    key: "memoria_ram",
    triggers: ["memoria ram", "ram", "memoria"],
    prompts: ["🧠 Memória RAM! Pra notebook ou PC de mesa?"],
    options: [
      { label: "Para notebook", enrich: "memoria ram notebook" },
      { label: "Para PC (desktop)", enrich: "memoria ram desktop" },
      { label: "Não sei ainda", enrich: "memoria ram" },
    ],
    familyHints: ["hardware", "informatica", "informática", "computador"],
  },
  {
    key: "processador",
    triggers: ["processador", "cpu"],
    prompts: ["⚙️ Processador! Pra qual marca de placa-mãe/plataforma?"],
    options: [
      { label: "Intel", enrich: "processador intel" },
      { label: "AMD", enrich: "processador amd" },
      { label: "Não sei ainda", enrich: "processador" },
    ],
    familyHints: ["hardware", "informatica", "informática", "computador"],
  },
  {
    key: "placa_de_video",
    triggers: ["placa de video", "placa video", "gpu"],
    prompts: ["🎮 Placa de vídeo! Pra jogos, trabalho ou os dois?"],
    options: [
      { label: "Jogos", enrich: "placa de video gamer" },
      { label: "Trabalho/produtividade", enrich: "placa de video para trabalho" },
      { label: "Não sei ainda", enrich: "placa de video" },
    ],
    familyHints: ["hardware", "informatica", "informática", "computador", "jogos"],
  },
  {
    key: "cadeira",
    triggers: ["cadeira"],
    prompts: ["🪑 Cadeira! Gamer, escritório ou outra coisa?"],
    options: [
      { label: "Gamer", enrich: "cadeira gamer" },
      { label: "Escritório/ergonômica", enrich: "cadeira escritorio ergonomica" },
      { label: "Não sei ainda", enrich: "cadeira" },
    ],
  },
  {
    key: "mesa",
    triggers: ["mesa"],
    prompts: ["🪵 Mesa! Pra escritório, gamer ou outro uso?"],
    options: [
      { label: "Escritório", enrich: "mesa escritorio" },
      { label: "Gamer", enrich: "mesa gamer" },
      { label: "Não sei ainda", enrich: "mesa" },
    ],
  },
  {
    key: "fone",
    triggers: ["fone"],
    prompts: ["🎧 Você procura...", "🎧 Fone! Me ajuda a não te mostrar 100 opções aleatórias:"],
    options: [
      { label: "Bluetooth", enrich: "fone bluetooth" },
      { label: "Com fio", enrich: "fone com fio" },
      { label: "Gamer", enrich: "fone gamer" },
      { label: "Música", enrich: "fone para musica" },
      { label: "Trabalho", enrich: "fone para trabalho" },
    ],
  },
  {
    key: "impressora",
    triggers: ["impressora"],
    prompts: ["🖨️ Impressora! Uso doméstico ou trabalho?"],
    options: [
      { label: "Doméstico", enrich: "impressora domestica" },
      { label: "Trabalho/escritório", enrich: "impressora para trabalho" },
      { label: "Não sei ainda", enrich: "impressora" },
    ],
  },
  {
    key: "hd",
    triggers: ["hd", "hd externo", "disco rigido"],
    prompts: ["💽 HD! Interno ou externo?"],
    options: [
      { label: "Interno", enrich: "hd interno" },
      { label: "Externo", enrich: "hd externo" },
      { label: "Não sei ainda", enrich: "hd" },
    ],
    familyHints: ["hardware", "informatica", "informática", "computador"],
  },
  {
    key: "fonte",
    triggers: ["fonte"],
    prompts: ["🔌 Fonte de PC! Já sabe a potência (watts) que precisa?"],
    options: [
      { label: "Até 500W", enrich: "fonte 500w" },
      { label: "600W a 750W", enrich: "fonte 600w 750w" },
      { label: "Não sei ainda", enrich: "fonte pc" },
    ],
    familyHints: ["hardware", "informatica", "informática", "computador"],
  },
  {
    key: "gabinete",
    triggers: ["gabinete"],
    prompts: ["📦 Gabinete! Gamer (com vidro/RGB) ou mais simples?"],
    options: [
      { label: "Gamer", enrich: "gabinete gamer" },
      { label: "Simples/compacto", enrich: "gabinete compacto" },
      { label: "Não sei ainda", enrich: "gabinete" },
    ],
    familyHints: ["hardware", "informatica", "informática", "computador"],
  },
  {
    key: "console",
    triggers: ["console"],
    prompts: ["🎮 Console! Qual deles (ou tá em dúvida entre eles)?"],
    options: [
      { label: "PlayStation", enrich: "console playstation" },
      { label: "Xbox", enrich: "console xbox" },
      { label: "Nintendo", enrich: "console nintendo" },
      { label: "Não sei ainda", enrich: "console" },
    ],
  },
  {
    key: "celular",
    triggers: ["celular", "smartphone"],
    prompts: ["📱 Celular! Alguma marca em mente ou tá aberto a opções?"],
    options: [
      { label: "iPhone", enrich: "iphone" },
      { label: "Samsung", enrich: "samsung galaxy" },
      { label: "Xiaomi", enrich: "xiaomi" },
      { label: "Estou aberto a opções", enrich: "celular custo beneficio" },
    ],
  },
  {
    key: "tablet",
    triggers: ["tablet"],
    prompts: ["📱 Tablet! Pra qual uso principal?"],
    options: [
      { label: "Estudos/leitura", enrich: "tablet para estudos" },
      { label: "Desenho/edição", enrich: "tablet para desenho" },
      { label: "Entretenimento", enrich: "tablet entretenimento" },
      { label: "Não sei ainda", enrich: "tablet" },
    ],
  },
  {
    key: "relogio",
    triggers: ["relogio"],
    prompts: ["⌚ Relógio! Inteligente (smartwatch) ou tradicional?"],
    options: [
      { label: "Smartwatch", enrich: "smartwatch" },
      { label: "Tradicional", enrich: "relogio tradicional" },
      { label: "Não sei ainda", enrich: "relogio" },
    ],
  },
  {
    key: "camera",
    triggers: ["camera"],
    prompts: ["📷 Câmera! Pra qual uso?"],
    options: [
      { label: "Profissional/DSLR", enrich: "camera profissional dslr" },
      { label: "Vlog/conteúdo", enrich: "camera para vlog" },
      { label: "Segurança", enrich: "camera de seguranca" },
      { label: "Não sei ainda", enrich: "camera" },
    ],
  },
];

/**
 * Objetivo 3 — termos ambíguos de marca/linha (Apple, Galaxy, Ultra, Air, Pro,
 * Mini): sozinhos, não indicam categoria nenhuma (podem ser celular, notebook,
 * tablet, fone, relógio, tênis...). Opções são nomes REAIS de linhas de
 * produto conhecidas — nunca specs/preços inventados, só rótulos de categoria.
 */
export const BRAND_TERM_RULES: readonly CategoryRule[] = [
  {
    key: "apple",
    triggers: ["apple"],
    prompts: ["🍎 Apple? Ótimo, mas Apple faz muita coisa boa. Qual produto?"],
    options: [
      { label: "iPhone", enrich: "iphone" },
      { label: "MacBook", enrich: "macbook" },
      { label: "iPad", enrich: "ipad" },
      { label: "Apple Watch", enrich: "apple watch" },
      { label: "AirPods", enrich: "airpods" },
    ],
  },
  {
    key: "galaxy",
    triggers: ["galaxy"],
    prompts: ["✨ Galaxy! Qual linha da Samsung?"],
    options: [
      { label: "Galaxy S (celular)", enrich: "samsung galaxy s celular" },
      { label: "Galaxy Tab (tablet)", enrich: "samsung galaxy tab" },
      { label: "Galaxy Watch", enrich: "samsung galaxy watch" },
      { label: "Galaxy Buds", enrich: "samsung galaxy buds" },
    ],
  },
  {
    key: "ultra",
    triggers: ["ultra"],
    prompts: ["🚀 'Ultra' sozinho é bem amplo — ultra de quê?"],
    options: [
      { label: "Celular (S Ultra)", enrich: "smartphone ultra" },
      { label: "Smartwatch Ultra", enrich: "smartwatch ultra" },
      { label: "Não sei ainda", enrich: "ultra" },
    ],
  },
  {
    key: "air",
    triggers: ["air"],
    prompts: ["💨 'Air' pode ser muita coisa — me ajuda a entender:"],
    options: [
      { label: "MacBook Air", enrich: "macbook air" },
      { label: "iPad Air", enrich: "ipad air" },
      { label: "AirPods", enrich: "airpods" },
      { label: "Tênis Nike Air", enrich: "tenis nike air" },
    ],
  },
  {
    key: "pro",
    triggers: ["pro"],
    prompts: ["⭐ 'Pro' de qual produto?"],
    options: [
      { label: "iPhone Pro", enrich: "iphone pro" },
      { label: "MacBook Pro", enrich: "macbook pro" },
      { label: "iPad Pro", enrich: "ipad pro" },
      { label: "Não sei ainda", enrich: "pro" },
    ],
  },
  {
    key: "mini",
    triggers: ["mini"],
    prompts: ["🔎 'Mini' de qual produto?"],
    options: [
      { label: "iPad Mini", enrich: "ipad mini" },
      { label: "iPhone Mini", enrich: "iphone mini" },
      { label: "Não sei ainda", enrich: "mini" },
    ],
  },
];
