# services/ — Orquestração e runtimes

Serviços de aplicação que **coordenam** motores para realizar casos de uso de negócio, e
runtimes de processos de longa duração. Conhecem a **ordem** de um fluxo, nunca a
**implementação** dos motores.

## Subpastas
- `orchestration/` — orquestra o fluxo "intenção → resposta" atravessando vários motores
  (Vision → Intent → Conversation → Knowledge → Memory → Search → Ranking → Recommendation →
  Affiliate). Usa apenas `contracts/` dos motores.
- `ingestion-runtime/` — processo de longa duração que dispara e supervisiona a importação
  (Connectors → Ingestion → Product Index) com filas e backpressure.

## Orquestração vs. Coreografia
- **Orquestração** (aqui): fluxos de negócio explícitos.
- **Coreografia** (via eventos): efeitos colaterais desacoplados (Analytics, Memory, alertas).

## Não faz
- ❌ Regras de domínio (vivem nos motores). ❌ Lógica de canal (vive em gateway/apps).

> Ver [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) e [../docs/SYSTEM_OVERVIEW.md](../docs/SYSTEM_OVERVIEW.md).
