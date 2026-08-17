/**
 * Build step (AWIN Feed Orchestrator V2) — aplica o schema Prisma (aditivo,
 * nunca destrutivo: só colunas novas nullable/com default) no banco real
 * ANTES do `next build`. Roda automaticamente a cada deploy no Vercel, que já
 * tem o DATABASE_URL real do ambiente — nenhum segredo passa por aqui.
 * Sem DATABASE_URL (ex.: build local de alguém sem banco configurado), pula
 * silenciosamente: o Feed Engine cai para InMemoryFeedStore normalmente.
 */
const { execSync } = require("child_process");

if (!process.env.DATABASE_URL) {
  console.log("[db-push] DATABASE_URL não configurado — pulando prisma db push (Feed Engine usará InMemoryFeedStore).");
  process.exit(0);
}

console.log("[db-push] Aplicando schema Prisma (aditivo) no banco de produção...");
execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
