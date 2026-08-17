# engines/ — Registro e convenções dos motores

Esta pasta centraliza as **convenções, o registro e os contratos base** compartilhados pelos
15 motores. As implementações de cada motor vivem em suas próprias pastas de nível superior
(por decisão de organização física — ver tabela abaixo).

## Onde vive cada motor

| # | Motor | Pasta |
|---|-------|-------|
| 1 | Intent | [`../intent/`](../intent/) |
| 2 | Conversation | [`../conversation/`](../conversation/) |
| 3 | Search | [`../search/`](../search/) |
| 4 | Product Index | [`../product-index/`](../product-index/) |
| 5 | Knowledge Graph | [`../knowledge/`](../knowledge/) |
| 6 | Recommendation | [`../recommendation/`](../recommendation/) |
| 7 | Ranking | [`../ranking/`](../ranking/) |
| 8 | Memory | [`../memory/`](../memory/) |
| 9 | Vision | [`../vision/`](../vision/) |
| 10 | Affiliate | [`../affiliate/`](../affiliate/) |
| 11 | Marketplace Connector | [`../connectors/`](../connectors/) |
| 12 | Product Ingestion | [`../ingestion/`](../ingestion/) |
| 13 | Price Intelligence | [`../pricing/`](../pricing/) |
| 14 | Analytics | [`../analytics/`](../analytics/) |
| 15 | Security | [`../security/`](../security/) |

## Anatomia padrão de um motor
Todo motor segue a mesma estrutura física:
```
<engine>/
├── README.md        # responsabilidade, o que NUNCA faz, contratos
├── domain/          # regras + entidades (núcleo puro)
├── application/     # casos de uso + portas
├── infrastructure/  # adaptadores concretos
└── contracts/       # DTOs e eventos públicos (única fronteira exposta)
```

## Regra mestra
Um motor só enxerga os `contracts/` de outro motor — nunca seu `domain/` ou
`infrastructure/`. Comunicação por eventos e contratos.

> Ver [../docs/MODULES.md](../docs/MODULES.md) e [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).
