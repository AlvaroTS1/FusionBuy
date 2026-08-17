/**
 * Fusion Commerce Link Engine™ · Providers (barrel)
 */
import type { LinkProvider } from "../types";
import { LINK_PROVIDER_CATALOG } from "./provider-catalog";
import { GenericLinkProvider } from "./generic-provider";

/** Constrói os 18 provedores preparados a partir do catálogo declarativo. */
export function buildAllProviders(): LinkProvider[] {
  return LINK_PROVIDER_CATALOG.map((spec) => new GenericLinkProvider(spec));
}

export { LINK_PROVIDER_CATALOG, specById } from "./provider-catalog";
export type { LinkProviderSpec, ProviderKind, DomainMatch } from "./provider-catalog";
export { GenericLinkProvider } from "./generic-provider";
