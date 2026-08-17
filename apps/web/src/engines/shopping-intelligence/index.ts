export { SMART_FILTERS, applySmartFilters, preferredBrandOption } from "./smart-filters";
export { computeTrustBadges } from "./trust-badges";
export { detectInconsistencies, excludeInconsistent, hasExclusionWorthyFlag } from "./consistency-detector";
export { evaluateQuality } from "./quality-gate";
export { buildTrustChecklist, explainComparison } from "./explanation";
export { buildRecommendationAudit } from "./audit-panel";
export { isComplexQuery } from "./complex-query";
export { mergeStructuredHints } from "./structured-enrichment";
export type {
  SmartFilterOption,
  SmartFilterQuestion,
  TrustBadge,
  TrustBadgeId,
  InconsistencyFlag,
  InconsistencyReason,
  TrustChecklistItem,
  RecommendationAudit,
  PerformanceTimings,
  MarketplaceSummary,
  StructuredEnrichment,
} from "./types";
export type { QualityVerdict } from "./quality-gate";
export type { ComparisonExplanation } from "./explanation";
