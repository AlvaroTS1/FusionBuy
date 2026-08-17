/**
 * Awin · Config (Sprint 15)
 * Lê exclusivamente do ambiente. Nenhuma credencial no código.
 */
function str(key: string, fallback = ""): string {
  const v = process.env[key];
  return v === undefined || v === "" ? fallback : v;
}

export const awinConfig = {
  oauthToken: () => str("AWIN_OAUTH_TOKEN"),
  publisherId: () => str("AWIN_PUBLISHER_ID"),
  locale: () => str("AWIN_LOCALE", "pt_BR"),
  countryCode: () => str("AWIN_COUNTRY_CODE", "BR"),
  get hasCredentials(): boolean {
    return this.oauthToken().length > 0 && this.publisherId().length > 0;
  },
};
