"use client";

/**
 * Fusion Shopping Passport™ · Insights determinísticos (Missão Omega)
 * O coração do Passport: transforma a memória REAL do usuário (Memory Engine)
 * em um briefing que faz o app parecer vivo — "você continua montando seu PC",
 * "sua lista Fotografia tem 4 produtos", "3 favoritos no radar de preço".
 *
 * 100% determinístico. ZERO IA. Zero chamada de rede. Nunca inventa:
 * cada insight só existe se o dado que o sustenta existir na memória.
 * (O radar de preço, que PRECISA de dados atuais, vive no componente e usa
 * o endpoint /api/products já existente — também sem IA.)
 */
import { deaccentLower } from "@/engines/query/normalize";
import type { MemorySnapshot } from "@/engines/memory/types";

const DAY_MS = 24 * 60 * 60 * 1000;
const PROJECT_WINDOW_MS = 7 * DAY_MS;

/** Slots de um projeto "montar PC" — nomes exibíveis + detectores por regex. */
const PC_SLOTS: Array<{ slot: string; re: RegExp }> = [
  { slot: "Processador", re: /\b(processador|cpu|ryzen|intel core|i[3579]-?\d{3,5})\b/ },
  { slot: "Placa de vídeo", re: /\b(placa de video|gpu|rtx|gtx|radeon|geforce)\b/ },
  { slot: "Memória RAM", re: /\b(memoria ram|\bram\b|ddr[45])\b/ },
  { slot: "SSD", re: /\b(ssd|nvme)\b/ },
  { slot: "Placa-mãe", re: /\b(placa mae|placa-mae|motherboard)\b/ },
  { slot: "Fonte", re: /\bfonte\b/ },
  { slot: "Gabinete", re: /\bgabinete\b/ },
  { slot: "Monitor", re: /\bmonitor\b/ },
];

export type PassportInsight =
  | { kind: "project_pc"; title: string; detail: string; found: string[]; missing: string[]; suggestedQuery: string | null }
  | { kind: "resume_search"; title: string; detail: string; query: string }
  | { kind: "favorites_watch"; title: string; detail: string; count: number }
  | { kind: "collection"; title: string; detail: string; collectionName: string; suggestedQuery: string | null }
  | { kind: "profile"; title: string; detail: string };

/**
 * Projeto "montando um PC": ≥2 slots de componente pesquisados nos últimos
 * 7 dias. Informa o que já foi coberto e o que falta — checklist real,
 * derivado só do histórico.
 */
function pcProjectInsight(snapshot: MemorySnapshot, now: number): PassportInsight | null {
  const recent = snapshot.history.filter((h) => now - new Date(h.at).getTime() <= PROJECT_WINDOW_MS);
  if (recent.length === 0) return null;

  const found: string[] = [];
  const missing: string[] = [];
  for (const { slot, re } of PC_SLOTS) {
    const hit = recent.some((h) => re.test(deaccentLower(h.query)));
    (hit ? found : missing).push(slot);
  }
  if (found.length < 2) return null;

  const nextMissing = missing[0] ?? null;
  return {
    kind: "project_pc",
    title: "Você continua montando seu PC",
    detail:
      missing.length === 0
        ? `Todas as ${found.length} peças principais já pesquisadas. Bora fechar o carrinho?`
        : `Já pesquisou ${found.length} de ${PC_SLOTS.length} peças. Falta: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? "…" : ""}.`,
    found,
    missing,
    suggestedQuery: nextMissing ? nextMissing.toLowerCase() : null,
  };
}

/** Última pesquisa recente (< 48h) que vale a pena retomar. */
function resumeInsight(snapshot: MemorySnapshot, now: number): PassportInsight | null {
  const last = snapshot.history[0];
  if (!last) return null;
  const age = now - new Date(last.at).getTime();
  if (age > 2 * DAY_MS) return null;
  const hours = Math.max(1, Math.round(age / (60 * 60 * 1000)));
  return {
    kind: "resume_search",
    title: "Continue de onde parou",
    detail: `"${last.query}" — há ${hours < 24 ? `${hours}h` : "1 dia"}, ${last.resultCount} resultado(s).`,
    query: last.query,
  };
}

/** Favoritos sob vigilância — o radar de preço (componente) traz os dados atuais. */
function favoritesWatchInsight(snapshot: MemorySnapshot): PassportInsight | null {
  const n = snapshot.favorites.length;
  if (n === 0) return null;
  return {
    kind: "favorites_watch",
    title: `${n} favorito${n === 1 ? "" : "s"} no radar de preço`,
    detail: "O Passport confere os preços deles por você, toda vez que você abre o app.",
    count: n,
  };
}

/** Coleção mais recente com produtos — mantém o projeto do usuário vivo. */
function collectionInsight(snapshot: MemorySnapshot): PassportInsight | null {
  const withProducts = snapshot.collections
    .filter((c) => c.productIds.length > 0)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  const c = withProducts[0];
  if (!c) return null;
  return {
    kind: "collection",
    title: `Sua lista ${c.icon} ${c.name}`,
    detail: `${c.productIds.length} produto(s) guardado(s). Quer procurar mais itens para ela?`,
    collectionName: c.name,
    suggestedQuery: c.name.toLowerCase(),
  };
}

/** Perfil aprendido — só quando há sinal real (marca OU categoria top). */
function profileInsight(snapshot: MemorySnapshot): PassportInsight | null {
  const topOf = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const brand = topOf(snapshot.preferences.brands);
  const category = topOf(snapshot.preferences.categories);
  if (!brand && !category) return null;
  const parts: string[] = [];
  if (category) parts.push(`categoria favorita: ${category}`);
  if (brand) parts.push(`marca favorita: ${brand}`);
  return {
    kind: "profile",
    title: "O Fusion Engine já conhece seu gosto",
    detail: `${parts.join(" · ")}. Isso afina as perguntas e sugestões — sem você precisar repetir nada.`,
  };
}

/**
 * Monta o briefing na ordem de valor: projeto ativo > retomar > favoritos >
 * coleção > perfil. Lista vazia = usuário novo (a UI simplesmente não mostra
 * o painel; nunca inventamos um briefing para quem não tem histórico).
 */
export function buildPassportInsights(snapshot: MemorySnapshot, now = Date.now()): PassportInsight[] {
  return [
    pcProjectInsight(snapshot, now),
    resumeInsight(snapshot, now),
    favoritesWatchInsight(snapshot),
    collectionInsight(snapshot),
    profileInsight(snapshot),
  ].filter((i): i is PassportInsight => i !== null);
}
