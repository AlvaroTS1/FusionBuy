# Product Ingestion Engine

**Motor #12 · Bounded Context**

## Responsabilidade única
**Importação automática** de produtos (feeds, APIs, parceiros): normalização, deduplicação e
enriquecimento, entregando `NormalizedProduct` ao Product Index. **Jamais cadastro manual.**

## Nunca faz
- ❌ Buscar, ranquear ou recomendar.
- ❌ Falar com marketplaces diretamente (recebe dados brutos dos Connectors).

## Contratos
- **Consome:** `RawProductPayload` (Connectors).
- **Produz:** `NormalizedProduct`; evento `product.ingested`.

## Estrutura (Clean Architecture)
- `domain/` — pipeline de normalização, regras de deduplicação e qualidade.
- `application/` — casos de uso de ingestão + portas (Product Index, Knowledge, Vision).
- `infrastructure/` — runtime de importação (filas, backpressure), parsers de feed.
- `contracts/` — DTOs/eventos públicos.

> Enriquece dados faltantes com apoio de Knowledge/Vision, marcando `provenance`/confiança.
> Doc: [../docs/MODULES.md](../docs/MODULES.md).
