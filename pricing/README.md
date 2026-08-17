# Price Intelligence Engine

**Motor #13 · Bounded Context · Event-Sourced**

## Responsabilidade única
Inteligência de **preço ao longo do tempo**: histórico, detecção de promoções honestas,
alertas e tendências. A série de observações de preço é a fonte da verdade.

## Nunca faz
- ❌ Buscar, recomendar ou ranquear (apenas fornece **sinais** de preço).

## Contratos
- **Consome:** `RawPriceUpdate` (Connectors), `product.ingested`.
- **Produz:** `PriceHistory`, `PriceTrend`, `PriceAlert`, `Deal`; evento `price.changed`.

## Estrutura (Clean Architecture)
- `domain/` — `PriceObserved`, projeções de tendência, detecção de âncora inflada.
- `application/` — casos de uso + porta de event/time-series store.
- `infrastructure/` — armazenamento de série temporal, projeções materializadas.
- `contracts/` — DTOs/eventos públicos.

> Distingue desconto real de falsa promoção — sinal de confiança para Ranking/Recommendation.
> Doc: [../docs/PRICE_ENGINE.md](../docs/PRICE_ENGINE.md).
