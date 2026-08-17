# Search Engine

**Motor #3 · Bounded Context**

## Responsabilidade única
Executar **pesquisas** sobre o Product Index: textual, vetorial, híbrida, semântica e
multimodal. Retorna resultados por **relevância de correspondência** (não por valor final).

## Nunca faz
- ❌ Interpretar linguagem natural crua (é do Intent).
- ❌ Ordenar por valor ao usuário (é do Ranking).
- ❌ Recomendar ou guardar produtos.

## Contratos
- **Consome:** `SearchQuery` (já enriquecida pelo Knowledge Graph).
- **Produz:** `ResultSet`; evento `search.executed`.

## Estrutura (Clean Architecture)
- `domain/` — modelo de consulta, fusão de scores, filtros.
- `application/` — casos de uso de busca + portas (`VectorStorePort`, índice léxico).
- `infrastructure/` — adaptadores de índice invertido e vector store.
- `contracts/` — DTOs/eventos públicos.

> Docs: [../docs/SEARCH_ENGINE.md](../docs/SEARCH_ENGINE.md) ·
> [../docs/VECTOR_SEARCH.md](../docs/VECTOR_SEARCH.md).
