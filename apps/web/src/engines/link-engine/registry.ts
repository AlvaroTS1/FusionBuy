/**
 * Fusion Commerce Link Engine™ · Provider Registry (Sprint 13)
 * Reúne os provedores de resolução de link. Por padrão vem povoado com os 18
 * provedores preparados (cada um inerte até ganhar credenciais/domínios via
 * env) — assim o sistema funciona 100% mesmo sem nenhum programa de afiliados
 * ativo. Aceita uma lista customizada (injeção), útil para testes.
 */
import type { LinkProvider, ProviderHealth } from "./types";
import { buildAllProviders } from "./providers";

export class ProviderRegistry {
  private readonly providers: LinkProvider[];

  constructor(providers: LinkProvider[] = buildAllProviders()) {
    this.providers = providers;
  }

  all(): LinkProvider[] {
    return this.providers;
  }

  /** Primeiro provedor cujo domínio casa com a url (ordem determinística de cadastro). */
  findFor(url: string): LinkProvider | null {
    for (const p of this.providers) {
      if (p.supports(url)) return p;
    }
    return null;
  }

  health(): ProviderHealth[] {
    return this.providers.map((p) => p.health());
  }
}
