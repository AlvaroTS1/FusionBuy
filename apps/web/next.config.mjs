/** @type {import('next').NextConfig} */

/**
 * Operação Fortaleza — cabeçalhos de segurança HTTP.
 * Evidência da auditoria: em produção só HSTS estava presente (sem CSP, sem
 * X-Frame-Options, sem nosniff). App com fluxo de pagamento não pode ser
 * iframável (clickjacking) nem confiar em MIME-sniffing.
 *
 * CSP pragmática para Next App Router (sem infra de nonce): script/style
 * inline são necessários para o bootstrap de hydration e para os estilos
 * inline/CSS-vars da app. As diretivas de alto valor aqui são
 * frame-ancestors 'none' (anti-clickjacking), object-src 'none' e
 * base-uri/form-action 'self'. img-src https: porque as imagens de produto
 * vêm de CDNs arbitrários de marketplace via <img> cru (imagem nunca executa).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig = {
  reactStrictMode: true,
  // Não revela o framework no header (Operação Fortaleza — X-Powered-By: Next.js).
  poweredByHeader: false,
  images: {
    // Auditoria: hostname "**" transformava /_next/image num proxy aberto de
    // imagens (evidência: /_next/image?url=https://picsum.photos → 200). O
    // otimizador só é usado para os logos LOCAIS da marca (imagens de produto
    // usam <img> cru), então a allowlist pode ser mínima.
    remotePatterns: [{ protocol: "https", hostname: "picsum.photos" }],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
