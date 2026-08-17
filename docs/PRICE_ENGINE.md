# PRICE INTELLIGENCE ENGINE — Fusion Commerce OS

O Price Intelligence Engine cuida de **preço ao longo do tempo**: histórico, promoções,
alertas e tendências. É **event-sourced** — a série de preços é a fonte da verdade.

## 1. Responsabilidade única

Inteligência de preço.

**Nunca faz:** buscar (Search), recomendar (Recommendation), ordenar (Ranking). Ele
**fornece sinais** de preço para quem decide.

## 2. O que produz

| Saída | Descrição |
|-------|-----------|
| `PriceHistory` | série temporal por produto/marketplace/oferta |
| `PriceTrend` | tendência (subindo, caindo, estável, sazonal) |
| `PriceAlert` | disparo quando um preço cruza um limiar de interesse |
| `Deal` | detecção de promoção real vs. falsa (âncora inflada) |

## 3. Modelo (event-sourced)

```
PriceObserved (evento, append-only) {
  productId, marketplace, offerId, price, currency, observedAt, source
}
        │  projeções
        ▼
PriceHistory · PriceTrend · currentBestOffer
```

Nada é sobrescrito: cada observação é um evento. Projeções derivam mínimos, máximos, médias
móveis e sazonalidade.

## 4. Detecção de promoção honesta

O engine distingue **desconto real** de **âncora inflada** comparando o preço anunciado com
o histórico observado. Isso protege o usuário de "falsas promoções" e reforça a confiança —
um sinal valioso para o Ranking e o Recommendation.

## 5. Alertas

- Usuários (via Memory) podem ter interesse em faixas de preço.
- Quando `PriceObserved` cruza o limiar, emite `price.changed` → Memory/Notification decidem
  alertar.

## 6. Integração

| Consome | Produz para |
|---------|-------------|
| `RawPriceUpdate` (Connectors), `product.ingested` (Ingestion) | Ranking (sinal de custo-benefício) |
| observações periódicas | Recommendation (deals reais), Analytics (tendências de mercado) |

## 7. Escala

- Séries temporais de alta cardinalidade (produto × marketplace × tempo).
- Armazenamento otimizado para série temporal; projeções materializadas.
- Ingestão de preços assíncrona e resiliente.

## 8. Fronteiras

- ❌ Não busca. ❌ Não recomenda. ❌ Não ordena — apenas informa preço/tendência/promoção.

Ver também: [RANKING_ENGINE.md](RANKING_ENGINE.md) · [EVENTS.md](EVENTS.md)
