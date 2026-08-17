# Debug Session: camera-vision-pipeline

Status: OPEN

## Scope
- Audit the existing camera pipeline end-to-end.
- Do not add new architecture or replace existing engines.
- Fix only the point where image understanding breaks.

## Initial Hypotheses
1. Frontend capture works, but the image is not actually sent to the backend.
2. Backend receives the request, but does not forward the real image to OpenAI.
3. OpenAI returns structured output, but the result is ignored and a placeholder query is used instead.
4. The model call sends only text like "product in image" rather than image content.
5. The active route is legacy or dead code, so the real vision path is never executed.

## Evidence Log
- Frontend captures camera frames in `apps/web/src/components/LiveCamera.tsx` and sends `{ base64, mime }` to `SearchApp`.
- `SearchApp` posts `imageBase64` and `imageMime` to `/api/search`, but it also injects placeholder text:
  - `"produto na imagem"`
  - `"produto na câmera"`
- `/api/search` currently validates `text` with `z.string().min(1)`, which forces the frontend to fabricate text for image-only requests.
- `/api/decision` also validates `text` with `z.string().min(1)` and is called in parallel from the client before `/api/search` derives `effectiveQuery` from vision.
- Local environment has no `OPENAI_API_KEY`; MCP `get_llm_config` reports `openai` as unconfigured.
- Runtime proof on `http://localhost:3001/api/search` with image payload returns:
  - `usedLlm: false`
  - `vision: null`
  - `visionUnavailable: true`
  - `effectiveQuery: ""` when placeholder is exactly `"produto na câmera"`

## Confirmed Issues
1. Image-only requests are not first-class in the API contract.
2. Placeholder text is still active in the frontend camera flow.
3. Decision flow can diverge from search flow for camera requests.
4. Vision cannot execute locally because OpenAI is not configured.

## Fix Log
- `/api/search` now accepts image-only requests; `text` is optional and validated with `text || image`.
- Removed active placeholder queries from the frontend camera flow.
- Search and Decision are now aligned through `effectiveQuery` returned by `/api/search`.
- Added confidence gate: camera search is blocked below `0.70` with explicit user messaging.
- Canonical query is now deterministic: `brand + model + category`.
- Removed residual placeholder wording from the OpenAI image prompt.

## Verification
- Runtime request to `/api/search` with `{ text: "", imageBase64, imageMime }` succeeds and returns `visionBlockedReason: "no_model"` in this environment.
- Focused test script `apps/web/scripts/camera-pipeline.test.ts` passes (`4/4`).
- `npm run typecheck` passes.
- `npm run build` passes.
- Remote Vercel verification on `https://fusionbuy.atssistemas.ia.br`:
  - `text: ""` + image returns `422 VALIDATION_ERROR` with message `Descreva o que voce procura.`
  - Legacy camera payload still works and proves OpenAI vision is active:
    - PS5 image -> `usedLlm: true`, `effectiveQuery: "sony playstation 5 console"`, `vision.brand: "sony"`, `vision.model: "playstation 5"`, `confidence: 0.9`
    - Xbox image -> `usedLlm: true`, `effectiveQuery: "xbox series x console"`, `vision.brand: "xbox"`, `vision.model: "series x"`, `confidence: 0.9`
    - Dell Latitude 7400 image -> `usedLlm: true`, `effectiveQuery: "notebook"`, `vision.category: "notebook"`, `confidence: 0.8`
