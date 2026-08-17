/**
 * Server Link Engine (Sprint 13, wiring atualizado no Sprint 15)
 * Instância server-side única do LinkResolver, para a rota de health monitor
 * e para o PurchaseLinkService.
 *
 * Composição (Clean Architecture): este arquivo é a camada NEUTRA que conecta
 * o Link Engine a um provider real do Connectors (Awin) sem que NENHUM dos
 * dois motores importe o outro diretamente — o Link Engine (resolver.ts,
 * registry.ts, providers/*) permanece inalterado e desacoplado; o Connectors
 * (awin/*) só depende do CONTRATO público LinkProvider, nunca do motor em si.
 * Se AWIN_OAUTH_TOKEN/AWIN_PUBLISHER_ID não existirem, o provider genérico do
 * catálogo (Sprint 13) continua no lugar — nenhuma regressão.
 */
import { LinkResolver } from "@/engines/link-engine/resolver";
import { ProviderRegistry } from "@/engines/link-engine/registry";
import { buildAllProviders } from "@/engines/link-engine/providers";
import type { LinkProvider } from "@/engines/link-engine/types";
import { AwinLinkProvider, awinConfig } from "@/engines/connectors/awin";

function buildProviders(): LinkProvider[] {
  const generic = buildAllProviders();
  if (!awinConfig.hasCredentials) return generic; // sem credencial -> mantém o genérico (Sprint 13)
  const awin = new AwinLinkProvider();
  return generic.map((p) => (p.id === "awin" ? awin : p));
}

const g = globalThis as unknown as { __fusionLinkResolver?: LinkResolver };
export const serverLinkResolver: LinkResolver = g.__fusionLinkResolver ?? new LinkResolver(new ProviderRegistry(buildProviders()));
if (!g.__fusionLinkResolver) g.__fusionLinkResolver = serverLinkResolver;
