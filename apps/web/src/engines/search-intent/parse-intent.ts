/**
 * Search Intent — parser (Reconstrução do núcleo de busca)
 * Extrai a estrutura relacional "X para Y"/"X for Y"/"X compatível com Y"
 * da query — a mesma detecção que já existia implicitamente em
 * `wantsAccessoryOrBook`/`ACCESSORY_RE`, agora exposta como um contrato
 * formal e testável isoladamente (query -> SearchIntent), em vez de um
 * booleano solto.
 */
import { deaccentLower } from "@/engines/query/normalize";
import { unorderedPhraseMatch } from "@/engines/query/text-match";
import { GLOBAL_ACCESSORY_TERMS, ARTIFACT_ROLE_TERMS } from "@/engines/search-quality/product-intent-filter";
import type { ProductRole, SearchIntent } from "./types";

const COMPAT_SPLIT_RE = /\b(para|for|compat[ií]vel\s+com|compatible\s+with)\b/i;
const ROLE_WORDS = [...GLOBAL_ACCESSORY_TERMS, ...ARTIFACT_ROLE_TERMS];

function normalize(text: string): string {
  return deaccentLower(text).replace(/\s+/g, " ").trim();
}

/** O objeto pedido é um termo de papel-acessório/artefato conhecido (mesmas listas usadas no resto do motor). */
function isAccessoryRoleWord(text: string): string | null {
  const t = normalize(text);
  return ROLE_WORDS.find((term) => unorderedPhraseMatch(t, term)) ?? null;
}

export function parseSearchIntent(rawText: string): SearchIntent {
  const text = (rawText ?? "").trim();
  const match = text.match(COMPAT_SPLIT_RE);

  if (match && match.index != null) {
    const before = text.slice(0, match.index).trim();
    const after = text.slice(match.index + match[0].length).trim();
    if (before && after) {
      const accessoryHit = isAccessoryRoleWord(before);
      const role: ProductRole = accessoryHit ? "accessory" : "unknown";
      return { originalQuery: rawText, object: before, role, compatibilityTarget: after };
    }
  }

  return { originalQuery: rawText, object: text, role: "primary_product", compatibilityTarget: null };
}
