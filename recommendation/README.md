# Recommendation Engine

**Motor #6 · Bounded Context**

## Responsabilidade única
Montar a **recomendação final**: recomendação principal, alternativas, bundles por
compatibilidade e justificativa — a partir de resultados **já ranqueados**, conhecimento e
memória.

## Nunca faz
- ❌ Interpretar linguagem (é do Intent).
- ❌ Pesquisar (é do Search).
- ❌ Ordenar (recebe já ordenado do Ranking).

## Contratos
- **Consome:** `RankedResultSet` (Ranking), `UserProfile` (Memory), `KnowledgeExpansion`,
  `PurchaseIntent`.
- **Produz:** `RecommendationBundle`; evento `recommendation.delivered`.

## Estrutura (Clean Architecture)
- `domain/` — estratégias de recomendação, composição de bundles, diversidade.
- `application/` — casos de uso + portas para Memory/Knowledge.
- `infrastructure/` — adaptadores conforme necessário.
- `contracts/` — DTOs/eventos públicos.

> Decide por **valor ao usuário**; a comissão de afiliado nunca enviesa a escolha.
> Doc: [../docs/RECOMMENDATION_ENGINE.md](../docs/RECOMMENDATION_ENGINE.md).
