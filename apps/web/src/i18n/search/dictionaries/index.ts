import type { SearchDictionary } from "../types";
import en from "./en";
import es from "./es";
import fr from "./fr";
import it from "./it";
import de from "./de";

/** Português nunca entra aqui — é o próprio idioma canônico, nada a traduzir. */
export const SEARCH_DICTIONARIES = { en, es, fr, it, de } as const;

export type TranslatableLocale = keyof typeof SEARCH_DICTIONARIES;
