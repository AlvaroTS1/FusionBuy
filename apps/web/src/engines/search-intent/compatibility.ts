/**
 * Search Intent — Compatibility (Reconstrução do núcleo de busca)
 * Especificação formal e testável da regra central desta reconstrução:
 * SearchIntent x ProductProfile -> compatível ou não.
 *
 * Esta função é a ESPECIFICAÇÃO da regra (testada por camada, isolada de
 * retrieval/ranking/SQL). A instância de produção da mesma regra vive em
 * `evaluateProductIntent` (product-intent-filter.ts), que reaproveita os
 * sinais (`wantsAccessory`, `globalAccessoryHit`, `candidateType`) já
 * calculados durante a avaliação de tipo — em vez de recalcular o profile
 * por produto e chamar esta função à parte, o que dobraria o custo por
 * candidato. As duas implementações são mantidas em paridade pelos mesmos
 * testes de aceitação (scripts/search-intent.test.ts +
 * scripts/search-acceptance.test.ts).
 *
 * Regra de ouro (ausência ≠ contradição): `role: "unknown"` de QUALQUER
 * lado nunca produz rejeição sozinho — só evidência POSITIVA de papel
 * incompatível rejeita.
 */
import type { ProductProfile, SearchIntent } from "./types";

export interface CompatibilityResult {
  compatible: boolean;
  reason: string;
}

export function evaluateCompatibility(intent: SearchIntent, profile: ProductProfile): CompatibilityResult {
  if (intent.role === "accessory") {
    if (profile.role === "accessory") {
      return { compatible: true, reason: `acessório compatível (${profile.roleEvidence ?? "evidência de título"})` };
    }
    if (profile.role === "unknown") {
      // Sem evidência de papel no candidato: não prova que É o acessório,
      // mas também não prova que NÃO é — ausência não é contradição. A
      // decisão final de manter/descartar cabe ao matching de tipo (fora
      // deste módulo), não a este contrato de role sozinho.
      return { compatible: true, reason: "papel do candidato desconhecido; ausência de evidência não é contradição" };
    }
    // primary_product, packaging, media, toy: papel POSITIVO e diferente do
    // acessório pedido — o usuário pediu "capa para iphone", isto é um
    // iPhone de verdade (ou um livro, ou uma miniatura) — não serve.
    return { compatible: false, reason: `candidato tem papel "${profile.role}", mas a busca pediu um acessório` };
  }

  // intent.role === "primary_product" (produto principal, sem estrutura
  // relacional "X para Y" na consulta).
  if (profile.role === "accessory" || profile.role === "packaging" || profile.role === "media" || profile.role === "toy") {
    return { compatible: false, reason: `candidato tem papel "${profile.role}", mas a busca pediu o produto principal` };
  }

  return { compatible: true, reason: "sem evidência de papel secundário incompatível" };
}
