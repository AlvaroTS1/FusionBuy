# VISÃO GERAL DO SISTEMA — Fusion Commerce OS

## 1. O sistema em camadas

O Fusion Commerce OS é organizado em **quatro camadas** com dependências que apontam sempre
para dentro (regra da dependência da Clean Architecture):

```
┌─────────────────────────────────────────────────────────────────────────┐
│  CAMADA 1 · CANAIS (apps/)                                                │
│  WhatsApp · Web · Mobile · API · Voz · TV · AR/VR                         │
│  Não contêm lógica de negócio. Apenas traduzem entrada/saída ↔ contratos. │
└───────────────────────────────────┬───────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼───────────────────────────────────────┐
│  CAMADA 2 · BORDA (gateway/ + services/orchestration)                       │
│  Autenticação de canal, rate limit, tradução para comandos/queries,         │
│  orquestração de casos de uso entre motores.                                │
└───────────────────────────────────┬───────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼───────────────────────────────────────┐
│  CAMADA 3 · MOTORES (os 15 engines)                                         │
│  O cérebro. Cada motor = 1 bounded context com responsabilidade única.      │
│  Comunicam-se por eventos e contratos, nunca por implementações.            │
└───────────────────────────────────┬───────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼───────────────────────────────────────┐
│  CAMADA 4 · INFRAESTRUTURA (storage/, vector/, packages/)                   │
│  Postgres · Vector DB · Graph DB · Cache · Object Store · Event Bus         │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 2. Fluxo de uma intenção (exemplo end-to-end)

Usuário no WhatsApp: *"Quero um tênis para corrida até 500 reais"* + foto de um modelo.

```
1. apps/whatsapp        recebe mensagem + imagem, cria um "InboundMessage" (DTO)
2. gateway/whatsapp     valida, normaliza, aplica segurança de canal
3. orchestration        abre/retoma uma sessão de conversa
4. Vision Engine        extrai atributos da foto (cor, tipo, formato, logo)
5. Intent Engine        produz uma "PurchaseIntent" estruturada
                        {categoria: tênis_corrida, preço_max: 500, atributos: {...}}
6. Conversation Engine  decide se falta informação; se sim, pergunta; se não, segue
7. Knowledge Graph      enriquece a intenção (drop, amortecimento, pisada, marcas afins)
8. Memory Engine        injeta preferências do usuário (numeração, marcas favoritas)
9. Search Engine        executa busca híbrida (texto + vetorial) no Product Index
10. Ranking Engine      ordena por valor real (preço, reputação, entrega, afinidade)
11. Recommendation      seleciona/monta a recomendação final
12. Affiliate Engine    resolve links e comissões
13. orchestration       monta a resposta (DTO neutro de saída)
14. gateway/whatsapp    traduz o DTO para mensagem de WhatsApp
15. Analytics Engine    registra eventos ao longo de todo o fluxo (assíncrono)
```

Cada seta acima é um **contrato** ou um **evento**, nunca uma dependência direta de código.

## 3. Comandos, Queries e Eventos (CQRS + EDA)

- **Comandos** alteram estado: `RegisterUserPreference`, `IngestProductFeed`.
- **Queries** leem estado: `SearchProducts`, `GetPriceHistory`.
- **Eventos** notificam fatos ocorridos: `IntentDetected`, `ProductIndexed`,
  `SearchExecuted`, `RecommendationDelivered`.

Motores reagem a eventos de forma assíncrona e desacoplada. Ver [EVENTS.md](EVENTS.md).

## 4. Neutralidade de interface

Nenhum motor conhece WhatsApp, HTTP ou qualquer canal. Motores conhecem apenas:

- DTOs de entrada (ex.: `PurchaseIntent`, `ImageAttributes`).
- DTOs de saída (ex.: `RankedResultSet`, `RecommendationBundle`).

Adicionar um novo dispositivo = adicionar um novo `app` + um `gateway`. **Zero** mudança
nos motores.

## 5. Neutralidade de IA

A LLM é um **detalhe de infraestrutura** por trás de uma porta (`LlmPort`). Trocar de
provedor (ou usar um modelo local) é uma troca de adaptador. Nenhuma regra de negócio vive
na LLM: regras vivem nos motores, conhecimento vive no Knowledge Graph.

## 6. Modular Monolith → Microservices

Cada motor é um módulo com fronteira física (pasta, contratos, eventos). Inicialmente todos
rodam no mesmo processo (monolito modular). Quando um motor precisar escalar de forma
independente, ele é extraído para um serviço próprio **sem reescrever** seus contratos —
apenas o transporte dos eventos muda (in-process → mensageria).

## 7. Onde o quê vive

| Preocupação | Onde vive | Onde NÃO vive |
|-------------|-----------|---------------|
| Intenção | Intent Engine | Interface, LLM |
| Conhecimento de produto | Knowledge Graph | Prompt, LLM |
| Produtos e atributos | Product Index | Prompt |
| Preferências do usuário | Memory Engine | Interface |
| Regras de negócio | Motores (domain) | Interface, LLM |
| Tradução de canal | gateway/ + apps/ | Motores |
| Persistência | storage/ | Domain dos motores |

Ver também: [ARCHITECTURE.md](ARCHITECTURE.md) · [MODULES.md](MODULES.md) · [EVENTS.md](EVENTS.md)
