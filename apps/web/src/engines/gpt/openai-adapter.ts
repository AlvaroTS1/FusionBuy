/**
 * GPT · OpenAI adapter (OpenAI multimodal)
 * Implementa a porta de LLM. Toda resposta e tratada como SUGESTAO, nunca decisao.
 * Se a API falhar, retornamos null e o sistema degrada para regras.
 */
import OpenAI from "openai";
import { config } from "@/kernel/config";
import { logger } from "@/kernel/logger";
import type { IntentHints, LlmPort } from "./llm-port";
import { emptyVisionAnalysis, type VisionAnalysis } from "@/engines/vision/analysis";

const log = logger.child("gpt");

const INTENT_SYSTEM = `Voce e um extrator de intencao de compra.
Receba o texto do usuario e devolva SOMENTE um JSON com o formato:
{"keywords":string[], "category":string|null, "brand":string|null, "priceMax":number|null, "attributes":{[k:string]:string}, "goal":string|null}
Nao invente produtos. Nao recomende. Nao explique. Apenas extraia. Valores monetarios em numero (reais).`;

// Objetivo 13: prompt de visao PROFISSIONAL — somente JSON, nunca conversa.
const VISION_SYSTEM = `Voce e um extrator VISUAL industrial de atributos de produto.
Analise a imagem e devolva SOMENTE um JSON valido, sem markdown, sem comentario e sem texto fora do JSON.
Formato EXATO:
{
  "category": string|null,
  "subcategory": string|null,
  "brand": string|null,
  "line": string|null,
  "model": string|null,
  "version": string|null,
  "storage": string|null,
  "color": string|null,
  "size": string|null,
  "material": string|null,
  "productType": string|null,
  "visibleText": string[],
  "logos": string[],
  "importantWords": string[],
  "confidence": number
}
Regras obrigatorias:
- Extraia somente o que estiver visivel, legivel ou fortemente identificavel.
- Logos na carcaça, tampa, lateral, controle, etiqueta ou embalagem contam como evidência visual válida de marca.
- Se nao souber, retorne null.
- NUNCA invente marca, linha, modelo, versao ou armazenamento.
- visibleText = texto legivel na imagem, sem frases inventadas.
- logos = logotipos reconhecidos.
- importantWords = palavras tecnicas relevantes e curtas, sem ruido, ex.: "nvme", "oled", "wireless", "144hz".
- category = categoria principal do produto, ex.: "notebook", "ssd", "console", "tenis", "monitor".
- subcategory = classificacao mais especifica quando clara, ex.: "ultrabook", "nvme", "gaming", "corporativo".
- line = familia comercial, ex.: "latitude", "playstation", "geforce rtx", "galaxy".
- model = identificador principal do modelo, ex.: "7400", "5070", "nv2", "16".
- version = variante complementar, ex.: "ti", "pro", "series x".
- storage = capacidade como aparece no produto, ex.: "1tb", "512gb", "128gb".
- productType = tipo comercial humano, ex.: "notebook corporativo", "console domestico", "placa de video".
- confidence = 0 a 1.
Exemplos de saida correta:
- Dell Latitude 7400 -> {"category":"notebook","subcategory":"corporativo","brand":"dell","line":"latitude","model":"7400","version":null,"storage":null,"color":"preto","size":null,"material":null,"productType":"notebook corporativo","visibleText":["latitude","7400"],"logos":["dell"],"importantWords":[],"confidence":0.99}
- Xbox Series X -> {"category":"console","subcategory":"gaming","brand":"microsoft","line":"xbox","model":"series x","version":null,"storage":null,"color":"preto","size":null,"material":null,"productType":"console domestico","visibleText":["xbox"],"logos":["xbox"],"importantWords":[],"confidence":0.99}
- Kingston NV2 1TB -> {"category":"ssd","subcategory":"nvme","brand":"kingston","line":null,"model":"nv2","version":null,"storage":"1tb","color":null,"size":null,"material":null,"productType":"ssd nvme","visibleText":["kingston","nv2","1tb"],"logos":["kingston"],"importantWords":["nvme"],"confidence":0.99}
- RTX 5070 Ti -> {"category":"placa de video","subcategory":"gpu","brand":"nvidia","line":"geforce rtx","model":"5070","version":"ti","storage":null,"color":null,"size":null,"material":null,"productType":"placa de video","visibleText":["rtx","5070","ti"],"logos":["nvidia"],"importantWords":[],"confidence":0.99}
Se a imagem estiver vazia, ilegivel, escura, desfocada, sem produto ou ambigua, devolva null nos campos e confidence baixo.
NUNCA explique nada.`;

export function createOpenAiLlm(): LlmPort {
  const client = new OpenAI({ apiKey: config.llm.apiKey });
  const model = config.llm.model;

  return {
    available: true,

    async interpret(text: string): Promise<IntentHints | null> {
      try {
        const res = await client.chat.completions.create({
          model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: INTENT_SYSTEM },
            { role: "user", content: text },
          ],
        });
        const raw = res.choices[0]?.message?.content;
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return {
          keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String) : [],
          category: parsed.category ?? null,
          brand: parsed.brand ?? null,
          priceMax: typeof parsed.priceMax === "number" ? parsed.priceMax : null,
          attributes: typeof parsed.attributes === "object" && parsed.attributes ? parsed.attributes : {},
          goal: parsed.goal ?? null,
        };
      } catch (err) {
        log.warn("interpret failed, falling back to rules", { err: String(err) });
        return null;
      }
    },

    async analyzeImage(imageBase64: string, mime: string): Promise<VisionAnalysis | null> {
      try {
        const res = await client.chat.completions.create({
          model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: VISION_SYSTEM },
            {
              role: "user",
              content: [
                { type: "text", text: "Analise a imagem anexada e devolva somente o JSON." },
                { type: "image_url", image_url: { url: `data:${mime};base64,${imageBase64}`, detail: "high" } },
              ],
            },
          ],
        });
        const raw = res.choices[0]?.message?.content;
        if (!raw) return null;
        const p = JSON.parse(raw);
        const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
        const str = (v: unknown): string | null => {
          if (typeof v !== "string") return null;
          const clean = v.trim();
          return clean ? clean : null;
        };
        const analysis = {
          ...emptyVisionAnalysis(),
          category: str(p.category),
          subcategory: str(p.subcategory),
          brand: str(p.brand),
          line: str(p.line),
          model: str(p.model),
          version: str(p.version),
          storage: str(p.storage),
          color: str(p.color),
          size: str(p.size),
          material: str(p.material),
          productType: str(p.productType),
          visibleText: arr(p.visibleText),
          logos: arr(p.logos),
          importantWords: arr(p.importantWords),
          confidence: typeof p.confidence === "number" ? Math.max(0, Math.min(1, p.confidence)) : 0,
        };
        return analysis;
      } catch (err) {
        log.warn("analyzeImage failed", { err: String(err) });
        return null;
      }
    },

    async summarize(prompt: string): Promise<string | null> {
      try {
        const res = await client.chat.completions.create({
          model,
          temperature: 0.3,
          messages: [
            {
              role: "system",
              content:
                "Voce resume resultados de compra de forma curta, util e honesta, em portugues. Nao invente dados. Nao decida pelo usuario; apenas resuma o que foi encontrado.",
            },
            { role: "user", content: prompt },
          ],
        });
        return res.choices[0]?.message?.content?.trim() || null;
      } catch (err) {
        log.warn("summarize failed", { err: String(err) });
        return null;
      }
    },
  };
}
