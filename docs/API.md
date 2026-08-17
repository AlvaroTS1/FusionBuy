# API E CONTRATOS — Fusion Commerce OS

> **Nota de fase:** nenhuma API é implementada na Fase 0. Este documento define os
> **princípios de contrato** que qualquer canal futuro consumirá.

## 1. A API é neutra de canal

O núcleo expõe **contratos**, não endpoints específicos de um dispositivo. WhatsApp, Web,
Voz ou AR consomem os mesmos contratos através de seus respectivos `gateway/` + `app/`.

Fronteira pública do sistema = os `contracts/` dos motores + os DTOs de orquestração. Nada
além disso é acessível de fora.

## 2. Formas de acesso

| Forma | Uso | Onde |
|-------|-----|------|
| **Comandos** | mudar estado | `*.command` |
| **Queries** | ler estado | `*.query` |
| **Eventos** | reagir a fatos | `*.event` (ver [EVENTS.md](EVENTS.md)) |

Transporte é detalhe de borda: a mesma query `search.query` pode ser exposta por HTTP,
GraphQL, gRPC ou chamada in-process — sem que o motor saiba qual.

## 3. Contratos principais (conceituais)

### Entrada de intenção
```
InboundMessage {
  channel: ChannelRef        // whatsapp | web | voice | ...
  actor:   ActorRef
  text?:   string
  media?:  MediaRef[]        // imagens, áudio
  context: ConversationRef
}
```

### Intenção estruturada (saída do Intent Engine)
```
PurchaseIntent {
  category:     KnowledgeRef
  constraints:  { priceMax?, brand?, deliveryBy?, ... }
  desired:      AttributeSet     // atributos desejados
  goal:         string           // "montar escritório", "corrida", ...
  confidence:   float
}
```

### Resposta neutra (saída do sistema)
```
OutboundMessage {
  actor:    ActorRef
  blocks:   ContentBlock[]   // texto, cards de produto, comparações
  actions:  Action[]         // links (via Affiliate), botões
}
```

O `gateway` de cada canal traduz `OutboundMessage` para o formato nativo (mensagem de
WhatsApp, JSON de API, SSML de voz, cena de AR).

## 4. Versionamento

- Contratos são **versionados** e evoluem de forma compatível (adicionar campo opcional).
- Mudanças incompatíveis criam uma nova versão; a anterior é mantida durante a transição.
- Mesma disciplina dos eventos (ver [EVENTS.md](EVENTS.md)).

## 5. Erros

- Todo caso de uso retorna `Result<T>` (sucesso ou falha tipada), nunca exceções vazando
  para a borda.
- Erros de domínio são semânticos (`OutOfBudget`, `AmbiguousIntent`), traduzidos pelo canal
  em linguagem adequada ao dispositivo.

## 6. Segurança de acesso

Toda entrada passa pelo Security Engine (autenticação de canal, autorização, rate limit,
auditoria) antes de tocar qualquer motor. Ver [SECURITY.md](SECURITY.md).

Ver também: [ARCHITECTURE.md](ARCHITECTURE.md) · [EVENTS.md](EVENTS.md) · [SECURITY.md](SECURITY.md)
