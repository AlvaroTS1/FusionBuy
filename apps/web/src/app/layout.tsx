import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import "./globals.css";
import { AuthSessionProvider } from "@/components/AuthSessionProvider";
import { I18nProvider } from "@/i18n/context";
import { loadDictionary } from "@/i18n/dictionaries";
import { detectLocaleFromAcceptLanguage } from "@/i18n/detect";
import { DEFAULT_LOCALE, LOCALE_HTML_LANG, SUPPORTED_LOCALES, isLocale, type Locale } from "@/i18n/locales";
import { LOCALE_COOKIE } from "@/i18n/storage";

const SITE_URL = "https://fusionbuy.atssistemas.ia.br";

/**
 * Sem rotas por idioma (não altera URLs existentes): o idioma vem de um
 * cookie (visita recorrente) ou do Accept-Language (1ª visita) — resolvido
 * no SERVIDOR pra nunca piscar o idioma errado na 1ª pintura.
 */
function resolveInitialLocale(): Locale {
  const fromCookie = cookies().get(LOCALE_COOKIE)?.value;
  if (fromCookie && isLocale(fromCookie)) return fromCookie;
  return detectLocaleFromAcceptLanguage(headers().get("accept-language"));
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = resolveInitialLocale();
  const dict = await loadDictionary(locale);
  return {
    title: dict.meta.title,
    description: dict.meta.description,
    manifest: "/manifest.webmanifest",
    icons: { apple: "/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "Fusion Buy", statusBarStyle: "black-translucent" },
    alternates: {
      // hreflang com URL distinta por idioma (?lang=xx) sem criar rota nova:
      // o middleware troca isso por um cookie e redireciona pra URL original.
      languages: Object.fromEntries(SUPPORTED_LOCALES.map((l) => [LOCALE_HTML_LANG[l], `${SITE_URL}/?lang=${l}`])),
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf9" },
    { media: "(prefers-color-scheme: dark)", color: "#08080a" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = resolveInitialLocale();
  const dict = await loadDictionary(locale);

  return (
    <html lang={LOCALE_HTML_LANG[locale] ?? LOCALE_HTML_LANG[DEFAULT_LOCALE]}>
      <body className="min-h-screen font-sans antialiased">
        <a href="#main-content" className="skip-link">
          {dict.common.skipToContent}
        </a>
        <div className="ambient" aria-hidden />
        <I18nProvider initialLocale={locale}>
          <AuthSessionProvider>{children}</AuthSessionProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
