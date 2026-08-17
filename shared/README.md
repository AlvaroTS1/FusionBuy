# shared/ — Conceitos transversais de domínio

Tipos e conceitos **compartilhados entre motores** que são de natureza de domínio (não
infraestrutura). Diferente de `packages/`, que hospeda o kernel técnico e utilitários.

## Subpastas
- `types/` — tipos comuns (identificadores, referências como `KnowledgeRef`, `ProductRef`,
  `VectorRef`, `MediaRef`).
- `errors/` — erros de domínio semânticos e o tipo `Result<T>` de retorno de casos de uso.
- `events/` — envelope padrão de `DomainEvent` e definições de eventos transversais.
- `value-objects/` — VOs reutilizáveis (dinheiro/`Money`, `PriceBand`, `AttributeSet`, cor,
  dimensões).

## Regra
`shared/` não pode depender de nenhum motor. Motores dependem de `shared/`, nunca o inverso.
Mantém baixo acoplamento e vocabulário comum (linguagem ubíqua transversal).

> Ver [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) e [../docs/EVENTS.md](../docs/EVENTS.md).
