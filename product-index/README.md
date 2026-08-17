# Product Index Engine

**Motor #4 · Bounded Context**

## Responsabilidade única
Manter o **índice de produtos** com atributos extremamente detalhados — nunca apenas o nome:
specs, dimensões, materiais, compatibilidades, mídia, ofertas por marketplace e referências
de embedding.

## Nunca faz
- ❌ Buscar (é do Search).
- ❌ Importar/normalizar feeds (é do Ingestion).
- ❌ Ordenar ou recomendar.

## Contratos
- **Consome:** `NormalizedProduct` (Ingestion), embeddings (Vector).
- **Produz:** `IndexedProduct`; evento `product.indexed`.

## Estrutura (Clean Architecture)
- `domain/` — agregado `Product`, resolução de identidade, deduplicação.
- `application/` — casos de uso de indexação + portas (repositório, Vector, Knowledge).
- `infrastructure/` — relacional + object store + refs de vetor.
- `contracts/` — DTOs/eventos públicos.

> Ligado ao Knowledge Graph (categoria/atributos) e ao Vector (embeddings).
> Doc: [../docs/PRODUCT_INDEX.md](../docs/PRODUCT_INDEX.md).
