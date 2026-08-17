# ROADMAP — Fusion Commerce OS

Evolução em fases. Cada fase entrega valor sem violar os princípios: interface neutra,
motores independentes, conhecimento fora do prompt.

> **Estamos na Fase 0.** Nada além de arquitetura e documentação foi produzido.

## Fase 0 — Fundação Arquitetural *(atual)*
- ✅ Estrutura do projeto e organização modular.
- ✅ Definição dos 15 motores e suas fronteiras.
- ✅ Documentação completa (`docs/`).
- ✅ Modelo de eventos, contratos e persistência (conceitual).
- ❌ Nenhuma implementação de lógica, interface, banco ou API.

**Saída:** fundação aprovada, pronta para implementação.

## Fase 1 — Kernel e Contratos
- `packages/core-kernel`: tipos base, portas (`LlmPort`, `VectorStorePort`, `EventBusPort`).
- `packages/event-bus`: barramento in-process.
- `contracts/` de cada motor definidos e versionados.
- Testes de contrato (`tests/contract`).

## Fase 2 — Núcleo mínimo de descoberta (texto)
- Intent Engine (texto) + Conversation Engine (fluxo básico).
- Knowledge Graph semeado em poucas categorias piloto.
- Product Index + Ingestion de um primeiro feed.
- Search (textual + vetorial) + Ranking (sinais básicos).
- Orquestração do fluxo "intenção → resposta".

## Fase 3 — Canal WhatsApp (primeiro canal real)
- `apps/whatsapp` + `gateway/whatsapp`.
- Security Engine na borda (auth de canal, rate limit, auditoria).
- Analytics capturando o funil completo.
- **Marco:** primeira jornada de compra real, ponta a ponta, por texto.

## Fase 4 — Multimodalidade e Memória
- Vision Engine ("igual a essa foto") + busca multimodal.
- Memory Engine aprendendo preferências.
- Recommendation Engine com composição por compatibilidade (bundles).

## Fase 5 — Inteligência comercial
- Price Intelligence (histórico, deals honestos, alertas).
- Affiliate Engine (links, comissões, atribuição) — sem viés de ranqueamento.
- Múltiplos Connectors de marketplace.

## Fase 6 — Escala e novos canais
- Web e Mobile sobre o mesmo núcleo.
- Extração de motores pesados (Vision, Ingestion, Search) para serviços independentes.
- Ampliação do Knowledge Graph para todas as categorias-alvo.

## Fase 7+ — Futuro
- APIs públicas / plataforma para terceiros.
- Assistentes de voz, Smart TVs.
- Computação espacial, óculos inteligentes, agentes autônomos de compra.
- Modelos locais de LLM/visão onde fizer sentido (custo, latência, privacidade).

## Princípio de evolução

Cada fase respeita as invariantes:
1. A interface nunca entra na lógica.
2. Um motor nunca assume a responsabilidade de outro.
3. Conhecimento vive no Knowledge Graph, não no prompt.
4. Trocar LLM ou adicionar canal não reescreve o núcleo.

Ver também: [VISION.md](VISION.md) · [ARCHITECTURE.md](ARCHITECTURE.md)
