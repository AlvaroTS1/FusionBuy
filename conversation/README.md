# Conversation Engine

**Motor #2 · Bounded Context**

## Responsabilidade única
Administrar toda a **conversa**: fluxo, estado, contexto e histórico. Decidir quando
perguntar, confirmar ou avançar; manter a sessão viva entre turnos.

## Nunca faz
- ❌ Pesquisar produtos.
- ❌ Interpretar intenção (delega ao Intent Engine).
- ❌ Recomendar ou ranquear.

## Contratos
- **Consome:** `InboundMessage`, `PurchaseIntent`, resultados dos demais motores.
- **Produz:** `ConversationState`, `OutboundMessage` (neutro de canal); evento
  `conversation.turn_completed`.

## Estrutura (Clean Architecture)
- `domain/` — máquina de estados da conversa, políticas de esclarecimento.
- `application/` — casos de uso de turno, orquestração interna.
- `infrastructure/` — persistência de sessão (event-sourced), cache quente.
- `contracts/` — DTOs/eventos públicos.

> `OutboundMessage` é **neutro de canal**: o gateway o traduz para WhatsApp, voz, web, etc.
> Doc: [../docs/MODULES.md](../docs/MODULES.md).
