/**
 * Awin (barrel) — Sprint 15
 */
export { AwinApiClient, type FeedResult } from "./client";
export { AwinConnector } from "./awin-connector";
export { AwinLinkProvider } from "./awin-link-provider";
export { normalizeAwinProduct, normalizeAwinFeed, parseAwinPrice } from "./normalizer";
export { parseAwinFeedJsonl } from "./feed-parser";
export { awinConfig } from "./config";
export * from "./types";
