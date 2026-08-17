# Ranking Engine

**Motor #7 · Bounded Context**

## Responsabilidade única
Decidir a **ordem** dos resultados por **valor real ao usuário**: preço, qualidade, entrega,
reputação, histórico, popularidade e afinidade.

## Nunca faz
- ❌ Pesquisar (é do Search).
- ❌ Interpretar linguagem.
- ❌ Recomendar.
- ❌ Deixar comissão de afiliado influenciar a ordem.

## Contratos
- **Consome:** `ResultSet` (Search), `UserProfile` (Memory), `PriceSignals` (Pricing),
  sinais do Analytics.
- **Produz:** `RankedResultSet` (com explicações); evento `results.ranked`.

## Estrutura (Clean Architecture)
- `domain/` — modelo de score, normalização de sinais, pesos por contexto.
- `application/` — casos de uso de ranqueamento + portas de sinais.
- `infrastructure/` — acesso a projeções (reputação, popularidade).
- `contracts/` — DTOs/eventos públicos.

> Ordenação **explicável e auditável**. Doc: [../docs/RANKING_ENGINE.md](../docs/RANKING_ENGINE.md).
