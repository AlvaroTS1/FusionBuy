# Knowledge Graph

**Motor #5 · Bounded Context**

## Responsabilidade única
Armazenar **conhecimento** — não produtos: categorias, tecnologias, materiais, marcas,
compatibilidades, tipos, características e **relações**. Enriquece intenções e consultas.

## Nunca faz
- ❌ Armazenar o catálogo de produtos (é do Product Index).
- ❌ Buscar (é do Search).
- ❌ Recomendar.

## Contratos
- **Consome:** consultas de enriquecimento (Intent, Search).
- **Produz:** `KnowledgeExpansion` (sinônimos, atributos implícitos, compatibilidades);
  evento `knowledge.expanded`.

## Estrutura (Clean Architecture)
- `domain/` — modelo de nós/arestas, regras de inferência de compatibilidade.
- `application/` — casos de uso de expansão + porta `GraphStorePort`.
- `infrastructure/` — adaptador de graph DB.
- `contracts/` — DTOs/eventos públicos.

> Nasce amplo (dezenas de domínios de produto). A IA propõe, o grafo é a fonte da verdade.
> Doc: [../docs/KNOWLEDGE_GRAPH.md](../docs/KNOWLEDGE_GRAPH.md).
