# Affiliate Engine

**Motor #10 · Bounded Context**

## Responsabilidade única
Gerir programas de afiliados: **links, comissões, parceiros e atribuição**. Resolve o link
monetizável de um produto **após** a decisão já ter sido tomada por mérito.

## Nunca faz
- ❌ Pesquisar.
- ❌ Recomendar.
- ❌ Ranquear.
- ❌ Influenciar a ordem/recomendação pela comissão.

## Contratos
- **Consome:** `ProductRef` + oferta escolhida (Recommendation), catálogo de parceiros.
- **Produz:** `AffiliateLink`, `CommissionRecord`; evento `affiliate.link_resolved`.

## Estrutura (Clean Architecture)
- `domain/` — programas, modelos de comissão, janelas de atribuição.
- `application/` — casos de uso de resolução de link + porta de connectors.
- `infrastructure/` — integração com programas/afiliados, gestão de segredos.
- `contracts/` — DTOs/eventos públicos.

> Integridade: monetização separada e auditável, sem viés de mérito.
> Doc: [../docs/AFFILIATE_ENGINE.md](../docs/AFFILIATE_ENGINE.md).
