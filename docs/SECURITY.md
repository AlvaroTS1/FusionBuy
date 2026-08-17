# SECURITY ENGINE — Fusion Commerce OS

O Security Engine é a camada transversal de proteção: **permissões, autenticação,
criptografia, logs e auditoria**. Toda entrada no sistema passa por ele antes de tocar
qualquer motor de comércio.

## 1. Responsabilidade única

Segurança e confiança técnica.

**Nunca faz:** lógica de comércio (não interpreta, não busca, não recomenda). Ele autentica,
autoriza, protege e audita.

## 2. Domínios de responsabilidade

| Domínio | O que cobre |
|---------|-------------|
| **Autenticação** | identidade de usuários e de canais (WhatsApp, Web, API...) |
| **Autorização** | permissões e papéis (RBAC/ABAC); quem pode o quê |
| **Criptografia** | dados sensíveis em repouso e em trânsito; gestão de segredos |
| **Auditoria** | trilha imutável (append-only) de acessos e ações sensíveis |
| **Rate limiting / abuso** | proteção contra abuso por canal/ator |

## 3. Posição no fluxo

```
Canal → Gateway → [Security: autentica canal + ator, autoriza, rate limit] → Orquestração → Motores
```

Nenhum motor de comércio é alcançável sem passar pela verificação do Security na borda.

## 4. Contratos

```
AccessRequest { actor, channel, action, resource, context }
        → AuthDecision { allow | deny, reason, obligations }

AuditRecord (append-only) { actor, action, resource, decision, occurredAt, correlationId }
Evento: access.audited
```

O `correlationId` liga a auditoria ao fluxo completo de uma intenção (ver [EVENTS.md](EVENTS.md)).

## 5. Privacidade por design

- **Minimização:** cada motor só recebe o dado necessário à sua função.
- **Isolamento de dados:** memória do usuário, imagens e histórico são protegidos e
  auditados.
- **Direito ao esquecimento:** coordenado com o Memory Engine (tombstones sobre event store).
- **Segredos:** credenciais de connectors/afiliados guardadas com gestão de segredos, nunca
  em código ou logs.

## 6. Auditoria e conformidade

- Trilha **imutável** de ações sensíveis, suficiente para investigação e conformidade.
- Logs estruturados e correlacionados; separação entre log operacional e trilha de auditoria.
- Preparado para requisitos regulatórios (proteção de dados, retenção, consentimento).

## 7. Neutralidade de provedor

Autenticação, gestão de segredos e criptografia ficam atrás de portas — provedores podem ser
trocados (IdP externo, KMS, etc.) sem afetar os motores.

## 8. Fronteiras

- ❌ Não interpreta intenção. ❌ Não busca. ❌ Não recomenda. Apenas protege e audita.

Ver também: [ARCHITECTURE.md](ARCHITECTURE.md) · [MEMORY_ENGINE.md](MEMORY_ENGINE.md) · [EVENTS.md](EVENTS.md)
