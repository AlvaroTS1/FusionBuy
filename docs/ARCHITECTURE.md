# ARQUITETURA — Fusion Commerce OS

Este documento define a arquitetura definitiva do sistema. É a referência técnica mestre.

## 1. Estilos arquiteturais adotados

| Estilo | Aplicação no Fusion |
|--------|---------------------|
| **Domain Driven Design** | Cada motor é um *bounded context* com linguagem ubíqua própria. |
| **Clean Architecture** | Regra da dependência: domínio no centro, infraestrutura na borda. |
| **SOLID** | Especialmente SRP (1 motor = 1 responsabilidade) e DIP (portas/adaptadores). |
| **Event Driven** | Motores integram por eventos assíncronos, não por chamadas diretas. |
| **CQRS** | Separação de comandos (escrita) e queries (leitura) onde há assimetria. |
| **Event Sourcing** | Onde o histórico é o produto (Memory, Pricing, Analytics, Conversation). |
| **Modular Monolith** | Um deploy inicial, fronteiras rígidas, pronto para virar microserviços. |
| **Hexagonal (Ports & Adapters)** | Toda dependência externa (LLM, DB, vetor) é uma porta. |

## 2. A regra da dependência

```
        infrastructure  ──►  application  ──►  domain
        (adapters)           (use cases)       (regras + entidades)
             ▲                                       ▲
             └──────────── contracts ◄───────────────┘
                       (interfaces/portas)
```

- **domain/** — entidades, agregados, value objects, regras invariantes. Não importa nada
  de fora. Não conhece banco, LLM, framework ou canal.
- **application/** — casos de uso, orquestração interna do motor, portas (interfaces).
- **infrastructure/** — adaptadores concretos (DB, LLM, vetor, mensageria) que implementam
  as portas de `application`.
- **contracts/** — DTOs e eventos públicos do motor: o **único** ponto que outros motores
  podem tocar.

> Regra de ouro: um motor **só** enxerga os `contracts/` de outro motor. Nunca seu domínio,
> nunca sua infraestrutura.

## 3. Anatomia de um motor

Cada um dos 15 motores segue a mesma anatomia física:

```
<engine>/
├── README.md            # responsabilidade, o que NUNCA faz, contratos
├── domain/              # entidades, VOs, regras (núcleo puro)
├── application/         # casos de uso + portas (interfaces)
├── infrastructure/      # adaptadores concretos
└── contracts/           # DTOs e eventos públicos (fronteira do motor)
```

Isso garante que qualquer engenheiro, em qualquer motor, encontra a mesma estrutura mental.

## 4. Comunicação entre motores

Três mecanismos, todos desacoplados:

1. **Eventos de domínio (assíncrono, padrão)** — via `packages/event-bus`. Ex.: o Search
   Engine emite `SearchExecuted`; o Analytics Engine reage sem que o Search saiba dele.
2. **Contratos de query (síncrono, quando inevitável)** — via portas. Ex.: Orchestration
   pede ao Search um `RankedResultSet`. A chamada é a uma **interface**, resolvida por
   injeção de dependência.
3. **Comandos** — solicitações explícitas de mudança de estado, idempotentes quando possível.

Nenhum motor faz `import` da implementação de outro. Ver [EVENTS.md](EVENTS.md).

## 5. Orquestração vs. Coreografia

- **Coreografia (preferencial):** motores reagem a eventos de forma autônoma. Usado para
  efeitos colaterais (analytics, memória, alertas de preço).
- **Orquestração (quando há um fluxo de negócio):** `services/orchestration` conduz um caso
  de uso que atravessa vários motores (ex.: "responder a uma intenção de compra"). A
  orquestração conhece a **ordem**, mas não a **implementação** dos motores.

## 6. O Kernel (`packages/core-kernel`)

Fundação compartilhada, sem regra de negócio de nenhum domínio específico:

- Tipos base: `Entity`, `AggregateRoot`, `ValueObject`, `DomainEvent`, `Result<T>`.
- Abstrações de porta: `LlmPort`, `VectorStorePort`, `GraphStorePort`, `EventBusPort`.
- `Clock`, `IdGenerator`, `UnitOfWork`.

O kernel é a única dependência que todos os motores compartilham — e ele **não** depende de
nenhum motor.

## 7. Neutralidade de IA (porta `LlmPort`)

```
application (motor) ──► LlmPort (interface) ◄── infrastructure
                                                 ├── OpenAiAdapter
                                                 ├── AnthropicAdapter
                                                 ├── GeminiAdapter
                                                 └── LocalModelAdapter
```

Regras nunca vivem no prompt. A LLM recebe entradas estruturadas e devolve saídas
estruturadas (function calling / JSON schema). O motor valida e aplica as regras.

## 8. Persistência poliglota

Cada necessidade usa o armazenamento certo (ver [DATABASE.md](DATABASE.md)):

| Necessidade | Tecnologia (categoria) | Pasta |
|-------------|------------------------|-------|
| Estado transacional | Relacional (Postgres) | `storage/postgres` |
| Busca vetorial/semântica | Vector DB | `storage/vector-db`, `vector/` |
| Conhecimento e relações | Graph DB | `storage/graph-db`, `knowledge/` |
| Cache e sessões quentes | Cache em memória | `storage/cache` |
| Imagens e mídias | Object storage | `storage/object-store` |
| Histórico/eventos | Event store | (Event Sourcing) |

Motores nunca acessam storage diretamente: acessam **repositórios** (portas) implementados
em `infrastructure/`.

## 9. Escalabilidade e evolução

- **Stateless na borda:** gateways e orquestração escalam horizontalmente.
- **Motores independentes:** cada um extraível para microserviço sem tocar contratos.
- **Idempotência e eventos versionados:** ver [EVENTS.md](EVENTS.md).
- **Backpressure e filas:** ingestion e vision são cargas pesadas, processadas de forma
  assíncrona e escalável.

## 10. Requisitos não-funcionais alvo

| Requisito | Meta |
|-----------|------|
| Durabilidade da arquitetura | ≥ 10 anos |
| Usuários simultâneos | dezenas de milhões |
| Produtos indexados | centenas de milhões |
| Pesquisas | bilhões |
| Latência de resposta conversacional | percepção "instantânea" na borda |
| Substituição de LLM | troca de adaptador, zero mudança de domínio |
| Adição de canal | novo `app` + `gateway`, zero mudança nos motores |

## 11. Decisões arquiteturais registradas

Decisões e trade-offs formais ficam em [TECH_DECISIONS.md](TECH_DECISIONS.md) (ADRs).

Ver também: [SYSTEM_OVERVIEW.md](SYSTEM_OVERVIEW.md) · [MODULES.md](MODULES.md) · [EVENTS.md](EVENTS.md) · [DATABASE.md](DATABASE.md)
