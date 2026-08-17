# apps/ — Canais (interfaces)

Contém os **canais** pelos quais os usuários acessam o Fusion Commerce OS. Cada app é apenas
um adaptador de entrada/saída: **não contém lógica de negócio**.

## Regra fundamental
> A interface **nunca** faz parte da lógica. Um app apenas traduz eventos do canal em
> `InboundMessage` e traduz `OutboundMessage` de volta para o formato nativo do canal.

## Subpastas
- `whatsapp/` — primeiro canal (produção inicial).
- `web/` — cliente web (futuro).
- `mobile/` — Android/iOS (futuro).
- `api/` — API pública para terceiros (futuro).

## Adicionar um novo canal
Adicionar um dispositivo (voz, TV, AR, óculos, ...) = novo app aqui + um `gateway/`
correspondente. **Zero** mudança nos motores.

> Ver [../docs/SYSTEM_OVERVIEW.md](../docs/SYSTEM_OVERVIEW.md) e [../docs/API.md](../docs/API.md).
