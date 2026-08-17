import type { Locale } from "./locales";

/** Mesmo padrão de nomes já usado no projeto (ex.: fusion.favorites.v1, fusion.passport.v1). */
export const LOCALE_COOKIE = "fusion.locale.v1";

export function setLocaleCookie(locale: Locale): void {
  if (typeof document === "undefined") return;
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}
