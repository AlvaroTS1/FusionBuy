/**
 * Vision Layer · Contratos (Sprint 11, Fase 8)
 * APENAS arquitetura — preparação para Realidade Aumentada / computação espacial.
 * Sem Three.js, sem WebGL, sem Canvas. A câmera entrega frames; nada mais.
 * O processamento real (detecção) será um adapter futuro que implemente VisionPort.
 */

export interface BoundingBox {
  x: number; // 0..1 (relativo ao frame)
  y: number;
  width: number;
  height: number;
}

export interface DetectedObject {
  label: string;
  confidence: number; // 0..1
  box: BoundingBox;
  attributes?: Record<string, string>;
}

export interface VisionFrame {
  /** Imagem do frame em data URL (base64) — o único acoplamento com a câmera. */
  dataUrl: string;
  width: number;
  height: number;
  capturedAt: string; // ISO
  facing: "user" | "environment";
}

export interface VisionResult {
  frameId: string;
  objects: DetectedObject[];
  /** Palavras-chave sugeridas a partir da cena (para alimentar o Query Engine). */
  keywords: string[];
  processedAt: string;
}

/** Porta de visão — implementável por um serviço/modelo no futuro. */
export interface VisionPort {
  readonly available: boolean;
  analyze(frame: VisionFrame): Promise<VisionResult>;
}
