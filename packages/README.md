# packages/ — Bibliotecas compartilhadas (Kernel)

Bibliotecas transversais reutilizadas por todos os motores. **Não contêm regra de negócio de
nenhum domínio específico** e **não dependem de nenhum motor**.

## Subpastas
- `core-kernel/` — fundação: tipos base (`Entity`, `AggregateRoot`, `ValueObject`,
  `DomainEvent`, `Result<T>`) e portas de abstração (`LlmPort`, `VectorStorePort`,
  `GraphStorePort`, `EventBusPort`, `EmbeddingPort`), `Clock`, `IdGenerator`, `UnitOfWork`.
- `event-bus/` — implementação do barramento de eventos (in-process → mensageria distribuída
  sem mudar contratos).
- `dto/` — DTOs compartilhados entre borda e orquestração.
- `utils/` — utilitários puros, sem estado de domínio.

## Regra de dependência
```
motores  ─►  packages/core-kernel        (permitido)
packages ─►  motores                      (PROIBIDO)
```

O kernel é a única dependência comum a todos os motores — e não conhece nenhum deles.

> Ver [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) (seções Kernel e Portas).
