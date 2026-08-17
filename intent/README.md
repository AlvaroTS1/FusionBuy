# Intent Engine

**Motor #1 · Bounded Context**

## Responsabilidade única
Compreender a **intenção de compra** do usuário e transformá-la em uma `PurchaseIntent`
estruturada (categoria, restrições, objetivo, orçamento, atributos desejados), combinando
texto, contexto de conversa e atributos de imagem.

## Nunca faz
- ❌ Pesquisar produtos (é do Search).
- ❌ Responder mensagens (é do Conversation).
- ❌ Conhecer lojas ou marketplaces.

## Contratos
- **Consome:** `InboundUtterance`, `ImageAttributes` (Vision), contexto de conversa.
- **Produz:** `PurchaseIntent`; evento `intent.detected`.

## Estrutura (Clean Architecture)
- `domain/` — modelo de intenção, restrições, regras de desambiguação.
- `application/` — casos de uso + portas (`LlmPort`, acesso ao Knowledge para expansão).
- `infrastructure/` — adaptadores (LLM, etc.).
- `contracts/` — DTOs/eventos públicos.

> A LLM é usada como **porta** para interpretar; as regras de intenção vivem no domínio, não
> no prompt. Doc: [../docs/MODULES.md](../docs/MODULES.md).
