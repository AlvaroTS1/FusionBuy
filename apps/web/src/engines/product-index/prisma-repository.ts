/**
 * Product Index · Repositorio Prisma (modo Postgres)
 * Mapeia linhas do banco para o modelo canonico Product.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma-client";
import { canonicalTokens, overlap, tokenSet } from "@/engines/query/tokenizer";
import type { Product } from "./types";
import type { ProductQuery, ProductRepository } from "./repository";

type Row = Prisma.ProductGetPayload<{ include: { brand: true; category: true; offers: true } }>;

/** Conjunto canonico de tokens de um produto (mesmo do modo memoria). */
function productTokens(p: Product): Set<string> {
  const text = [p.title, p.description, p.brand.name, p.category.name, Object.values(p.attributes).join(" ")].join(" ");
  return tokenSet(text);
}

function toProduct(row: Row): Product {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    imageUrl: row.imageUrl,
    attributes: (row.attributes as Record<string, string | number | boolean>) ?? {},
    rating: row.rating,
    ratingCount: row.ratingCount,
    popularity: row.popularity,
    brand: { id: row.brand.id, name: row.brand.name, slug: row.brand.slug },
    category: { id: row.category.id, name: row.category.name, slug: row.category.slug, parentId: row.category.parentId },
    offers: row.offers.map((o) => ({
      id: o.id,
      store: o.store,
      connector: o.connector,
      priceBRL: o.priceBRL,
      url: o.url,
      inStock: o.inStock,
      freeShipping: o.freeShipping,
      installments: o.installments,
    })),
  };
}

const include = { brand: true, category: true, offers: true } as const;

export class PrismaProductRepository implements ProductRepository {
  async query(q: ProductQuery): Promise<Product[]> {
    // Tokens canonicos da consulta (Sprint 6): sem stopwords/numeros/substring.
    const queryTokens = (q.keywords ?? []).flatMap((k) => canonicalTokens(k));
    const brandTokens = q.brand ? canonicalTokens(q.brand) : [];

    // O `contains` do banco e apenas um PRE-FILTRO grosseiro (barato).
    const or: Prisma.ProductWhereInput[] = [];
    for (const k of queryTokens) {
      or.push({ title: { contains: k, mode: "insensitive" } });
      or.push({ description: { contains: k, mode: "insensitive" } });
      or.push({ brand: { name: { contains: k, mode: "insensitive" } } });
      or.push({ category: { name: { contains: k, mode: "insensitive" } } });
    }

    const where: Prisma.ProductWhereInput = {};
    if (or.length > 0) where.OR = or;
    if (q.brand) where.brand = { name: { contains: q.brand, mode: "insensitive" } };

    const rows = await prisma.product.findMany({ where, include, take: 200 });
    const products = rows.map(toProduct);
    const { bestPrice } = await import("./types");

    // Refino por WORD-BOUNDARY (mesmo matcher do modo memoria): garante que o
    // resultado respeita palavra inteira mesmo que o `contains` do banco seja substring.
    return products.filter((p) => {
      const pset = productTokens(p);
      if (brandTokens.length > 0 && !brandTokens.some((t) => pset.has(t))) return false;
      const price = bestPrice(p);
      if (q.priceMax != null && price > q.priceMax) return false;
      if (q.priceMin != null && price < q.priceMin) return false;
      if (queryTokens.length > 0 && overlap(queryTokens, pset) === 0) return false;
      return true;
    });
  }

  async byIds(ids: string[]): Promise<Product[]> {
    const rows = await prisma.product.findMany({ where: { id: { in: ids } }, include });
    return rows.map(toProduct);
  }

  async count(): Promise<number> {
    return prisma.product.count();
  }
}
