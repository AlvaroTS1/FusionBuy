# PRODUCT INDEX ENGINE — Fusion Commerce OS

O Product Index é o **índice de produtos** do sistema. Sua regra central: **não armazenar
apenas o nome** — armazenar atributos extremamente detalhados, suficientes para busca
semântica precisa, comparação e decisão.

## 1. Responsabilidade única

Manter uma representação rica, normalizada e pesquisável de cada produto, recebida do
Ingestion e ligada ao Knowledge Graph e ao Vector Store.

**Nunca faz:** buscar (Search), importar/normalizar feeds (Ingestion), decidir ordem
(Ranking), recomendar (Recommendation).

## 2. Modelo de produto (conceitual)

```
IndexedProduct {
  id:            ProductId
  identity:      { title, brand→KnowledgeRef, model, gtin/ean, mpn }
  category:      KnowledgeRef            // ligado ao Knowledge Graph
  attributes:    AttributeSet            // specs profundas e tipadas
  dimensions:    { height, width, depth, weight, ... }
  materials:     KnowledgeRef[]
  compatibility: KnowledgeRef[]          // ex.: HDMI 2.1, socket AM5
  media:         MediaRef[]              // refs no object store
  embeddings:    { text: VectorRef, image: VectorRef }   // refs no vector store
  offers:        Offer[]                 // por marketplace: preço, estoque, entrega
  quality:       { reviewsScore, ratingCount, reputation }
  provenance:    { sources[], ingestedAt, lastSeenAt }
}
```

`AttributeSet` é **tipado e normalizado** contra o Knowledge Graph (ex.: `pisada = Neutra`,
`taxa_atualizacao = 120Hz`), permitindo filtragem exata + semântica.

## 3. Por que atributos profundos importam

- Busca **híbrida** precisa de metadados filtráveis + embeddings.
- Comparação exige specs comparáveis entre produtos.
- Decisão ("melhor notebook para arquitetura") exige atributos como GPU, VRAM, cor de tela,
  RAM — não apenas o título.

## 4. Ligações com outros motores

- **Ingestion → Product Index:** consome `NormalizedProduct`, emite `ProductIndexed`.
- **Product Index → Vector:** solicita/armazena embeddings de texto e imagem.
- **Product Index → Knowledge:** resolve categoria e valores de atributo.
- **Search** lê o índice (via porta de leitura/CQRS), nunca escreve.
- **Pricing** acompanha `offers` para histórico de preço.

## 5. Normalização e identidade

- **Deduplicação:** o mesmo produto vendido em vários marketplaces é uma única entidade com
  múltiplas `offers`.
- **Resolução de identidade:** por GTIN/EAN/MPN quando disponível; por similaridade
  (título + atributos + imagem) quando não.
- **Qualidade de dado:** atributos ausentes podem ser inferidos com apoio do Knowledge Graph
  e do Vision Engine, marcados por `provenance`/confiança.

## 6. Escala

- Projetado para **centenas de milhões** de produtos.
- Read models dedicados para busca (CQRS).
- Mídia e vetores fora do relacional (object/vector stores), referenciados por `Ref`.
- Particionamento por categoria/marketplace.

## 7. O que o Product Index NUNCA faz

- ❌ Não busca. ❌ Não ranqueia. ❌ Não importa feeds. ❌ Não recomenda.

Ver também: [SEARCH_ENGINE.md](SEARCH_ENGINE.md) · [VECTOR_SEARCH.md](VECTOR_SEARCH.md) · [KNOWLEDGE_GRAPH.md](KNOWLEDGE_GRAPH.md)
