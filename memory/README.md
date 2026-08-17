# Memory Engine

**Motor #8 · Bounded Context · Event-Sourced**

## Responsabilidade única
Aprender e servir **preferências do usuário**: marcas favoritas, faixa de preço, numeração,
cor, categorias recorrentes e histórico. O fluxo de sinais é a fonte da verdade.

## Nunca faz
- ❌ Responder mensagens (é do Conversation).
- ❌ Pesquisar.
- ❌ Recomendar (apenas informa Recommendation/Ranking).

## Contratos
- **Consome:** eventos de comportamento (`search.executed`, `recommendation.delivered`,
  compras, `price.changed`).
- **Produz:** `UserProfile`, `PreferenceSignals`; evento `preference.updated`.

## Estrutura (Clean Architecture)
- `domain/` — `PreferenceSignal`, projeção `UserProfile`, regras de decaimento/peso.
- `application/` — casos de uso + porta de event store.
- `infrastructure/` — event store + projeções materializadas.
- `contracts/` — DTOs/eventos públicos.

> Privacidade por design: acesso controlado pelo Security; suporte a esquecimento.
> Doc: [../docs/MEMORY_ENGINE.md](../docs/MEMORY_ENGINE.md).
