/**
 * Analytics · Eventos tipados (Sprint 11, Fase 12)
 * Contrato de eventos desacoplado. Preparado para métricas futuras.
 */
export type AnalyticsEvent =
  | { type: "SearchPerformed"; query: string; source: "text" | "image" | "camera"; results: number }
  | { type: "ProductViewed"; productId: string }
  | { type: "FavoriteAdded"; productId: string }
  | { type: "FavoriteRemoved"; productId: string }
  | { type: "ComparisonStarted"; productIds: string[] }
  | { type: "ComparisonFinished"; productIds: string[] }
  | { type: "CameraSearch"; ok: boolean }
  | { type: "HistoryOpened" }
  | { type: "CollectionCreated"; name: string }
  | { type: "Login"; method: "google" | "email" | "apple" | "guest" }
  | { type: "Signup"; method: "google" | "email" | "apple" };

export interface RecordedEvent {
  event: AnalyticsEvent;
  at: string; // ISO
}
