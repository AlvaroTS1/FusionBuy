# PERSISTÊNCIA — Fusion Commerce OS

> **Nota de fase:** este documento define a **estratégia** de persistência. Nenhum schema é
> implementado na Fase 0. Escolhas concretas de produto ficam em [TECH_DECISIONS.md](TECH_DECISIONS.md).

## 1. Persistência poliglota

Cada preocupação usa o armazenamento mais adequado. Motores nunca acessam o armazenamento
diretamente — acessam **repositórios** (portas) implementados em `infrastructure/`.

| Categoria de dado | Tipo de store | Pasta | Motores donos |
|-------------------|---------------|-------|---------------|
| Estado transacional | Relacional | `storage/postgres` | Product Index, Affiliate, Security |
| Busca semântica | Vector DB | `storage/vector-db`, `vector/` | Search, Vision |
| Conhecimento/relações | Graph DB | `storage/graph-db`, `knowledge/` | Knowledge Graph |
| Sessões/cache quente | Cache em memória | `storage/cache` | Conversation, Search |
| Imagens/mídia | Object store | `storage/object-store` | Vision, Product Index |
| Histórico/eventos | Event store | (por motor) | Memory, Pricing, Analytics, Conversation |

## 2. Fronteira de dados por bounded context

- **Cada motor é dono do seu dado.** Nenhum motor lê a tabela de outro.
- O compartilhamento acontece por **eventos** e **contratos**, nunca por JOIN entre domínios.
- Isso permite, no futuro, extrair um motor para microserviço com seu próprio banco.

## 3. Modelos de dado (conceituais, não schemas)

### Product Index (relacional + vetor + object store)
`Product` com atributos profundos: identidade, categoria (ref. ao Knowledge Graph), specs,
dimensões, materiais, compatibilidades, mídia (refs. no object store), embeddings (refs. no
vector store), disponibilidade por marketplace. Ver [PRODUCT_INDEX.md](PRODUCT_INDEX.md).

### Knowledge Graph (graph DB)
Nós: `Category`, `Attribute`, `Material`, `Brand`, `Technology`, `Type`, `Feature`.
Arestas: `IS_A`, `HAS_ATTRIBUTE`, `COMPATIBLE_WITH`, `MADE_OF`, `USED_FOR`, `SIMILAR_TO`.
Ver [KNOWLEDGE_GRAPH.md](KNOWLEDGE_GRAPH.md).

### Vector store
Embeddings de produtos (texto e imagem) e de consultas, com metadados para filtragem
híbrida. Ver [VECTOR_SEARCH.md](VECTOR_SEARCH.md).

### Memory (event-sourced)
Fluxo de `PreferenceSignal` por usuário; projeção `UserProfile`. Ver [MEMORY_ENGINE.md](MEMORY_ENGINE.md).

### Pricing (event-sourced)
Série temporal de preços por produto/marketplace; projeções de tendência e alertas.
Ver [PRICE_ENGINE.md](PRICE_ENGINE.md).

### Security (relacional + logs imutáveis)
Identidades, papéis, permissões; trilha de auditoria append-only. Ver [SECURITY.md](SECURITY.md).

## 4. Consistência

- **Dentro de um agregado:** consistência forte (transacional).
- **Entre motores:** consistência **eventual** via eventos. O sistema é projetado para
  tolerar defasagem entre, por exemplo, indexação e disponibilidade em busca.
- **Idempotência** e **outbox pattern** garantem que publicar evento e persistir estado não
  divergem.

## 5. Escala

- Particionamento/sharding por chave natural (ex.: produto por marketplace, memória por
  usuário).
- Read models dedicados (CQRS) para leituras de alta cardinalidade (busca, analytics).
- Object store e vector store escalam independentemente do relacional.

Ver também: [ARCHITECTURE.md](ARCHITECTURE.md) · [VECTOR_SEARCH.md](VECTOR_SEARCH.md) · [TECH_DECISIONS.md](TECH_DECISIONS.md)
