/**
 * Seed do Postgres — popula o catalogo canonico (mesma fonte do modo demo).
 * Executar: npm run seed  (requer DATABASE_URL + prisma db push aplicado).
 */
import { PrismaClient } from "@prisma/client";
import { SEED_PRODUCTS } from "../src/data/seed-products";

const prisma = new PrismaClient();

async function main() {
  console.log(`Semeando ${SEED_PRODUCTS.length} produtos...`);

  for (const p of SEED_PRODUCTS) {
    const brand = await prisma.brand.upsert({
      where: { slug: p.brand.slug },
      update: {},
      create: { name: p.brand.name, slug: p.brand.slug },
    });

    const category = await prisma.category.upsert({
      where: { slug: p.category.slug },
      update: {},
      create: { name: p.category.name, slug: p.category.slug },
    });

    // Recria o produto de forma idempotente (id estavel vindo do seed).
    await prisma.product.upsert({
      where: { id: p.id },
      update: {
        title: p.title,
        description: p.description,
        imageUrl: p.imageUrl,
        attributes: p.attributes,
        rating: p.rating,
        ratingCount: p.ratingCount,
        popularity: p.popularity,
        brandId: brand.id,
        categoryId: category.id,
      },
      create: {
        id: p.id,
        title: p.title,
        description: p.description,
        imageUrl: p.imageUrl,
        attributes: p.attributes,
        rating: p.rating,
        ratingCount: p.ratingCount,
        popularity: p.popularity,
        brandId: brand.id,
        categoryId: category.id,
      },
    });

    // Ofertas: limpa e recria.
    await prisma.offer.deleteMany({ where: { productId: p.id } });
    for (const o of p.offers) {
      await prisma.offer.create({
        data: {
          store: o.store,
          connector: o.connector,
          priceBRL: o.priceBRL,
          url: o.url,
          inStock: o.inStock,
          freeShipping: o.freeShipping,
          installments: o.installments ?? null,
          productId: p.id,
        },
      });
    }
  }

  const count = await prisma.product.count();
  console.log(`OK — ${count} produtos no indice.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
