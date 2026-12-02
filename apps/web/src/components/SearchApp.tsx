"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import type { Product } from "@/engines/product-index/types";
import { rank } from "@/engines/ranking/ranking-engine";
import type { DecisionResponse, ResultProduct, SearchResponse } from "@/lib/types";
import { computeBadges } from "@/lib/badges";
import { ProductCard } from "./ProductCard";
import { SearchLoader } from "./SearchLoader";
import { DecisionPanel } from "./DecisionPanel";
import { ClarificationCard } from "./ClarificationCard";
import { SmartFiltersBar } from "./SmartFiltersBar";
import { PwaInstallPrompt } from "./PwaInstallPrompt";
import { Onboarding } from "./Onboarding";
import { ContinueWhereYouLeftOff } from "./ContinueWhereYouLeftOff";
import { SaveHistoryPrompt } from "./SaveHistoryPrompt";
import { AmazonSearchBanner } from "./AmazonSearchBanner";
import { AliExpressSearchBanner } from "./AliExpressSearchBanner";
import { MercadoLivreSearchBanner } from "./MercadoLivreSearchBanner";
import { AdvisorCards } from "./AdvisorCards";
import { DiscoveryPanel } from "./DiscoveryPanel";
import { CommandDeck } from "./CommandDeck";
import { IgnitionOverlay } from "./IgnitionOverlay";
import { SearchBarMorph, type MorphPair, type MorphRect } from "./SearchBarMorph";
import { AiAdvisorPanel } from "./AiAdvisorPanel";
import { LanguageSelector } from "./LanguageSelector";
import { useT } from "@/i18n/context";
import { SiteFooter } from "@/components/SiteFooter";
import { useDeviceTier } from "@/lib/use-device-tier";
import { EMPTY_DISCOVERY_STATE, currentDiscoveryQuery, type DiscoveryState, type PriceBucket } from "@/lib/discovery-state";
import type { RefinementOption } from "@/engines/fske";

import { recordSearch, favoriteProduct, unfavoriteProduct, viewProduct, startComparison, memory } from "@/lib/memory-client";
import { recordClarificationCompleted, clarificationMetrics, type ClarificationResult } from "@/engines/intent-clarification";
import { gateQuery } from "@/lib/query-gate";
import { detectBuildContext, PC_BUILD_CLARIFY_KEYS } from "@/lib/build-context";
import { useVoiceSearch } from "@/lib/voice-search";
import { usePassport } from "@/lib/passport";
import { isComplexQuery, mergeStructuredHints, preferredBrandOption } from "@/engines/shopping-intelligence";
import type { IntentHints } from "@/engines/gpt/llm-port";

// Code splitting: modais e câmera só entram no bundle quando abertos.
const CompareModal = dynamic(() => import("./CompareModal").then((m) => m.CompareModal), { ssr: false });
const PassportModal = dynamic(() => import("./PassportModal").then((m) => m.PassportModal), { ssr: false });
const LiveCamera = dynamic(() => import("./LiveCamera").then((m) => m.LiveCamera), { ssr: false });

type SortStrategy = "relevance" | "price_asc" | "rating" | "popularity";
const FAV_KEY = "fusion.favorites.v1";
const MIN_LOADER_MS = 1400;

async function fileToBase64(file: File): Promise<{ base64: string; mime: string }> {
  const buf = await file.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return { base64: btoa(binary), mime: file.type || "image/jpeg" };
}

/* Ícones minimalistas inline (sem libs/assets) */
const IconSearch = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4">
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);
const IconCamera = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
  </svg>
);
const IconMic = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10a7 7 0 0 0 14 0M12 19v3" />
  </svg>
);
const IconScan = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
    <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/* Módulo-nível para não remontar (e não perder foco) a cada tecla digitada. */
function SearchField(props: {
  big: boolean;
  text: string;
  voiceListening: boolean;
  onText: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onPickImage: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onVoice: () => void;
  onCamera: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { big } = props;
  const dict = useT();
  return (
    <form onSubmit={props.onSubmit} className={big ? "" : "flex-1"}>
      <div className={`glass rounded-2xl px-3 transition-shadow focus-within:shadow-[0_0_0_1px_var(--accent),0_18px_50px_-16px_var(--glow)] ${big ? "py-2.5" : "py-2"}`}>
        <div className={`flex ${big ? "items-center gap-2" : "flex-col gap-2 sm:flex-row sm:items-center sm:gap-2"}`}>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="pl-1 text-[color:var(--muted)]" aria-hidden>
              <IconSearch />
            </span>
            <input
              value={props.text}
              onChange={(e) => props.onText(e.target.value)}
              placeholder={big ? dict.home.searchPlaceholder : dict.search.searchAgainPlaceholder}
              className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-[color:var(--muted)] ${big ? "py-2 text-lg" : "py-2 text-sm"}`}
            />
          </div>
          <div className={`flex items-center gap-2 ${big ? "" : "justify-between sm:justify-start"}`}>
            <button type="button" onClick={() => fileRef.current?.click()} title={dict.home.uploadPhoto} aria-label={dict.home.uploadPhoto} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl btn-ghost text-[color:var(--muted)]">
              <IconCamera />
            </button>
            <button type="button" onClick={props.onCamera} title={dict.home.searchByCamera} aria-label={dict.home.searchByCamera} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl btn-ghost text-[color:var(--muted)]">
              <IconScan />
            </button>
            <button
              type="button"
              onClick={props.onVoice}
              title={props.voiceListening ? dict.home.voiceListening : dict.home.voiceSearch}
              aria-label={props.voiceListening ? dict.home.voiceListening : dict.home.voiceSearch}
              aria-pressed={props.voiceListening}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors ${
                props.voiceListening ? "animate-breathe bg-rose-500/15 text-rose-500" : "btn-ghost text-[color:var(--muted)]"
              }`}
            >
              <IconMic />
            </button>
            <button type="submit" className={`btn-primary grid h-11 shrink-0 place-items-center rounded-xl text-sm font-semibold ${big ? "px-4" : "min-w-[96px] px-4"}`}>
              {dict.home.submit}
            </button>
          </div>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={props.onPickImage} />
    </form>
  );
}

