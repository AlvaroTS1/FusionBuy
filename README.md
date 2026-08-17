# Fusion Commerce OS

> O primeiro **Sistema Operacional de Comércio Inteligente** — um cérebro universal de
> descoberta, comparação, recomendação e decisão de compra.

O Fusion Commerce OS **não é** um chatbot, **não é** um e-commerce e **não é** um sistema
de afiliados. É a fundação de um sistema operacional comercial cuja inteligência é
totalmente independente da interface. O mesmo núcleo atenderá WhatsApp, Android, iOS, Web,
APIs, assistentes de voz, Smart TVs, computação espacial, óculos inteligentes e dispositivos
que ainda não existem.

## Princípio Fundamental

**A interface nunca faz parte da lógica.** Existe um único cérebro. Todos os clientes
consomem exatamente o mesmo núcleo através de contratos bem definidos.

```
┌────────────────────────────────────────────────────────────────────┐
│  CANAIS (interfaces intercambiáveis)                                 │
│  WhatsApp · Web · Android · iOS · Voz · TV · AR/VR · APIs            │
└──────────────────────────────┬─────────────────────────────────────┘
                               │  (apenas contratos / DTOs)
┌──────────────────────────────▼─────────────────────────────────────┐
│  GATEWAY  →  ORCHESTRATION                                           │
└──────────────────────────────┬─────────────────────────────────────┘
                               │  (eventos + comandos + queries)
┌──────────────────────────────▼─────────────────────────────────────┐
│  MOTORES (responsabilidade única, baixo acoplamento)                │
│  Intent · Conversation · Search · Product-Index · Knowledge         │
│  Recommendation · Ranking · Memory · Vision · Affiliate             │
│  Connectors · Ingestion · Pricing · Analytics · Security            │
└──────────────────────────────┬─────────────────────────────────────┘
                               │
┌──────────────────────────────▼─────────────────────────────────────┐
│  STORAGE  ·  VECTOR  ·  GRAPH  ·  CACHE  ·  OBJECT STORE            │
└────────────────────────────────────────────────────────────────────┘
```

## Status

**Fase 0 — Fundação Arquitetural.** Este repositório contém **apenas arquitetura,
documentação e organização modular**. Nenhuma lógica de negócio, interface, banco de dados
ou API foi implementada ainda. A implementação começa somente após a fundação estar completa
e aprovada.

## Os 15 Motores

| # | Motor | Responsabilidade única | Pasta |
|---|-------|------------------------|-------|
| 1 | Intent Engine | Compreender a intenção de compra | [`intent/`](intent/) |
| 2 | Conversation Engine | Gerir fluxo, estado, contexto e histórico | [`conversation/`](conversation/) |
| 3 | Search Engine | Busca textual, vetorial, híbrida, multimodal | [`search/`](search/) |
| 4 | Product Index Engine | Índice de produtos com atributos profundos | [`product-index/`](product-index/) |
| 5 | Knowledge Graph | Conhecimento de categorias, relações, compatibilidades | [`knowledge/`](knowledge/) |
| 6 | Recommendation Engine | Recomendar (nunca interpretar, nunca buscar) | [`recommendation/`](recommendation/) |
| 7 | Ranking Engine | Ordenar resultados | [`ranking/`](ranking/) |
| 8 | Memory Engine | Aprender preferências do usuário | [`memory/`](memory/) |
| 9 | Vision Engine | Extrair atributos de imagens | [`vision/`](vision/) |
| 10 | Affiliate Engine | Programas de afiliados, links, comissões | [`affiliate/`](affiliate/) |
| 11 | Marketplace Connector Engine | Conectores por marketplace | [`connectors/`](connectors/) |
| 12 | Product Ingestion Engine | Importação automática (feeds/APIs) | [`ingestion/`](ingestion/) |
| 13 | Price Intelligence Engine | Histórico, promoções, alertas, tendências | [`pricing/`](pricing/) |
| 14 | Analytics Engine | Eventos, conversões, inteligência analítica | [`analytics/`](analytics/) |
| 15 | Security Engine | Permissões, autenticação, criptografia, auditoria | [`security/`](security/) |

## Documentação

Toda a fundação está documentada em [`docs/`](docs/). Comece por:

1. [VISION.md](docs/VISION.md) — a visão de 10 anos
2. [MISSION.md](docs/MISSION.md) — a missão
3. [SYSTEM_OVERVIEW.md](docs/SYSTEM_OVERVIEW.md) — visão geral do sistema
4. [ARCHITECTURE.md](docs/ARCHITECTURE.md) — a arquitetura definitiva
5. [MODULES.md](docs/MODULES.md) — os motores em detalhe
6. [ROADMAP.md](docs/ROADMAP.md) — o plano de evolução

## Regras de Ouro

- A IA é **um componente**, nunca o produto. O produto é o sistema operacional.
- Nenhum conhecimento vive dentro de um prompt. Conhecimento vive no Knowledge Graph.
- Nenhum motor executa a responsabilidade de outro motor.
- Toda comunicação entre motores ocorre por **contratos**, eventos e DTOs — nunca por
  chamadas diretas a implementações.
- Arquitetura preparada para **10 anos**, dezenas de milhões de usuários, centenas de
  milhões de produtos e bilhões de pesquisas.
