# RANKING ENGINE — Fusion Commerce OS

O Ranking Engine decide a **ordem** dos resultados. Ele recebe um `ResultSet` (relevância de
busca) e produz um `RankedResultSet` ordenado por **valor real ao usuário**.

## 1. Responsabilidade única

Ordenar. Nunca buscar, nunca interpretar, nunca recomendar.

**Nunca faz:** pesquisar (Search), decidir intenção (Intent), montar recomendação
(Recommendation). Ele apenas ordena candidatos existentes.

## 2. Sinais de ordenação

| Sinal | Fonte |
|-------|-------|
| Preço / custo-benefício | Pricing, Product Index (offers) |
| Qualidade (reviews, rating) | Product Index |
| Entrega (prazo, custo, cobertura) | Product Index (offers) |
| Reputação do vendedor/marketplace | Product Index, Analytics |
| Histórico do usuário | Memory |
| Popularidade / demanda | Analytics |
| Afinidade com o usuário | Memory |

## 3. Modelo de score

```
valor(produto, usuário) = Σ  peso_i * sinal_i_normalizado
```

- Sinais são **normalizados** para escalas comparáveis.
- Pesos são configuráveis por contexto de intenção (ex.: "mais barato" prioriza preço;
  "melhor para arquitetura" prioriza qualidade/specs).
- **Neutralidade comercial:** lance de afiliado **não** é sinal de ranqueamento de valor. A
  monetização acontece depois, no Affiliate Engine, sem distorcer a ordem por mérito.

## 4. Contrato

```
Entrada: ResultSet (do Search) + UserProfile (Memory) + PriceSignals (Pricing)
Saída:   RankedResultSet { items: RankedProductRef[] (ordenados), explanations[] }
Evento:  results.ranked
```

Cada item pode carregar uma **explicação** ("melhor custo-benefício", "entrega mais rápida"),
que a interface pode ou não exibir.

## 5. Personalização vs. justiça

- A afinidade do usuário (Memory) ajusta a ordem, mas há salvaguardas para evitar bolhas
  extremas — o Ranking pode reservar espaço para alternativas relevantes fora do perfil.
- Ordenação é **explicável e auditável** (importante para confiança e para o Analytics).

## 6. Escala

- Ranqueamento aplicado sobre o top-N do Search (não sobre o índice inteiro).
- Sinais pré-computados (reputação, popularidade) mantidos por projeções do Analytics.
- Preparado para reordenação em tempo real com baixa latência.

## 7. Fronteiras

- ❌ Não busca. ❌ Não interpreta linguagem. ❌ Não recomenda. ❌ Não deixa monetização
  distorcer o mérito.

Ver também: [SEARCH_ENGINE.md](SEARCH_ENGINE.md) · [RECOMMENDATION_ENGINE.md](RECOMMENDATION_ENGINE.md) · [MEMORY_ENGINE.md](MEMORY_ENGINE.md)
