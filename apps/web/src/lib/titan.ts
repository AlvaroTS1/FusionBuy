/**
 * Sentinela APOLO (Fusion Buy) — instância do app. Fila durável na tabela titan_fila do PRÓPRIO banco do Fusion Buy
 * (Prisma; criada de forma aditiva pelo `prisma db push` do build). Sem DATABASE_URL, cai para fila em memória.
 */
import { criarSentinela, filaEmMemoria, type FilaTitan, type ItemFila } from "./titan-sentinela";

let filaBanco: FilaTitan | null = null;
function fila(): FilaTitan {
  if (!process.env.DATABASE_URL) return (filaBanco ??= filaEmMemoria());
  if (filaBanco) return filaBanco;
  // import tardio: o cliente Prisma só é carregado quando há banco (mesma regra do Product Index)
  const { prisma } = require("@/engines/product-index/prisma-client") as typeof import("@/engines/product-index/prisma-client");
  filaBanco = {
    async inserir(i: ItemFila) { await prisma.titanFila.create({ data: { nonce: i.nonce, item: i as unknown as object } }); },
    async pendentes(n: number) {
      const rows = await prisma.titanFila.findMany({ orderBy: { criadoEm: "asc" }, take: n });
      return rows.map((r) => r.item as unknown as ItemFila);
    },
    async remover(ns: string[]) { await prisma.titanFila.deleteMany({ where: { nonce: { in: ns } } }); },
  };
  return filaBanco;
}

export const titan = criarSentinela({ id: "apolo", fila });
