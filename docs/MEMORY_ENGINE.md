# MEMORY ENGINE — Fusion Commerce OS

O Memory Engine **aprende** o usuário ao longo do tempo e serve essas preferências aos
motores de decisão (Ranking, Recommendation). É um dos motores **event-sourced**: o histórico
de sinais é a fonte da verdade.

## 1. Responsabilidade única

Aprender e fornecer preferências do usuário.

**Nunca faz:** responder mensagens (Conversation), pesquisar (Search), recomendar
(Recommendation). Ele apenas **sabe** e **entrega** o que sabe.

## 2. O que aprende

- Marcas favoritas e marcas rejeitadas.
- Faixa de preço habitual / sensibilidade a preço.
- Numeração (calçados, roupas), tamanhos.
- Cores preferidas.
- Categorias recorrentes e hábitos.
- Histórico de buscas, recomendações vistas e escolhas.

## 3. Modelo (event-sourced)

```
PreferenceSignal (evento, append-only) {
  actor, occurredAt, source, type, value, weight
}
        │  projeção
        ▼
UserProfile {
  brands:     WeightedSet
  priceBand:  { min, typical, max }
  sizes:      { shoe, apparel, ... }
  colors:     WeightedSet
  categories: WeightedSet
  updatedAt
}
```

O `UserProfile` é uma **projeção** derivada do fluxo de `PreferenceSignal`. Nada é apagado —
preferências mudam por novos sinais, e a evolução é auditável.

## 4. De onde vêm os sinais

O Memory **assina eventos** de todo o sistema (nunca pergunta ao usuário diretamente):

- `search.executed` → categorias e filtros de interesse.
- `recommendation.delivered` + interações → afinidade.
- eventos de compra/clique → preferências fortes.
- `price.changed` → dispara alertas conforme preferências (via Pricing).

## 5. O que fornece

- `UserProfile` para o Ranking (afinidade) e para o Recommendation (personalização).
- `PreferenceSignals` pontuais quando um motor pede um recorte específico.
- Emite `preference.updated` quando o perfil muda de forma relevante.

## 6. Privacidade e controle

- Toda memória é do **usuário**; sujeita ao Security Engine (acesso, criptografia,
  auditoria).
- Suporte a **esquecimento** (apagar/anonimizar) por requisito legal, implementado como
  eventos de tombstone sobre o event store.
- Preferências explicáveis: sempre é possível dizer *por que* o sistema acha que o usuário
  prefere X.

## 7. Fronteiras

- ❌ Não fala com o usuário. ❌ Não busca. ❌ Não ordena nem recomenda — apenas informa os
  motores que fazem isso.

Ver também: [RANKING_ENGINE.md](RANKING_ENGINE.md) · [RECOMMENDATION_ENGINE.md](RECOMMENDATION_ENGINE.md) · [SECURITY.md](SECURITY.md)
