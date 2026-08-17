# Vector (Busca Vetorial)

**Componente de infraestrutura semântica**

## Finalidade
Gerar, armazenar e consultar **embeddings** (texto e imagem), habilitando busca semântica e
multimodal. É consumido pelo Search e alimentado pelo Product Index e pelo Vision.

## Responsabilidades
- Definir a porta `VectorStorePort` (upsert/query/delete por namespace + metadados).
- Definir a porta `EmbeddingPort` (geração de embeddings; externa ou **local**).
- Suportar **filtragem híbrida** (similaridade + filtros exatos do Knowledge Graph).
- Versionar o modelo de embedding para reindexação segura.

## Nunca faz
- ❌ Decidir relevância final (é do Search) nem valor ao usuário (é do Ranking).

## Estrutura (Clean Architecture)
- `domain/` — conceitos de namespace, vetor, metadados, similaridade.
- `application/` — casos de uso de indexação/consulta vetorial + portas.
- `infrastructure/` — adaptador de vector DB (ANN) e de modelos de embedding.
- `contracts/` — DTOs públicos.

> Doc: [../docs/VECTOR_SEARCH.md](../docs/VECTOR_SEARCH.md).
