# Security Engine

**Motor #15 · Bounded Context · Transversal**

## Responsabilidade única
**Permissões, autenticação, criptografia, logs e auditoria.** Toda entrada passa por aqui,
na borda, antes de tocar qualquer motor de comércio.

## Nunca faz
- ❌ Lógica de comércio (não interpreta, não busca, não recomenda).

## Contratos
- **Consome:** `Credential`, `AccessRequest`, eventos sensíveis (para auditoria).
- **Produz:** `AuthDecision`, `AuditRecord`; evento `access.audited`.

## Estrutura (Clean Architecture)
- `domain/` — modelo de identidade, papéis, políticas (RBAC/ABAC), regras de auditoria.
- `application/` — casos de uso de autenticação/autorização + portas (IdP, KMS).
- `infrastructure/` — adaptadores de IdP, gestão de segredos, trilha append-only.
- `contracts/` — DTOs/eventos públicos.

> Privacidade por design: minimização, isolamento de dados, direito ao esquecimento
> (coordenado com Memory). Doc: [../docs/SECURITY.md](../docs/SECURITY.md).
