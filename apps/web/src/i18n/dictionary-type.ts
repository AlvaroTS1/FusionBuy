/**
 * Internacionalização · Dicionário único (fonte única de verdade da interface).
 * Cada idioma (./dictionaries/{locale}.ts) implementa exatamente esta forma —
 * o TypeScript recusa o build se faltar ou sobrar uma chave em qualquer
 * idioma. Chaves que dependem de quantidade são funções (pluralização real
 * por idioma, nunca um "(s)" genérico colado no template).
 */
export interface Dictionary {
  meta: {
    title: string;
    description: string;
  };
  legal: {
    affiliateNotice: string;
    terms: string;
    privacy: string;
  };
  common: {
    buy: string;
    compare: string;
    comparing: string;
    close: string;
    cancel: string;
    remove: string;
    back: string;
    tryAgain: string;
    linkUnavailable: string;
    officialStore: string;
    loading: string;
    skipToContent: string;
  };
  nav: {
    dashboard: string;
    favorites: (n: number) => string;
    favoritesTitle: string;
    passport: string;
    passportActive: string;
    backToHome: string;
  };
  home: {
    titleLine1: string;
    titleHighlight: string;
    subtitle: string;
    searchPlaceholder: string;
    suggestions: string[];
    uploadPhoto: string;
    searchByCamera: string;
    voiceSearch: string;
    voiceListening: string;
    submit: string;
  };
  search: {
    searchAgainPlaceholder: string;
    sortRelevance: string;
    sortPriceAsc: string;
    sortRating: string;
    sortPopularity: string;
    resultsCount: (n: number) => string;
    noResults: string;
    noResultsVision: string;
    understood: string;
    /** Acima dos atalhos de loja quando eles vêm ANTES da lista: são buscas, não produtos. */
    shortcutsLead: string;
    storesCount: (n: number) => string;
    aiOn: string;
    aiSmartMode: string;
    expertAnalysis: string;
    visionRecognized: string;
    viewFullAnalysis: string;
    amazonOfficialTitle: string;
    amazonOfficialText: string;
    amazonOfficialCta: string;
    photoReady: string;
    removePhoto: string;
    errorGeneric: string;
    tapHeartToSave: string;
    priceRadarPassport: string;
  };
  compare: {
    title: string;
    subtitle: string;
    selectedCount: (n: number) => string;
    clear: string;
    compareCta: string;
    cheapest: string;
    bestRated: string;
    best: string;
    premium: string;
    biggestSavings: string;
    pros: string;
    cons: string;
    whyRecommended: string;
    none: string;
    lowestPriceInGroup: string;
    mostExpensiveInGroup: string;
    bestRatedInGroup: string;
    freeShipping: string;
    installments: (n: string) => string;
    fewReviews: string;
    removeFromCompare: (title: string) => string;
  };
  /** Integridade de preço (engines/price-integrity). */
  price: {
    mayChange: (conditions: string) => string;
    finalAtStore: string;
    stale: string;
    promoEnded: string;
    /** Preço convertido de moeda estrangeira (eBay EUA): nunca é preço final no Brasil. */
    convertedForeign: string;
    conditions: Record<"loyalty_level" | "login" | "coupon" | "payment_method" | "region" | "channel" | "quantity" | "time_window", string>;
    sameProduct: (basis: string) => string;
    differentProduct: (diffs: string) => string;
    unconfirmedProduct: string;
    conditionalPrice: string;
    stalePrice: string;
    fields: Record<string, string>;
  };
  passport: {
    badge: string;
    activeTitle: string;
    activeSubtitle: string;
    continue: string;
    pitchTitle: string;
    monthly: string;
    yearly: string;
    perMonth: string;
    perYear: string;
    seeAtCheckout: string;
    equivalentPerMonth: (v: string) => string;
    subscribeCta: (price: string, period: string) => string;
    subscribeGeneric: string;
    subscribeLoading: string;
    securePayment: string;
    notNow: string;
    unavailable: string;
    briefingTitle: string;
    perks: string[];
  };
  decision: {
    aiRecommendation: string;
    myChoice: string;
    confidence: string;
    productsAnalyzed: string;
    consideredCount: string;
    discardedCount: string;
    timeSaved: (min: number) => string;
    timeSavedLabel: string;
    timeSavedHint: (n: number) => string;
    whyNotOthers: string;
    whyWon: string;
    noneDiscarded: string;
    confidenceHigh: string;
    confidenceGood: string;
    confidenceMedium: string;
    confidenceModerate: string;
    viewOffer: string;
    noOffer: string;
    hide: string;
    viewAllOffers: (n: number) => string;
    buyThisChoice: string;
    productsFound: string;
    duplicates: string;
    duplicatesHint: string;
    excludedInconsistent: string;
    unavailable: string;
    decisionTiming: (totalMs: number, intentMs: number | null, searchMs: number | null) => string;
    winningStore: (store: string) => string;
  };
  camera: {
    title: string;
    aimAtProduct: string;
    permissionDenied: string;
    noCamera: string;
    notSupported: string;
    genericError: string;
    stillUsePhoto: string;
    capture: string;
    switchCamera: string;
    zoomIn: string;
    zoomOut: string;
    flash: string;
  };
  auth: {
    loginTitle: string;
    username: string;
    password: string;
    submit: string;
    rememberMe: string;
    invalidCredentials: string;
  };
  settings: {
    title: string;
    language: string;
    account: string;
    exportData: string;
    deleteData: string;
  };
  errors: {
    networkError: string;
    unexpectedError: string;
  };
  loading: {
    steps: string[];
    announcement: string;
  };
  languageSelector: {
    label: string;
  };
  advisor: {
    checklistTitle: string;
    highlightFound: (label: string, n: number) => string;
    aiTitle: string;
    aiLoading: string;
  };
  /** Fusion Discovery Experience (FSKE) — painel de refinamento guiado. */
  discovery: {
    /** "O que você procura da {marca}?" */
    brandPrompt: (subject: string) => string;
    /** "Qual linha de {família} você procura?" */
    familyLinePrompt: (subject: string) => string;
    /** "De qual marca você procura {categoria}?" */
    categoryBrandPrompt: (subject: string) => string;
    /** Discovery Panel V2 — refinamento real com estado. */
    activeFiltersLabel: string;
    clearFilters: string;
    priceLabel: string;
    removeFilter: (label: string) => string;
  };
}
