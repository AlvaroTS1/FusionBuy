# tests/ — Estratégia de testes

Organização dos testes por nível. A prioridade da arquitetura é **testabilidade**: domínio
puro (sem infraestrutura) e comunicação por contratos tornam os motores testáveis
isoladamente.

## Subpastas
- `unit/` — domínio e casos de uso de cada motor, sem infraestrutura real (portas mockadas).
- `integration/` — motor + seus adaptadores de infraestrutura reais.
- `contract/` — verifica que emissores e assinantes respeitam os `contracts/` e o
  versionamento de eventos (evita quebra entre motores).
- `e2e/` — jornada ponta a ponta ("intenção → resposta") através da orquestração.

## Princípios
- Domínio testado sem tocar banco/LLM/rede.
- Testes de contrato são a rede de segurança do baixo acoplamento.
- Cada motor pode ser testado sem os demais (fronteiras claras).

## Fase 0
Sem testes implementados — a estrutura reflete a estratégia que guiará a Fase 1+.

> Ver [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) e [../docs/EVENTS.md](../docs/EVENTS.md).
