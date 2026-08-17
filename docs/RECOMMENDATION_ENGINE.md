# RECOMMENDATION ENGINE — Fusion Commerce OS

O Recommendation Engine monta a **recomendação final**: seleciona, compõe e justifica o que
será entregue ao usuário, a partir de resultados **já ranqueados**, conhecimento e memória.

## 1. Responsabilidade única

Recomendar. Nunca interpretar linguagem, nunca pesquisar.

**Nunca faz:** interpretar intenção (Intent), buscar (Search), ordenar (Ranking). Ele
trabalha sobre o `RankedResultSet` que recebe.

## 2. O que produz

- **Recomendação principal** — a melhor decisão para a intenção.
- **Alternativas** — opções próximas (mais barata, premium, mais rápida).
- **Bundles / composições** — "montar um escritório" → mesa + cadeira + monitor compatíveis
  (usando `COMPATIBLE_WITH` do Knowledge Graph).
- **Justificativa** — por que esta recomendação (explicabilidade).

```
RecommendationBundle {
  primary:      RankedProductRef
  alternatives: RankedProductRef[]
  bundle?:      ProductRef[]         // composições coerentes
  rationale:    Explanation[]
}
Evento: recommendation.delivered
```

## 3. Entradas

| Entrada | Fonte |
|---------|-------|
| Resultados ordenados | Ranking (`RankedResultSet`) |
| Perfil do usuário | Memory (`UserProfile`) |
| Conhecimento/compatibilidades | Knowledge Graph (`KnowledgeExpansion`) |
| Contexto da intenção | Intent (`PurchaseIntent`) |

## 4. Estratégias de recomendação

- **Objetivo-orientada:** resolve a *meta* ("corrida", "arquitetura", "viagem ao Canadá"),
  não apenas a categoria.
- **Composição por compatibilidade:** usa o grafo para montar conjuntos coerentes.
- **Personalizada:** ajusta pela memória (marcas, faixa de preço, tamanho).
- **Diversidade controlada:** evita monotonia; oferece contraste útil (barato × premium).

## 5. Exemplos

- *"Preciso montar um escritório"* → bundle (mesa + cadeira ergonômica + monitor + luminária)
  com compatibilidade e dentro do orçamento.
- *"Vou viajar para o Canadá"* → composição por caso de uso (mala, casaco térmico, adaptador
  de tomada) guiada pelo Knowledge Graph (clima, padrões elétricos).

## 6. Monetização sem viés

O Recommendation escolhe por **valor ao usuário**. Os links monetizáveis são resolvidos pelo
Affiliate **após** a escolha — a comissão nunca decide a recomendação.

## 7. Fronteiras

- ❌ Não interpreta a frase do usuário. ❌ Não busca no índice. ❌ Não ordena (recebe já
  ordenado). ❌ Não deixa comissão enviesar a escolha.

Ver também: [RANKING_ENGINE.md](RANKING_ENGINE.md) · [KNOWLEDGE_GRAPH.md](KNOWLEDGE_GRAPH.md) · [AFFILIATE_ENGINE.md](AFFILIATE_ENGINE.md)
