# Analytics Engine

**Motor #14 · Bounded Context · Event-Sourced**

## Responsabilidade única
Toda a **inteligência analítica**: capturar e computar eventos, conversões, pesquisas,
produtos e categorias mais buscados, e derivar métricas e insights.

## Nunca faz
- ❌ Responder ao usuário.
- ❌ Pesquisar ou recomendar.

## Contratos
- **Consome:** **todos** os eventos de domínio do sistema (assinante universal).
- **Produz:** `Metric`, `Insight`, `Report`; evento `insight.computed`.

## Estrutura (Clean Architecture)
- `domain/` — modelos de métrica/funil, definições de insight.
- `application/` — casos de uso de agregação + porta de armazenamento analítico.
- `infrastructure/` — event store analítico, projeções, data marts.
- `contracts/` — DTOs/eventos públicos.

> Usa `correlationId` para reconstruir jornadas completas. Também alimenta sinais de
> popularidade/reputação para o Ranking. Doc: [../docs/MODULES.md](../docs/MODULES.md).
