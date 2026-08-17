/**
 * FSKE · Families
 * Família = agrupamento real marca+linha de produto (ex.: "Samsung Galaxy",
 * "Nike Running"). Detecta a família pelo termo (ex.: "galaxy") e, se a
 * família tiver linhas (ex.: Galaxy S/A/FE/Fold/Flip/Note), detecta também
 * a linha específica por prefixo alfabético + dígitos (ex.: "S26", "A56") —
 * genérico o bastante pra qualquer família futura com o mesmo padrão de
 * nomenclatura, não é regra hardcoded só pra Samsung.
 */
import { allFamilies, getFamily } from "../knowledge";
import { normalizeText } from "../taxonomy";
import type { BrandId, CategoryId, DetectedLine, FamilyId } from "../types";

const familiesByTermLength = allFamilies()
  .flatMap((f) => f.terms.map((term) => ({ term, familyId: f.id })))
  .sort((a, b) => b.term.length - a.term.length);

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function detectFamily(text: string): FamilyId | null {
  const normalized = normalizeText(text);
  for (const { term, familyId } of familiesByTermLength) {
    const re = new RegExp(`(^|\\s)${escapeRe(term)}(\\s|$)`);
    if (re.test(normalized)) return familyId;
  }
  return null;
}

/** Detecta a linha (ex.: "s" de "Galaxy S26") dentro de uma família já identificada. */
export function detectLine(text: string, familyId: FamilyId): DetectedLine | null {
  const family = getFamily(familyId);
  if (!family?.lines) return null;
  const normalized = normalizeText(text);
  for (const [lineId, line] of Object.entries(family.lines)) {
    for (const prefix of line.prefixes) {
      const re = new RegExp(`\\b${escapeRe(prefix)}\\s?\\d{0,3}\\b`, "i");
      if (re.test(normalized)) return { family: familyId, line: lineId, label: line.label };
    }
  }
  return null;
}

/**
 * Fallback quando o texto tem marca + número de linha mas NÃO o nome da
 * família (ex.: "Samsung S25" — sem a palavra "Galaxy"). Varre só as
 * famílias DAQUELA marca com linhas definidas; genérico pra qualquer marca
 * futura com esse padrão de nomenclatura (linha-letra + dígitos), não é
 * regra hardcoded pro Galaxy.
 */
export function detectFamilyByBrandLine(text: string, brandId: BrandId): DetectedLine & { family: FamilyId } | null {
  for (const family of allFamilies()) {
    if (family.brand !== brandId || !family.lines) continue;
    const line = detectLine(text, family.id);
    if (line) return { ...line, family: family.id };
  }
  return null;
}

export function familyCategoryOf(familyId: FamilyId): CategoryId | CategoryId[] | null {
  return getFamily(familyId)?.category ?? null;
}

export function familyBrandOf(familyId: FamilyId): string | null {
  return getFamily(familyId)?.brand ?? null;
}

export function familyLabel(familyId: FamilyId): string | null {
  return getFamily(familyId)?.label ?? null;
}
