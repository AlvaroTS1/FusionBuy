/**
 * Vision Layer · NullVisionPort
 * Adapter neutro: entrega um VisionResult vazio de forma determinística.
 * Hoje a câmera manda o frame direto ao pipeline de imagem existente; este port
 * fica pronto para receber um modelo de detecção real no futuro (AR).
 */
import type { VisionFrame, VisionPort, VisionResult } from "./types";

export const nullVision: VisionPort = {
  available: false,
  async analyze(frame: VisionFrame): Promise<VisionResult> {
    return {
      frameId: `frame-${Date.parse(frame.capturedAt) || 0}`,
      objects: [],
      keywords: [],
      processedAt: new Date().toISOString(),
    };
  },
};
