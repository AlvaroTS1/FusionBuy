# EVENTOS — Fusion Commerce OS

A integração entre motores é **event-driven**. Este documento define o modelo de eventos, o
catálogo inicial e as regras de evolução.

## 1. Princípios

- Um evento representa um **fato que já ocorreu** (passado): `IntentDetected`,
  `ProductIndexed`. Nunca uma ordem.
- Eventos são **imutáveis** e **versionados**.
- Publicadores **não conhecem** assinantes (baixo acoplamento).
- Assinantes são **idempotentes** (podem receber o mesmo evento mais de uma vez).
- O barramento (`packages/event-bus`) começa in-process e evolui para mensageria distribuída
  **sem** mudar os contratos de evento.

## 2. Envelope padrão

Todo evento carrega um envelope comum (definido no `core-kernel`):

```
DomainEvent {
  eventId:        UUID           // único, para deduplicação
  eventName:      string         // ex.: "search.executed"
  eventVersion:   int            // versionamento explícito
  occurredAt:     timestamp      // quando o fato ocorreu
  correlationId:  UUID           // amarra todo o fluxo de uma intenção
  causationId:    UUID           // qual evento/comando causou este
  actor:          ActorRef       // usuário/sistema que originou
  payload:        <por evento>   // dados do fato (DTO estável)
}
```

`correlationId` permite rastrear uma jornada inteira ("quero um tênis…") através de todos os
motores. Essencial para Analytics e depuração.

## 3. Catálogo inicial de eventos

| Evento | Emissor | Assinantes típicos |
|--------|---------|--------------------|
| `image.analyzed` | Vision | Intent |
| `intent.detected` | Intent | Conversation, Knowledge, Analytics |
| `conversation.turn_completed` | Conversation | Analytics |
| `knowledge.expanded` | Knowledge | Search |
| `search.executed` | Search | Ranking, Analytics, Memory |
| `results.ranked` | Ranking | Recommendation |
| `recommendation.delivered` | Recommendation | Affiliate, Memory, Analytics |
| `affiliate.link_resolved` | Affiliate | Analytics |
| `preference.updated` | Memory | Ranking, Recommendation |
| `marketplace.synced` | Connectors | Ingestion |
| `product.ingested` | Ingestion | Product Index, Pricing |
| `product.indexed` | Product Index | Search, Vector, Analytics |
| `price.changed` | Pricing | Memory (alertas), Analytics |
| `insight.computed` | Analytics | (dashboards, outros) |
| `access.audited` | Security | (trilha de auditoria) |

## 4. Comandos vs. Queries vs. Eventos (CQRS)

- **Comando** (`*.command`): intenção de mudar estado. Ex.: `ingestion.ingest_feed`,
  `memory.register_preference`. Pode falhar; retorna `Result`.
- **Query** (`*.query`): leitura sem efeito colateral. Ex.: `search.query`,
  `pricing.get_history`. Servida por portas síncronas.
- **Evento** (`*.event`): fato consumado, assíncrono, fan-out para N assinantes.

## 5. Evolução e versionamento

- Mudança **compatível** (adicionar campo opcional): mantém `eventVersion`.
- Mudança **incompatível** (remover/alterar campo): incrementa `eventVersion` e mantém o
  emissor publicando ambas as versões durante a transição.
- Assinantes declaram a(s) versão(ões) que entendem.
- Nomes de evento **nunca** são reutilizados com outro significado.

## 6. Entrega e garantias

- **At-least-once** por padrão + idempotência nos assinantes.
- **Dead-letter** para eventos que falham repetidamente.
- **Ordering** garantido por `correlationId` quando necessário (partição por chave).
- Cargas pesadas (ingestion, vision) usam filas com backpressure.

## 7. Event Sourcing (onde aplica)

Motores cujo **histórico é o produto** persistem a sequência de eventos como fonte da
verdade e derivam o estado atual por projeção:

- **Memory** — evolução das preferências ao longo do tempo.
- **Pricing** — histórico completo de preços.
- **Analytics** — fluxo de eventos é o próprio dado.
- **Conversation** — reconstrução do estado da conversa.

Ver também: [ARCHITECTURE.md](ARCHITECTURE.md) · [MODULES.md](MODULES.md)
