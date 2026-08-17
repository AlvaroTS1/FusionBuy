let passed = 0;
let failed = 0;

function check(name: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  PASS · ${name}`);
  } else {
    failed++;
    console.log(`  FAIL · ${name}`);
  }
}

function baseIntent(text: string) {
  return {
    rawText: text,
    keywords: [],
    category: null,
    brand: null,
    priceMax: null,
    priceMin: null,
    attributes: {},
    goal: null,
    confidence: 0.4,
    source: "rules" as const,
    model: null,
    color: null,
    gender: null,
    sport: null,
    use: null,
    features: [],
    restrictions: [],
  };
}

function makeVision(overrides: Record<string, unknown>) {
  return {
    category: null,
    subcategory: null,
    brand: null,
    line: null,
    model: null,
    version: null,
    storage: null,
    color: null,
    size: null,
    material: null,
    productType: null,
    visibleText: [],
    logos: [],
    importantWords: [],
    confidence: 0,
    ...overrides,
  };
}

async function run() {
  process.env.OPENAI_API_KEY = "test-key";
  process.env.FEATURE_VISION = "on";
  process.env.FEATURE_LLM = "off";

  const [{ DiscoveryService }, { toCanonicalQuery }] = await Promise.all([
    import("../src/services/discovery-service"),
    import("../src/engines/vision/analysis"),
  ]);

  console.log("\n[1] Query canônica determinística");
  const canonical = toCanonicalQuery(
    makeVision({
      category: "notebook",
      brand: "Dell",
      line: "Latitude",
      model: "7400",
      visibleText: ["Dell", "Latitude", "7400"],
      logos: ["dell"],
      confidence: 0.98,
    }),
  );
  check("dell latitude 7400 vira query perfeita", canonical === "dell latitude 7400 notebook");

  const ssdCanonical = toCanonicalQuery(
    makeVision({
      category: "ssd",
      subcategory: "nvme",
      brand: "Kingston",
      model: "NV2",
      storage: "1TB",
      importantWords: ["nvme"],
      confidence: 0.99,
    }),
  );
  check("kingston nv2 1tb nvme ssd fica determinístico", ssdCanonical === "kingston nv2 1tb nvme ssd");

  const gpuCanonical = toCanonicalQuery(
    makeVision({
      category: "placa de video",
      subcategory: "gpu",
      brand: "NVIDIA",
      line: "GeForce RTX",
      model: "5070",
      version: "Ti",
      confidence: 0.99,
    }),
  );
  check("gpu não duplica categoria genérica", gpuCanonical === "nvidia geforce rtx 5070 ti");

  console.log("\n[2] Confidence gate");
  const intent = { detect: async ({ text }: { text: string }) => baseIntent(text) } as any;
  const search = { search: async () => [] } as any;

  const lowConfidenceLlm = {
    available: true,
    interpret: async () => null,
    summarize: async () => null,
    analyzeImage: async () =>
      makeVision({
        category: "notebook",
        brand: "Dell",
        line: "Latitude",
        model: "7400",
        confidence: 0.69,
      }),
  } as any;

  const lowConfidenceResult = await new DiscoveryService(intent, search, lowConfidenceLlm).discover({
    text: "",
    imageBase64: "dGVzdA==",
    imageMime: "image/jpeg",
  });

  check("confidence < 0.70 não pesquisa", lowConfidenceResult.effectiveQuery === "" && lowConfidenceResult.results.length === 0);
  check("confidence < 0.70 retorna bloqueio explícito", lowConfidenceResult.visionBlockedReason === "low_confidence");

  const strongVisionLlm = {
    available: true,
    interpret: async () => null,
    summarize: async () => null,
    analyzeImage: async () =>
      makeVision({
        category: "notebook",
        brand: "Dell",
        line: "Latitude",
        model: "7400",
        confidence: 0.98,
      }),
  } as any;

  const strongVisionResult = await new DiscoveryService(intent, search, strongVisionLlm).discover({
    text: "",
    imageBase64: "dGVzdA==",
    imageMime: "image/jpeg",
  });

  check("confidence >= 0.70 monta query canônica", strongVisionResult.effectiveQuery === "dell latitude 7400 notebook");

  const weakIdentityLlm = {
    available: true,
    interpret: async () => null,
    summarize: async () => null,
    analyzeImage: async () =>
      makeVision({
        category: "notebook",
        confidence: 0.9,
      }),
  } as any;

  const weakIdentityResult = await new DiscoveryService(intent, search, weakIdentityLlm).discover({
    text: "",
    imageBase64: "dGVzdA==",
    imageMime: "image/jpeg",
  });

  check("imagem genérica sem identidade não pesquisa", weakIdentityResult.effectiveQuery === "" && weakIdentityResult.results.length === 0);
  check("imagem genérica retorna bloqueio honesto", weakIdentityResult.visionBlockedReason === "insufficient_detail");

  console.log("\n[3] Normalização mínima para console principal");
  let normalizedIntentText = "";
  const queryIntent = {
    detect: async ({ text }: { text: string }) => {
      normalizedIntentText = text;
      return baseIntent(text);
    },
  } as any;
  const querySearch = { search: async () => [] } as any;
  const noVisionLlm = {
    available: false,
    interpret: async () => null,
    summarize: async () => null,
    analyzeImage: async () => null,
  } as any;

  const normalizedResult = await new DiscoveryService(queryIntent, querySearch, noVisionLlm).discover({
    text: "playstation 5",
  });
  check("playstation 5 vira playstation 5 console antes da busca", normalizedIntentText === "playstation 5 console");
  check("effectiveQuery reflete normalização comercial", normalizedResult.effectiveQuery === "playstation 5 console");

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