export function SearchApp() {
  const dict = useT();
  const SORT_LABELS: Record<SortStrategy, string> = {
    relevance: dict.search.sortRelevance,
    price_asc: dict.search.sortPriceAsc,
    rating: dict.search.sortRating,
    popularity: dict.search.sortPopularity,
  };
  const isPassportActive = usePassport();
  const deviceTier = useDeviceTier();
  const [text, setText] = useState("");
  const [image, setImage] = useState<{ base64: string; mime: string; name: string } | null>(null);
  const [sort, setSort] = useState<SortStrategy>("relevance");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [decision, setDecision] = useState<DecisionResponse | null>(null);
  const [showFullAnalysis, setShowFullAnalysis] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Fusion Intent Clarification Engine™ — roda antes da busca (composição,
  // 100% client-side; não altera Query/Search/Ranking/Decision Engine).
  const [clarification, setClarification] = useState<{ text: string; result: ClarificationResult } | null>(null);

  // Fusion Living Portal — a Home é uma porta. `phase` é a ÚNICA fonte de
  // verdade de qual ambiente está montado; o hero e o portal coexistem durante
  // a abertura/fechamento (é o que torna o giro possível).
  const [phase, setPhase] = useState<"rest" | "opening" | "portal" | "closing">("rest");
  // Espelho síncrono da fase: `runSearch` é um useCallback estável e não pode
  // ler `phase` sem closure velha. É isto que garante que uma nova busca DENTRO
  // do Portal não reabra a porta.
  const phaseRef = useRef<"rest" | "opening" | "portal" | "closing">("rest");
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  const phaseTimerRef = useRef<number | null>(null);
  const prefersReducedMotion = () => {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  };
  const openPortal = useCallback(() => {
    // Já dentro do Portal (ou abrindo): a porta NÃO reabre — novas buscas
    // acontecem no próprio ambiente, exatamente como especificado.
    if (phaseRef.current !== "rest") return;
    if (phaseTimerRef.current) window.clearTimeout(phaseTimerRef.current);
    // Movimento reduzido: troca instantânea de ambiente, sem coreografia.
    if (prefersReducedMotion()) {
      phaseRef.current = "portal";
      setPhase("portal");
      return;
    }
    phaseRef.current = "opening";
    setPhase("opening");
    phaseTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "portal";
      setPhase("portal");
    }, 900);
  }, []);
  // Voltar para a Home: a porta FECHA e só então o ambiente é limpo (o Portal
  // nunca fecha sozinho — novas buscas acontecem dentro dele).
  const resetToHome = useCallback(() => {
    setData(null);
    setDecision(null);
    setError(null);
    setClarification(null);
    setShowFavorites(false);
    discoveryRef.current = EMPTY_DISCOVERY_STATE;
    setDiscoveryState(EMPTY_DISCOVERY_STATE);
  }, []);
  const closePortal = useCallback(() => {
    if (phaseTimerRef.current) window.clearTimeout(phaseTimerRef.current);
    if (prefersReducedMotion()) {
      phaseRef.current = "rest";
      setPhase("rest");
      resetToHome();
      return;
    }
    phaseRef.current = "closing";
    setPhase("closing");
    phaseTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "rest";
      setPhase("rest");
      resetToHome();
    }, 700);
  }, [resetToHome]);

  useEffect(() => () => {
    if (phaseTimerRef.current) window.clearTimeout(phaseTimerRef.current);
  }, []);

  // Refs do morph da barra (Living Search Interface V2) — só medição visual.
  const heroFieldRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const pendingMorphFromRef = useRef<MorphRect | null>(null);

  // Discovery Panel V2 — estado REAL do refinamento (não decorativo). Espelho
  // síncrono em ref pelo mesmo motivo do `phaseRef` acima: os handlers de
  // clique precisam do valor ATUAL (não de uma closure velha) pra montar o
  // corpo da próxima busca com o preço certo.
  const [discoveryState, setDiscoveryState] = useState<DiscoveryState>(EMPTY_DISCOVERY_STATE);
  const discoveryRef = useRef<DiscoveryState>(EMPTY_DISCOVERY_STATE);
  useEffect(() => {
    discoveryRef.current = discoveryState;
  }, [discoveryState]);

  const [favorites, setFavorites] = useState<Record<string, Product>>({});
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [showPassport, setShowPassport] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [pendingCamera, setPendingCamera] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      if (raw) setFavorites(JSON.parse(raw));
    } catch {
      /* ignore */
    }
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const persistFavorites = useCallback((next: Record<string, Product>) => {
    setFavorites(next);
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const runSearch = useCallback(
    async (
      query: string,
      srt: SortStrategy,
      opts?: {
        skipClarification?: boolean;
        /** true quando a chamada vem de um clique no Discovery (opção, preço ou remoção) — NÃO reseta a trilha. */
        fromDiscovery?: boolean;
        /** Filtro de preço estruturado — passado EXPLICITAMENTE pelo chamador (nunca lido de closure/estado, pra nunca correr atrás do valor errado). */
        priceMin?: number | null;
        priceMax?: number | null;
      },
    ) => {
      if (!query.trim() && !image) return;

      // Living Search Interface V2 — captura o retângulo da barra do hero ANTES
      // de qualquer troca de estado, para o morph (FLIP) até o Command Deck.
      // Em refinamentos (hero já ausente) o ref é null e o morph não acontece.
      if (heroFieldRef.current) {
        const r = heroFieldRef.current.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          pendingMorphFromRef.current = { left: r.left, top: r.top, width: r.width, height: r.height };
        }
      }

      // Fusion Living Portal — a porta abre AGORA, em paralelo. A requisição
      // real dispara logo abaixo sem esperar um único frame de animação.
      openPortal();

      // Query Gate (Sprint Vision — Objetivos 4/5/6): Confidence + Clarification.
      // Só atua em texto puro. Bloqueia produto impossível (RTX Samsung),
      // pergunta quando ambíguo (SSD, Nike, Mouse) e libera quando claro
      // (SSD Samsung 990 Pro, RTX 5070 Ti). Consultas já enriquecidas passam.
      if (!opts?.skipClarification && !image && query.trim()) {
        const prefs = memory.topPreferences(3);
        const gate = gateQuery(query, { categories: prefs.categories, brands: prefs.brands });
        if (gate.action === "impossible") {
          setClarification({
            text: query,
            result: { needsClarification: true, reason: "ambiguous_brand_term", question: { categoryKey: "impossible", prompt: gate.message, options: [] } },
          });
          return;
        }
        if (gate.action === "clarify") {
          // Contexto de busca (Objetivo 2): últimas buscas recentes já indicam
          // "montando um PC" (SSD, Ryzen, RTX, monitor...) — não pergunta de
          // novo, busca direto com o que a pessoa digitou.
          const buildCtx = detectBuildContext(memory.snapshot().history);
          if (buildCtx.active && PC_BUILD_CLARIFY_KEYS.has(gate.question.categoryKey)) {
            flashToast("Notei que você está montando um PC — busquei direto 🖥️");
          } else {
            setClarification({ text: query, result: { needsClarification: true, reason: "known_ambiguous_category", question: gate.question } });
            return;
          }
        }
      }
      setClarification(null);

      // Shopping Intelligence Engine™ (Objetivo 12): só chama o GPT quando a
      // heurística local (isComplexQuery, sem custo) decide que a frase tem
      // múltiplas restrições que regras simples não resolveriam bem. O
      // endpoint só responde de verdade se a mesma feature flag do projeto
      // (features.llm) estiver ligada — hoje desligada neste ambiente, então
      // isso nunca gera custo por padrão. Falha aqui nunca bloqueia a busca.
      let effectiveQuery = query;
      if (!image && query.trim() && isComplexQuery(query)) {
        try {
          const enrichRes = await fetch("/api/shopping-intelligence/enrich", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: query }),
          });
          const enrichJson: { enriched: IntentHints | null } = await enrichRes.json();
          if (enrichJson.enriched) effectiveQuery = mergeStructuredHints(query, enrichJson.enriched);
        } catch {
          /* enriquecimento é best-effort */
        }
      }

      setLoading(true);
      setError(null);
      setDecision(null);
      setShowFullAnalysis(false);
      const started = Date.now();
      const payloadText = effectiveQuery.trim();
      try {
        const searchRes = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: payloadText,
            imageBase64: image?.base64 ?? null,
            imageMime: image?.mime ?? null,
            sort: srt,
            // Discovery Panel V2 — filtro estruturado, nunca concatenado no texto.
            priceMin: opts?.priceMin ?? null,
            priceMax: opts?.priceMax ?? null,
          }),
        });
        const json = await searchRes.json();
        if (!searchRes.ok) throw new Error(json?.error?.message || "Falha na busca");
        const resolvedQuery = typeof json?.effectiveQuery === "string" ? json.effectiveQuery.trim() : payloadText;
        // Discovery Panel V2 — uma busca "de fora" do Discovery (digitada/enviada
        // pelo usuário) é uma nova base: zera a trilha, preserva o preço (eixo
        // independente). Uma busca originada do Discovery já atualizou o estado
        // no próprio handler do clique — aqui não mexemos em nada.
        if (!opts?.fromDiscovery) {
          const next: DiscoveryState = { baseQuery: query, trail: [], priceBucket: discoveryRef.current.priceBucket };
          discoveryRef.current = next;
          setDiscoveryState(next);
        }
        let decisionJson: DecisionResponse | null = null;
        if (resolvedQuery) {
          try {
            const decisionRes = await fetch("/api/decision", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text: resolvedQuery }),
            });
            if (decisionRes.ok) {
              decisionJson = (await decisionRes.json()) as DecisionResponse;
            }
          } catch {
            decisionJson = null;
          }
        }
        const elapsed = Date.now() - started;
        if (elapsed < MIN_LOADER_MS) await new Promise((r) => setTimeout(r, MIN_LOADER_MS - elapsed));
        setData(json as SearchResponse);
        setDecision(decisionJson);
        // Rastreamento aditivo (memória pessoal) — fire-and-forget; não altera a busca.
        try {
          const src = image ? (image.name === "camera" ? "camera" : "image") : "text";
          const sr = json as SearchResponse;
          recordSearch(resolvedQuery, src, sr.results?.length ?? 0);
          const main = decisionJson?.decision?.main?.product;
          if (main) viewProduct(main);
        } catch {
          /* ignore */
        }
        // Métricas de transparência (Objetivo 10) — só contagem local, sem IA.
        try {
          const sr = json as SearchResponse;
          clarificationMetrics.record("ProductsDisplayed", { count: sr.results?.length ?? 0 });
          if (decisionJson?.decision) {
            const analyzedCount = decisionJson.decision.considered + decisionJson.decision.eliminated.total;
            const offersCount = (decisionJson.analyzedProducts ?? []).reduce((sum, p) => sum + p.offers.length, 0);
            clarificationMetrics.record("ProductsAnalyzed", { count: analyzedCount });
            clarificationMetrics.record("OffersAnalyzed", { count: offersCount });
            clarificationMetrics.record("TransparencyVerified", {
              verified: decisionJson.analyzedProducts?.length === analyzedCount,
            });
          }
        } catch {
          /* ignore */
        }
      } catch (e) {
        // UX (Objetivo 5): nunca expõe texto técnico (network/parse error) — só
        // mensagens do próprio servidor já curadas em português passam direto.
        const serverMessage = e instanceof Error ? e.message : null;
        const isTechnical = !serverMessage || /failed to fetch|networkerror|typeerror|unexpected token|fetch failed/i.test(serverMessage);
        if (isTechnical) console.error("busca falhou", e);
        setError(isTechnical ? dict.search.errorGeneric : serverMessage);
        setData(null);
        setDecision(null);
      } finally {
        setLoading(false);
      }
    },
    [flashToast, image, dict.search.errorGeneric, openPortal],
  );

  const onSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(text, sort);
  }, [runSearch, text, sort]);

  // Usuário respondeu a pergunta do Intent Clarification Engine™.
  const onPickClarification = useCallback(
    (enrich: string) => {
      const categoryKey = clarification?.result.question?.categoryKey;
      if (categoryKey) recordClarificationCompleted(categoryKey);
      setClarification(null);
      setText(enrich);
      void runSearch(enrich, sort);
    },
    [clarification, runSearch, sort],
  );

  // Escape hatch: usuário quer buscar do jeito que digitou, sem responder.
  const onSearchAnyway = useCallback(() => {
    const original = clarification?.text ?? text;
    setClarification(null);
    void runSearch(original, sort, { skipClarification: true });
  }, [clarification, runSearch, sort, text]);

  // Objetivos 4/8/9: reordena os produtos já carregados no cliente (mesmo
  // Ranking Engine, mesma pontuação/motivo — só muda a ordem de exibição).
  // Sem nova consulta: sem loading, sem remontar cards, sem imagem piscando.
  const onSortChange = (s: SortStrategy) => {
    setSort(s);
    setData((prev) => (prev ? { ...prev, results: rank(prev.results, s).map((rp) => rp.product as ResultProduct) } : prev));
  };

  // Discovery Panel V2 — cada clique MUDA o estado de verdade e dispara uma
  // busca real com o texto que o FSKE já resolveu + o preço estruturado
  // atual. `skipClarification` porque a intenção já está resolvida (perguntar
  // de novo via Fusion Intent Clarification Engine seria redundante).
  const onPickDiscoveryOption = useCallback(
    (option: RefinementOption) => {
      const next: DiscoveryState = {
        baseQuery: discoveryRef.current.baseQuery || text,
        trail: [...discoveryRef.current.trail, option],
        priceBucket: discoveryRef.current.priceBucket,
      };
      discoveryRef.current = next;
      setDiscoveryState(next);
      setText(option.query);
      void runSearch(option.query, sort, {
        skipClarification: true,
        fromDiscovery: true,
        priceMin: next.priceBucket?.priceMin ?? null,
        priceMax: next.priceBucket?.priceMax ?? null,
      });
    },
    [runSearch, sort, text],
  );

  // Preço é um RADIO real: clicar na faixa já ativa desmarca (comportamento
  // de "remover" tanto pelo X da barra de filtros quanto clicando de novo).
  const onSelectPriceBucket = useCallback(
    (bucket: PriceBucket) => {
      const isRemoving = discoveryRef.current.priceBucket?.id === bucket.id;
      const next: DiscoveryState = { ...discoveryRef.current, priceBucket: isRemoving ? null : bucket };
      discoveryRef.current = next;
      setDiscoveryState(next);
      const query = currentDiscoveryQuery(next);
      void runSearch(query, sort, {
        skipClarification: true,
        fromDiscovery: true,
        priceMin: next.priceBucket?.priceMin ?? null,
        priceMax: next.priceBucket?.priceMax ?? null,
      });
    },
    [runSearch, sort],
  );

  // Remove um passo da trilha (e tudo que veio DEPOIS dele, já que dependia
  // da escolha removida) e volta a busca pro passo anterior — ou pra
  // busca-base, se era o primeiro.
  const onRemoveTrailStep = useCallback(
    (index: number) => {
      const next: DiscoveryState = { ...discoveryRef.current, trail: discoveryRef.current.trail.slice(0, index) };
      discoveryRef.current = next;
      setDiscoveryState(next);
      const query = currentDiscoveryQuery(next);
      void runSearch(query, sort, {
        skipClarification: true,
        fromDiscovery: true,
        priceMin: next.priceBucket?.priceMin ?? null,
        priceMax: next.priceBucket?.priceMax ?? null,
      });
    },
    [runSearch, sort],
  );

  // Limpar filtros: zera TUDO (trilha + preço) e volta pra busca-base original.
  const onClearDiscoveryFilters = useCallback(() => {
    const base = discoveryRef.current.baseQuery || text;
    const next: DiscoveryState = { baseQuery: base, trail: [], priceBucket: null };
    discoveryRef.current = next;
    setDiscoveryState(next);
    void runSearch(base, sort, { skipClarification: true, fromDiscovery: true, priceMin: null, priceMax: null });
  }, [runSearch, sort, text]);

  const onPickImage = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const { base64, mime } = await fileToBase64(file);
      setImage({ base64, mime, name: file.name });
      flashToast(dict.search.photoReady);
    },
    [flashToast, dict.search.photoReady],
  );

  // Busca por voz REAL (RC 1.0 Final): Web Speech API do navegador, pt-BR.
  // A transcrição entra no MESMO fluxo do texto digitado (gate, motores, tudo).
  const voice = useVoiceSearch(
    (transcript) => {
      setText(transcript);
      flashToast(`🎤 "${transcript}"`);
      void runSearch(transcript, sort);
    },
    flashToast,
  );
  const onVoice = useCallback(() => {
    if (voice.listening) voice.stop();
    else {
      voice.start();
      if (voice.supported) flashToast("🎤 Pode falar — estou ouvindo…");
    }
  }, [voice, flashToast]);

  const onCamera = useCallback(() => setShowCamera(true), []);
  const onCameraCapture = useCallback((payload: { base64: string; mime: string }) => {
    setImage({ base64: payload.base64, mime: payload.mime, name: "camera" });
    setShowCamera(false);
    setPendingCamera(true);
  }, []);

  // Câmera: após capturar, dispara a busca automaticamente (fonte = câmera).
  useEffect(() => {
    if (pendingCamera && image?.name === "camera") {
      setPendingCamera(false);
      void runSearch(text, sort);
    }
  }, [pendingCamera, image, runSearch, text, sort]);

  // Re-pesquisa vinda do histórico (link "/?q=..."). Aditivo; sem q não faz nada.
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("q");
      if (q) {
        setText(q);
        void runSearch(q, "relevance");
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleFavorite = (id: string) => {
    const product = data?.results.find((r) => r.id === id) ?? favorites[id];
    if (!product) return;
    const next = { ...favorites };
    if (next[id]) {
      delete next[id];
      try { unfavoriteProduct(id); } catch { /* ignore */ }
    } else {
      next[id] = product;
      try { favoriteProduct(product); } catch { /* ignore */ }
    }
    persistFavorites(next);
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 4 ? prev : [...prev, id]));
  };

  const results = useMemo(() => data?.results ?? [], [data]);
  const hasDecision = Boolean(decision?.decision?.main);
  const showFull = !hasDecision || showFullAnalysis;
  const seeFull = () => {
    setShowFullAnalysis(true);
    setTimeout(() => document.getElementById("full-analysis")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const badges = useMemo(() => computeBadges(results), [results]);
  const favList = useMemo(() => Object.values(favorites), [favorites]);
  const compareProducts = useMemo(() => {
    const pool: Record<string, ResultProduct> = { ...(favorites as Record<string, ResultProduct>) };
    for (const r of results) pool[r.id] = r;
    return compareIds.map((id) => pool[id]).filter(Boolean) as ResultProduct[];
  }, [compareIds, results, favorites]);

  const activeConnectors = data?.connectors.filter((c) => c.configured).length ?? 1;
  // Fusion Living Portal — hero e portal COEXISTEM durante a abertura/fechamento
  // (é o que permite a porta girar enquanto o novo ambiente nasce atrás).
  const heroMounted = phase === "rest" || phase === "opening" || phase === "closing";
  const portalMounted = phase !== "rest";

  // Living Search Interface V2 — dispara a "ignição" (power-on) só quando uma
  // busca começa a partir do repouso (loading vira true sem resultados ainda);
  // refinamentos com resultados já na tela não repetem a sequência inteira.
  const [igniteKey, setIgniteKey] = useState(0);
  const prevLoadingRef = useRef(false);
  useEffect(() => {
    if (loading && !prevLoadingRef.current && !data) setIgniteKey((k) => k + 1);
    prevLoadingRef.current = loading;
  }, [loading, data]);

  // Morph da barra (FLIP): mede o retângulo da barra do hero ANTES da troca de
  // estado (capturado em runSearch) e o do Command Deck logo que ele monta, e
  // anima um fantasma de vidro entre os dois. Puramente visual e opcional —
  // qualquer medição ausente simplesmente não renderiza o morph.
  const [morph, setMorph] = useState<MorphPair | null>(null);
  useEffect(() => {
    if (!loading) return;
    const from = pendingMorphFromRef.current;
    pendingMorphFromRef.current = null;
    if (!from || !deckRef.current) return;
    const r = deckRef.current.getBoundingClientRect();
    setMorph({ from, to: { left: r.left, top: r.top, width: r.width, height: r.height } });
    const t = setTimeout(() => setMorph(null), 660);
    return () => clearTimeout(t);
  }, [loading]);

  const field = (big: boolean) => (
    <SearchField big={big} text={text} voiceListening={voice.listening} onText={setText} onSubmit={onSubmit} onPickImage={onPickImage} onVoice={onVoice} onCamera={onCamera} />
  );

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 pb-28">
      {/* Living Search Interface V2 — a "ignição" que varre o topo no instante
          da busca (fixa, aria-hidden, pointer-events:none, auto-desmonta). */}
      <IgnitionOverlay trigger={igniteKey} />
      {/* O momento decisivo: a barra viaja do centro até o Command Deck. */}
      <SearchBarMorph morph={morph} />
      <header className="flex flex-wrap items-center justify-between gap-3 py-5">
        <button
          onClick={closePortal}
          aria-label={dict.nav.backToHome}
          className="group flex items-center gap-2 text-lg font-extrabold tracking-tight"
        >
          <Image src="/brand/fusion-buy-logo-light.png" alt="Fusion Buy" width={224} height={56} className="block h-14 w-auto dark:hidden" priority />
          <Image src="/brand/fusion-buy-logo-dark.png" alt="Fusion Buy" width={224} height={56} className="hidden h-14 w-auto dark:block" priority />
        </button>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:flex-nowrap">
          <LanguageSelector compact />
          <a href="/dashboard" className="btn-ghost flex min-h-[44px] items-center rounded-xl px-3 py-2 text-sm" title={dict.nav.dashboard}>
            {dict.nav.dashboard}
          </a>
          <button
            onClick={() => setShowFavorites((v) => !v)}
            aria-pressed={showFavorites}
            aria-label={dict.nav.favorites(favList.length)}
            className="btn-ghost min-h-[44px] rounded-xl px-3 py-2 text-sm"
          >
            <span aria-hidden>❤️</span> {favList.length}
          </button>
          <button onClick={() => setShowPassport(true)} className="btn-primary min-h-[44px] rounded-xl px-3 py-2 text-sm font-semibold">
            {isPassportActive ? dict.nav.passportActive : dict.nav.passport}
          </button>
        </div>
      </header>

      <main id="main-content">

      <div className={`flp-stage ${deviceTier === "lite" ? "flp-lite" : ""}`} data-phase={phase}>

      {heroMounted && (
        <div className="flp-door">
        <section className="flex flex-col items-center pt-[13vh] text-center animate-rise-in">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full hairline px-3 py-1 text-xs muted backdrop-blur">
            <span className="h-1.5 w-1.5 animate-breathe rounded-full bg-accent" /> Fusion Intelligence
          </div>
          <h1 className="float max-w-3xl text-balance text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl md:text-7xl">
            {dict.home.titleLine1}
            <br />
            <span className="text-gradient animate-gradient-move">{dict.home.titleHighlight}</span>
          </h1>
          <p className="mt-5 max-w-md text-[15px] muted">{dict.home.subtitle}</p>

          <div className="mt-9 w-full max-w-xl">
            <div ref={heroFieldRef}>{field(true)}</div>
            {image && (
              <div className="mt-2 flex items-center justify-center gap-2 text-xs muted">
                🖼️ {image.name}
                <button onClick={() => setImage(null)} className="text-rose-500 hover:underline">
                  {dict.search.removePhoto}
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {dict.home.suggestions.map((s, i) => (
              <button
                key={s}
                onClick={() => {
                  setText(s);
                  void runSearch(s, sort);
                }}
                className="chip rounded-full px-3.5 py-1.5 text-sm animate-rise-in"
                style={{ animationDelay: `${120 + i * 60}ms` }}
              >
                {s}
              </button>
            ))}
          </div>

          <ContinueWhereYouLeftOff
            onPickSearch={(q) => {
              setText(q);
              void runSearch(q, sort);
            }}
          />
        </section>
        </div>
      )}

      {portalMounted && (
        <div className="flp-portal">
        <span className="flp-light" aria-hidden />
        <div className="animate-fade-in">
          {/* Living Search Interface V2: o campo renasce como Command Deck — o
              meridiano de luz varre enquanto a busca realmente carrega. */}
          <CommandDeck loading={loading} innerRef={deckRef} className="mb-6">{field(false)}</CommandDeck>

          <SaveHistoryPrompt />

          {!clarification && (
            <SmartFiltersBar
              baseText={text}
              preferredBrandLabel={preferredBrandOption(memory.topPreferences(3).brands)}
              onApply={(enriched) => {
                setText(enriched);
                void runSearch(enriched, sort);
              }}
            />
          )}

          {clarification?.result.question && (
            <ClarificationCard
              question={clarification.result.question}
              originalText={clarification.text}
              onPick={onPickClarification}
              onSearchAnyway={onSearchAnyway}
            />
          )}

          {error && (
            <div role="alert" className="surface mb-5 flex items-center gap-3 rounded-2xl p-4 animate-rise-in">
              <span className="text-xl" aria-hidden>⚠️</span>
              <div className="flex-1">
                <p className="text-sm">{error}</p>
              </div>
              <button onClick={() => void runSearch(text, sort)} className="btn-ghost shrink-0 rounded-xl px-3 py-2 text-sm font-semibold">
                {dict.common.tryAgain}
              </button>
            </div>
          )}

          {loading && <SearchLoader />}

          {!loading && data && (
            <div className="flsi-reveal">
              {/* Fusion Discovery Experience (FSKE): painel de refinamento guiado
                  ANTES de qualquer outro conteúdo — ajuda a intenção antes mesmo
                  da análise/resultados. Clicar reusa o MESMO runSearch já existente. */}
              {(data.discoveryPanel || discoveryState.trail.length > 0 || discoveryState.priceBucket) && (
                <DiscoveryPanel
                  panel={data.discoveryPanel ?? null}
                  trail={discoveryState.trail}
                  priceBucket={discoveryState.priceBucket}
                  onPickOption={onPickDiscoveryOption}
                  onSelectPrice={onSelectPriceBucket}
                  onRemoveTrail={onRemoveTrailStep}
                  onClear={onClearDiscoveryFilters}
                />
              )}
              {/* Sprint Vision — foto enviada mas sem modelo de visão ativo (Objetivos 2/3): honesto, nunca finge. */}
              {data.visionBlockedReason === "no_model" && (
                <div className="surface mb-5 flex gap-3 rounded-2xl p-4 animate-rise-in">
                  <span className="text-xl" aria-hidden>📷</span>
                  <div>
                    <div className="text-sm font-semibold">A análise de imagem ainda não está ativa aqui</div>
                    <p className="mt-0.5 text-sm muted">{data.visionMessage || "Recebi sua foto, mas o modelo de visão não está configurado neste ambiente — então eu não consigo entender o objeto da imagem. Me diga em palavras o que você procura (ex.: “SSD Samsung 990 Pro”) que eu encontro pra você."}</p>
                  </div>
                </div>
              )}
              {(data.visionBlockedReason === "low_confidence" || data.visionBlockedReason === "insufficient_detail") && (
                <div className="surface mb-5 flex gap-3 rounded-2xl p-4 animate-rise-in">
                  <span className="text-xl" aria-hidden>📷</span>
                  <div>
                    <div className="text-sm font-semibold">
                      {data.visionBlockedReason === "insufficient_detail"
                        ? "Ainda não consegui identificar o produto com detalhe suficiente"
                        : "Não consegui identificar o produto com segurança"}
                    </div>
                    <p className="mt-0.5 text-sm muted">{data.visionMessage || "Tente aproximar a câmera ou tirar outra foto."}</p>
                  </div>
                </div>
              )}
              {/* Explicabilidade da visão (Objetivo 17): o que o Vision REALMENTE detectou. */}
              {data.visionBlockedReason !== "low_confidence" && data.vision && (
                data.vision.brand || data.vision.category || data.vision.line || data.vision.model || data.vision.version || data.vision.storage
              ) && (
                <div className="surface mb-5 rounded-2xl p-4 animate-rise-in">
                  <div className="text-xs font-semibold muted">📷 O que reconheci na foto</div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    {data.vision.category && <span className="chip rounded-full px-2.5 py-1">tipo: {data.vision.category}</span>}
                    {data.vision.subcategory && <span className="chip rounded-full px-2.5 py-1">subcategoria: {data.vision.subcategory}</span>}
                    {data.vision.brand && <span className="chip rounded-full px-2.5 py-1">marca: {data.vision.brand}</span>}
                    {data.vision.line && <span className="chip rounded-full px-2.5 py-1">linha: {data.vision.line}</span>}
                    {data.vision.model && <span className="chip rounded-full px-2.5 py-1">modelo: {data.vision.model}</span>}
                    {data.vision.version && <span className="chip rounded-full px-2.5 py-1">versão: {data.vision.version}</span>}
                    {data.vision.storage && <span className="chip rounded-full px-2.5 py-1">armazenamento: {data.vision.storage}</span>}
                    {data.vision.color && <span className="chip rounded-full px-2.5 py-1">cor: {data.vision.color}</span>}
                    {data.vision.productType && <span className="chip rounded-full px-2.5 py-1">tipo comercial: {data.vision.productType}</span>}
                    {typeof data.vision.confidence === "number" && <span className="chip rounded-full px-2.5 py-1">confiança: {Math.round((data.vision.confidence ?? 0) * 100)}%</span>}
                  </div>
                </div>
              )}
              {/* Fusion Buy Advisor: "Análise Inteligente" (Passport) sempre ACIMA
                  dos mesmos resultados gratuitos; cartões/checklist determinísticos
                  do plano gratuito aparecem antes dos produtos — SEMPRE visíveis,
                  nunca escondidos atrás de "ver análise completa". */}
              {isPassportActive && <AiAdvisorPanel query={data.effectiveQuery || text} />}
              {data.advisor && <AdvisorCards advisor={data.advisor} products={results} />}

              {hasDecision && decision && (
                <DecisionPanel
                  decision={decision.decision}
                  intent={decision.intent}
                  onSeeFull={seeFull}
                  analyzedProducts={decision.analyzedProducts}
                  audit={decision.audit}
                  marketplace={decision.marketplace}
                  timings={decision.timings}
                />
              )}
              {showFull && (
              <section id="full-analysis" className="animate-fade-in">
              {data.summary && (
                <div className="surface mb-5 flex gap-3 rounded-2xl p-4 animate-rise-in">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">✦</div>
                  <div>
                    <div className="text-xs font-semibold muted">{dict.search.expertAnalysis}</div>
                    <p className="mt-0.5 text-sm leading-relaxed">{data.summary}</p>
                  </div>
                </div>
              )}

              {/* Prioridade comercial dos atalhos: Mercado Livre → Amazon → AliExpress.
                  Sem produto certo confirmado (shortcutsFirst), todos vêm ANTES da lista,
                  com uma frase dizendo que são BUSCAS nas lojas, não produtos encontrados. */}
              {data.shortcutsFirst && (data.mercadolivreSearch || data.amazonSearch || data.aliexpressSearch) && (
                <p className="mb-3 text-sm muted" role="note">{dict.search.shortcutsLead}</p>
              )}
              {data.shortcutsFirst && data.mercadolivreSearch && (
                <div className="mb-4">
                  <MercadoLivreSearchBanner match={data.mercadolivreSearch} />
                </div>
              )}
              {data.amazonSearch && <AmazonSearchBanner match={data.amazonSearch} />}
              {data.shortcutsFirst && data.aliexpressSearch && (
                <div className="mb-4">
                  <AliExpressSearchBanner match={data.aliexpressSearch} />
                </div>
              )}

              <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
                <span className="muted">{dict.search.understood}</span>
                {data.intent.category && <span className="chip rounded-full px-2.5 py-1">{data.intent.category}</span>}
                {data.intent.brand && <span className="chip rounded-full px-2.5 py-1">{data.intent.brand}</span>}
                {data.intent.priceMax && <span className="chip rounded-full px-2.5 py-1">até R$ {data.intent.priceMax}</span>}
                {data.intent.keywords.slice(0, 4).map((k) => (
                  <span key={k} className="chip rounded-full px-2.5 py-1">
                    {k}
                  </span>
                ))}
                <span className="ml-auto muted">
                  {dict.search.storesCount(activeConnectors)} · {data.usedLlm ? dict.search.aiOn : dict.search.aiSmartMode}
                </span>
              </div>

              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">{dict.search.resultsCount(results.length)}</h2>
                <div role="group" aria-label="Ordenar resultados" className="flex gap-1 overflow-x-auto rounded-xl hairline p-1 text-xs backdrop-blur">
                  {(Object.keys(SORT_LABELS) as SortStrategy[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => onSortChange(s)}
                      className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors ${
                        sort === s ? "bg-accent text-white" : "muted hover:text-[color:var(--text)]"
                      }`}
                    >
                      {SORT_LABELS[s]}
                    </button>
                  ))}
                </div>
              </div>

              {results.length === 0 ? (
                <div className="surface rounded-3xl p-12 text-center">
                  <p className="text-3xl">🔍</p>
                  <p className="mt-2 muted">
                    {data.visionBlockedReason === "low_confidence" || data.visionBlockedReason === "insufficient_detail"
                      ? data.visionMessage || dict.search.noResultsVision
                      : dict.search.noResults}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {results.map((p, i) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      badge={badges.get(p.id)}
                      index={i}
                      isFavorite={Boolean(favorites[p.id])}
                      isComparing={compareIds.includes(p.id)}
                      onToggleFavorite={toggleFavorite}
                      onToggleCompare={toggleCompare}
                    />
                  ))}
                </div>
              )}
              {!data.shortcutsFirst && data.mercadolivreSearch && (
                <div className="mt-6">
                  <MercadoLivreSearchBanner match={data.mercadolivreSearch} />
                </div>
              )}
              {!data.shortcutsFirst && data.aliexpressSearch && (
                <div className="mt-6">
                  <AliExpressSearchBanner match={data.aliexpressSearch} />
                </div>
              )}
              </section>
              )}
            </div>
          )}
        </div>
        </div>
      )}
      </div>
      </main>

      {showFavorites && (
        <section className="surface mt-6 rounded-3xl p-5 animate-scale-in">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold tracking-tight">{dict.nav.favoritesTitle}</h2>
            <button onClick={() => setShowPassport(true)} className="text-xs font-semibold text-accent">
              {dict.search.priceRadarPassport}
            </button>
          </div>
          {favList.length === 0 ? (
            <p className="py-8 text-center text-sm muted">{dict.search.tapHeartToSave}</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {favList.map((p, i) => (
                <ProductCard
                  key={p.id}
                  product={p as ResultProduct}
                  index={i}
                  isFavorite
                  isComparing={compareIds.includes(p.id)}
                  onToggleFavorite={toggleFavorite}
                  onToggleCompare={toggleCompare}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {compareIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 animate-rise-in p-3">
          <div className="glass mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl px-4 py-3">
            <span className="text-sm font-medium">{dict.compare.selectedCount(compareIds.length)}</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setCompareIds([])} className="btn-ghost min-h-[44px] rounded-xl px-3 py-2 text-sm">
                {dict.compare.clear}
              </button>
              <button
                onClick={() => {
                  try { startComparison(compareIds); } catch { /* ignore */ }
                  setShowCompare(true);
                }}
                disabled={compareIds.length < 2}
                className="btn-primary min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-40"
              >
                {dict.compare.compareCta}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed inset-x-0 top-4 z-50 flex justify-center animate-rise-in" role="status" aria-live="polite">
          <div className="glass rounded-full px-4 py-2 text-sm">{toast}</div>
        </div>
      )}

      {showCompare && <CompareModal products={compareProducts} onClose={() => setShowCompare(false)} onRemove={toggleCompare} />}
      {showPassport && <PassportModal onClose={() => setShowPassport(false)} />}
      {showCamera && <LiveCamera onClose={() => setShowCamera(false)} onCapture={onCameraCapture} />}

      <SiteFooter />
      <Onboarding />
      <PwaInstallPrompt />
    </div>
  );
}
