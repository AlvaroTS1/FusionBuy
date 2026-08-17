# SEARCH ENGINE — Fusion Commerce OS

O Search Engine executa **pesquisas** sobre o Product Index. Ele recebe uma consulta já
estruturada (derivada da intenção + conhecimento) e devolve um conjunto de resultados
**bruto** — sem decidir a ordem final por valor (isso é do Ranking).

## 1. Responsabilidade única

Buscar. Textual, vetorial, híbrida, semântica e multimodal.

**Nunca faz:** interpretar linguagem natural crua (Intent), ordenar por valor final
(Ranking), recomendar (Recommendation), guardar produtos (Product Index).

## 2. Modalidades de busca

| Modalidade | Como | Quando |
|------------|------|--------|
| **Textual** | correspondência léxica/BM25 sobre campos indexados | termos exatos, códigos |
| **Vetorial** | similaridade de embeddings (texto) | intenção semântica, sinônimos |
| **Multimodal** | embeddings de imagem (via Vision/Vector) | "igual a essa foto" |
| **Híbrida** | fusão de scores léxico + vetorial + filtros | caso geral (padrão) |
| **Semântica filtrada** | vetorial + filtros de atributo do Knowledge Graph | precisão alta |

## 3. Contrato de entrada

```
SearchQuery {
  text?:        string
  imageVector?: VectorRef            // do Vision, para "igual a essa foto"
  filters:      AttributeFilter[]    // ex.: pisada=Neutra, preço<=500
  semantic:     { intentVector?: VectorRef, must/should terms }
  facets?:      string[]             // para navegação por faceta
  page:         { size, cursor }
}
```

A `SearchQuery` **já vem enriquecida**: o Knowledge Graph expandiu sinônimos, atributos
implícitos e compatibilidades antes de chegar aqui.

## 4. Contrato de saída

```
ResultSet {
  items:   ScoredProductRef[]   // score de RELEVÂNCIA de busca, não valor final
  facets:  FacetCount[]
  total:   int
  page:    { cursor }
}
```

O `ResultSet` alimenta o Ranking Engine, que aplica preço, reputação, entrega, afinidade e
memória para produzir o `RankedResultSet`.

## 5. Busca híbrida (o coração)

```
score_final_busca = w1 * score_léxico
                  + w2 * score_vetorial_texto
                  + w3 * score_vetorial_imagem
          sujeito a: filtros exatos (hard filters) do Knowledge Graph
```

Os pesos são configuráveis e evoluem com sinais do Analytics — mas o Search **não** decide o
valor final ao usuário; ele decide **relevância de correspondência**.

## 6. Exemplos

- *"Encontre exatamente esta cadeira"* → multimodal (imageVector) + textual, filtros
  rígidos de atributo, alta precisão.
- *"Melhor notebook para arquitetura"* → semântica + filtros (GPU, RAM, tela) vindos do
  Knowledge Graph; o "melhor" é resolvido depois, pelo Ranking.
- *"Geladeira igual a essa foto até 3000"* → multimodal + filtro de preço.

## 7. Escala e desempenho

- Índices de leitura dedicados (CQRS) mantidos a partir de `product.indexed`.
- Vetores no Vector Store (ver [VECTOR_SEARCH.md](VECTOR_SEARCH.md)); léxico em índice
  invertido.
- Cache de consultas quentes; paginação por cursor; preparado para **bilhões** de pesquisas.

## 8. O que o Search NUNCA faz

- ❌ Não interpreta a frase crua do usuário. ❌ Não aplica afinidade do usuário como
  ordenação final. ❌ Não recomenda. ❌ Não escreve no índice.

Ver também: [VECTOR_SEARCH.md](VECTOR_SEARCH.md) · [RANKING_ENGINE.md](RANKING_ENGINE.md) · [PRODUCT_INDEX.md](PRODUCT_INDEX.md)
