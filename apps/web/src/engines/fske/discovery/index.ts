/**
 * FSKE · Discovery (Fusion Discovery Experience)
 * Transforma um FskeResult num painel de refinamento clicável — a UI só
 * pergunta "quais opções existem?"; toda a decisão de QUANDO mostrar e O QUE
 * mostrar mora aqui, nunca no componente React.
 *
 * Árvore de decisão (só olha os campos que o FskeResult já resolveu):
 *   1) família + linha específica       -> já é preciso, SEM painel
 *   2) família sem linha, tem linhas    -> painel de LINHAS ("Galaxy S/A/FE/Fold/Flip")
 *   3) família sem linha, sem linhas    -> já é específico o bastante (ex.: "Galaxy Buds"), SEM painel
 *   4) marca sem categoria/família      -> painel de FAMÍLIAS/CATEGORIAS da marca ("Samsung" solto)
 *   5) marca COM categoria já resolvida -> específico o bastante (ex.: "Monitor Samsung"), SEM painel
 *   6) categoria sem marca              -> painel de MARCAS que fazem essa categoria ("Notebook", "SSD")
 *   7) nada resolvido                   -> SEM painel
 */
import { allBrands, allFamilies, getBrand, getCategory, getFamily } from "../knowledge";
import type { BrandId, CategoryId, DiscoveryPanel, FamilyNode, FskeResult, RefinementOption } from "../types";

/** Só cosmético (o motor de busca já é case-insensitive): "galaxy buds" -> "Galaxy Buds". */
function titleCase(term: string): string {
  return term.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

/** Evita "Apple Apple Watch": só prefixa a marca se o termo ainda não a contém. */
function withBrandPrefix(brandLabel: string, term: string): string {
  const titled = titleCase(term);
  return titled.toLowerCase().startsWith(brandLabel.toLowerCase()) ? titled : `${brandLabel} ${titled}`;
}

function familyQuery(brandLabel: string, family: FamilyNode): string {
  return withBrandPrefix(brandLabel, family.terms[0] ?? family.label).trim();
}

/** Opções de refinamento de uma MARCA: uma por família de categoria única + uma por categoria ainda não coberta por família nenhuma. */
export function getBrandRefinements(brandId: BrandId): RefinementOption[] {
  const brand = getBrand(brandId);
  if (!brand) return [];

  const options: RefinementOption[] = [];
  const coveredCategories = new Set<CategoryId>();

  // Famílias de categoria única primeiro (Linha Branca — categoria em array — fica de fora daqui de propósito: ambígua demais pra virar UMA opção clicável).
  for (const family of allFamilies()) {
    if (family.brand !== brandId || typeof family.category !== "string") continue;
    options.push({ label: family.label, query: familyQuery(brand.label, family), icon: family.icon ?? getCategory(family.category)?.icon ?? null });
    coveredCategories.add(family.category);
  }

  // Categorias da marca sem família dedicada viram chip genérico da categoria.
  for (const categoryId of brand.categories) {
    if (coveredCategories.has(categoryId)) continue;
    const category = getCategory(categoryId);
    if (!category) continue;
    options.push({ label: category.label, query: withBrandPrefix(brand.label, category.terms[0] ?? category.label), icon: category.icon ?? null });
  }

  return options;
}

/** Opções de refinamento das LINHAS de uma família (ex.: Galaxy S/A/FE/Fold/Flip/Note). */
export function getFamilyLineRefinements(familyId: string): RefinementOption[] {
  const family = getFamily(familyId);
  if (!family?.lines) return [];
  const brand = getBrand(family.brand);
  const brandLabel = brand?.label ?? family.brand;
  const familyTerm = titleCase(family.terms[0] ?? family.label);
  return Object.values(family.lines).map((line) => ({
    label: line.label,
    query: `${brandLabel} ${familyTerm} ${titleCase(line.prefixes[0])}`.trim(),
    icon: family.icon ?? null,
  }));
}

/** Opções de refinamento por MARCA pra uma categoria sem marca definida (ex.: "Notebook" -> Dell/Lenovo/Acer/HP/Asus). */
export function getCategoryBrandRefinements(categoryId: CategoryId): RefinementOption[] {
  const category = getCategory(categoryId);
  if (!category) return [];
  const term = titleCase(category.terms[0] ?? category.label);
  return allBrands()
    .filter((b) => b.categories.includes(categoryId))
    .map((b) => ({ label: b.label, query: `${b.label} ${term}`.trim(), icon: category.icon ?? null }));
}

const MIN_OPTIONS_TO_SHOW = 2;

/** Decide (e monta) o painel de refinamento pra um FskeResult — ou null quando a busca já é específica. */
export function getDiscoveryPanel(fske: FskeResult): DiscoveryPanel | null {
  // 1/2/3) Família já resolvida.
  if (fske.family) {
    if (fske.line) return null; // já é preciso (ex.: "Galaxy S25 Ultra")
    const lineOptions = getFamilyLineRefinements(fske.family);
    if (lineOptions.length < MIN_OPTIONS_TO_SHOW) return null; // família sem linhas (ex.: "Galaxy Buds") — já é específico
    const family = getFamily(fske.family);
    return { kind: "family-line", subject: family?.label ?? fske.family, options: lineOptions };
  }

  // 4/5) Marca conhecida.
  if (fske.brand) {
    if (fske.category) return null; // já tem marca + categoria (ex.: "Monitor Samsung") — específico o bastante
    const brand = getBrand(fske.brand);
    const brandOptions = getBrandRefinements(fske.brand);
    if (brandOptions.length < MIN_OPTIONS_TO_SHOW) return null;
    return { kind: "brand", subject: brand?.label ?? fske.brand, options: brandOptions };
  }

  // 6) Categoria sem marca.
  if (fske.category) {
    const category = getCategory(fske.category);
    const categoryOptions = getCategoryBrandRefinements(fske.category);
    if (categoryOptions.length < MIN_OPTIONS_TO_SHOW) return null;
    return { kind: "category-brand", subject: category?.label ?? fske.category, options: categoryOptions };
  }

  // 7) Nada resolvido.
  return null;
}
