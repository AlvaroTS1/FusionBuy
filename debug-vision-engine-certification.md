# Debug Session: vision-engine-certification

Status: OPEN

## Scope
- Certificar o Vision Engine do Fusion Buy em padrão de produção.
- Auditar o pipeline completo da câmera em código e em produção.
- Corrigir somente gargalos, perdas, duplicações, placeholders e comportamento enganoso.
- Não criar arquitetura nova, motores novos, wrappers ou pipelines paralelos.

## Initial Hypotheses
1. O prompt/schema atual não extrai linha, versão, armazenamento e tipo de produto com granularidade suficiente.
2. A perda de `Dell Latitude 7400` para `notebook` acontece entre a resposta do Vision e a `effectiveQuery`.
3. O deploy de produção ainda usa partes do fluxo antigo, incluindo contrato obrigatório de `text`.
4. A `Decision Engine` pode receber uma query divergente da `effectiveQuery` em caminhos reais.
5. Ainda existem placeholders, duplicações ou chamadas duplas contaminando o pipeline de câmera.

## Evidence Log
- Code map confirms active call graph:
  - `LiveCamera.capture()` -> `SearchApp.runSearch()` -> `POST /api/search` -> `DiscoveryService.discover()` -> `llm.analyzeImage()` -> `toCanonicalQuery()` -> `IntentEngine.detect()` -> `SearchEngine.search()` -> `rank()`
  - `SearchApp` then calls `POST /api/decision` with `effectiveQuery`.
- Production evidence on `https://fusionbuy.atssistemas.ia.br/api/search`:
  - Image-only request still returns `422 VALIDATION_ERROR`, proving deploy is behind local route fix.
  - PS5 image with legacy payload returns `usedLlm: true`, `effectiveQuery: "sony playstation 5 console"`, `vision.brand: "sony"`, `vision.model: "playstation 5"`, `confidence: 0.9`.
  - Xbox image with legacy payload returns `usedLlm: true`, `effectiveQuery: "xbox series x console"`, `vision.brand: "xbox"`, `vision.model: "series x"`, `confidence: 0.9`.
  - Dell Latitude 7400 image with legacy payload returns:
    - `vision.category: "notebook"`
    - `vision.brand: null`
    - `vision.model: null`
    - `vision.text: []`
    - `vision.logos: []`
    - `confidence: 0.8`
    - `effectiveQuery: "notebook"`
- Root cause for Dell loss is upstream of search/ranking:
  - `openai-adapter.ts` only asks for `category`, `brand`, `model`, `colors`, `text`, `logos`, `confidence`.
  - `analysis.ts` only preserves `brand + model + category` in canonical query.
  - `discovery-service.ts` assigns `effectiveText = canonical`, so once `brand/model` are null, the query collapses to `notebook`.

## Fix Log
- None yet.

## Verification
- Pending.
