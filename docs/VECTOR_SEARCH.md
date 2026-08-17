# VECTOR SEARCH — Fusion Commerce OS

A busca vetorial é a espinha semântica do sistema. Este documento define como embeddings são
gerados, armazenados e consultados. A implementação vive em [`vector/`](../vector/) e é
consumida pelo Search e alimentada pelo Product Index e Vision.

## 1. Papel

Permitir busca por **significado** e por **similaridade visual**, indo além da
correspondência de palavras: sinônimos, descrições vagas, "igual a essa foto".

## 2. O que é vetorizado

| Fonte | Embedding | Uso |
|-------|-----------|-----|
| Título + atributos do produto | texto | busca semântica textual |
| Imagem do produto | imagem | "igual a essa foto", similaridade visual |
| Intenção do usuário | texto | matching intenção ↔ produto |
| Imagem enviada pelo usuário | imagem (via Vision) | busca multimodal |

## 3. Porta de abstração (`VectorStorePort`)

O Vector Store é acessado por uma **porta** no `core-kernel`. Trocar de tecnologia de vetor
(ou rodar um modelo local de embedding) é troca de adaptador — zero mudança de domínio.

```
VectorStorePort {
  upsert(namespace, id, vector, metadata)
  query(namespace, vector, topK, filter) -> [ {id, score, metadata} ]
  delete(namespace, id)
}
```

- **namespace:** separa espaços (produtos-texto, produtos-imagem, intenções).
- **metadata:** habilita **filtragem híbrida** (preço, categoria, atributos) junto da
  similaridade.

## 4. Neutralidade de modelo de embedding

- O modelo que gera embeddings é uma porta (`EmbeddingPort`): pode ser API externa ou modelo
  **local**.
- Versão do modelo é registrada por vetor (`embeddingModelVersion`) para permitir
  **reindexação** quando o modelo evolui, sem misturar espaços incompatíveis.

## 5. Busca híbrida (vetorial + filtros)

A força do sistema está em combinar similaridade com filtros rígidos do Knowledge Graph:

```
query(namespace = produtos-texto,
      vector = embedding(intenção),
      topK = N,
      filter = { categoria: tênis_corrida, preço <= 500, pisada: Neutra })
```

Resultado: candidatos semanticamente próximos **e** que respeitam restrições exatas. Esse
conjunto vai ao Search para fusão com o score léxico e depois ao Ranking.

## 6. Multimodal ("igual a essa foto")

```
Vision extrai atributos + gera image-embedding
   → query(namespace = produtos-imagem, vector = image-embedding)
   → candidatos visualmente similares
   → fusão com filtros (preço/categoria) e busca textual
```

## 7. Escala e operação

- **ANN** (Approximate Nearest Neighbor) para latência baixa em bilhões de consultas.
- Sharding por namespace/categoria.
- Reindexação incremental disparada por `product.indexed`.
- Custos e latência controlados por cache de embeddings de consulta recorrente.

## 8. Fronteiras

- O Vector Store **não** decide relevância final nem valor ao usuário — apenas fornece
  similaridade. Fusão é do Search; ordem final é do Ranking.

Ver também: [SEARCH_ENGINE.md](SEARCH_ENGINE.md) · [VISION_ENGINE.md](VISION_ENGINE.md) · [PRODUCT_INDEX.md](PRODUCT_INDEX.md)
