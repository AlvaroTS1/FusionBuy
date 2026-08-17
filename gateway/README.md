# gateway/ — Borda de entrada

Camada de **borda** entre os canais (`apps/`) e a orquestração/motores. Traduz o protocolo de
cada canal para os contratos neutros do núcleo e aplica preocupações de borda.

## Responsabilidades
- Normalizar entrada do canal → `InboundMessage` (DTO neutro).
- Traduzir `OutboundMessage` (neutro) → formato nativo do canal.
- Acionar o Security Engine (autenticação de canal, rate limit) **antes** de qualquer motor.
- Transporte: HTTP, WhatsApp, GraphQL — detalhe de borda, invisível aos motores.

## Subpastas
- `http/` — entrada HTTP genérica / webhooks.
- `whatsapp/` — integração específica do WhatsApp.
- `graphql/` — endpoint GraphQL (futuro).

## Não faz
- ❌ Lógica de negócio. ❌ Interpretar intenção. ❌ Acessar storage de domínio.

> Ver [../docs/SYSTEM_OVERVIEW.md](../docs/SYSTEM_OVERVIEW.md) e [../docs/SECURITY.md](../docs/SECURITY.md).
