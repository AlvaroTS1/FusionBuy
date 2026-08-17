import { NextResponse, type NextRequest } from "next/server";
import { isLocale } from "@/i18n/locales";
import { LOCALE_COOKIE } from "@/i18n/storage";

/**
 * Internacionalização — só existe pra suportar hreflang com URLs distintas
 * (?lang=xx) sem criar rotas novas: define o cookie de idioma e redireciona
 * pra MESMA URL sem o parâmetro — o que o usuário vê e navega nunca muda.
 */
export function middleware(req: NextRequest) {
  const lang = req.nextUrl.searchParams.get("lang");
  if (!lang || !isLocale(lang)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.searchParams.delete("lang");
  const res = NextResponse.redirect(url);
  res.cookies.set(LOCALE_COOKIE, lang, { path: "/", maxAge: 31536000, sameSite: "lax" });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"],
};
