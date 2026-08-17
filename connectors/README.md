# Marketplace Connector Engine

**Motor #11 · Bounded Context**

## Responsabilidade única
Conectar **marketplaces**. Cada marketplace possui um **conector independente** que
implementa a mesma interface (`MarketplaceConnectorPort`), isolando as particularidades de
cada parceiro.

## Nunca faz
- ❌ Normalizar/importar em massa (entrega dados brutos ao Ingestion).
- ❌ Buscar, ranquear ou recomendar.

## Contratos
- **Consome:** credenciais/config por parceiro.
- **Produz:** `RawProductPayload`, `RawPriceUpdate`; evento `marketplace.synced`.

## Estrutura (Clean Architecture)
- `domain/` — contrato comum de conector, modelos brutos.
- `application/` — casos de uso de sincronização + porta `MarketplaceConnectorPort`.
- `infrastructure/` — um adaptador por marketplace (isolados entre si).
- `contracts/` — DTOs/eventos públicos.

## Regra de extensibilidade
Adicionar um marketplace = adicionar **um** adaptador em `infrastructure/`, sem tocar os
demais. Alta coesão por conector, baixo acoplamento entre eles.

> Alimenta o Ingestion. Doc: [../docs/MODULES.md](../docs/MODULES.md).
