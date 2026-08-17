# DECISÕES TÉCNICAS (ADRs) — Fusion Commerce OS

Registro de decisões arquiteturais (Architecture Decision Records). Cada ADR captura
**contexto, decisão e consequências**. Decisões de Fase 0 são de **princípio**; escolhas de
produto concreto (qual banco, qual LLM) são deliberadamente adiadas para não acoplar a
fundação a um fornecedor.

Formato: `ADR-NNN` · Status: Aceito | Proposto | Substituído.

---

## ADR-001 — Interface totalmente desacoplada do núcleo
**Status:** Aceito
**Contexto:** o sistema deve rodar em WhatsApp hoje e em dispositivos ainda inexistentes.
**Decisão:** a lógica vive nos motores; canais são adaptadores (`apps/` + `gateway/`) que só
falam contratos/DTOs.
**Consequências:** adicionar canal não muda motores; testes de núcleo independem de UI.

## ADR-002 — Arquitetura de motores (bounded contexts) com responsabilidade única
**Status:** Aceito
**Contexto:** evitar um "cérebro monolítico" acoplado.
**Decisão:** 15 motores independentes; cada um só expõe `contracts/`; comunicação por eventos.
**Consequências:** alta coesão, baixo acoplamento; cada motor extraível para microserviço.

## ADR-003 — Conhecimento fora do prompt (Knowledge Graph)
**Status:** Aceito
**Contexto:** LLMs alucinam e não são auditáveis como fonte de verdade de produto.
**Decisão:** conhecimento estruturado e versionado no Knowledge Graph; a LLM apenas
interpreta/expande, nunca é a base de conhecimento.
**Consequências:** conhecimento auditável e evolutivo; menos dependência do modelo.

## ADR-004 — Neutralidade de IA via `LlmPort`
**Status:** Aceito
**Contexto:** múltiplas LLMs e modelos locais ao longo de 10 anos.
**Decisão:** toda chamada de IA passa por portas; provedores são adaptadores intercambiáveis.
**Consequências:** trocar/rodar modelo local = trocar adaptador, zero mudança de domínio.

## ADR-005 — Event-Driven + CQRS + Event Sourcing seletivo
**Status:** Aceito
**Contexto:** integração desacoplada e histórico como produto em alguns domínios.
**Decisão:** eventos como integração padrão; CQRS onde há assimetria leitura/escrita;
Event Sourcing em Memory, Pricing, Analytics e Conversation.
**Consequências:** rastreabilidade (`correlationId`), reprocessamento, complexidade extra
gerida por convenções (envelope, idempotência).

## ADR-006 — Modular Monolith primeiro, Microservices depois
**Status:** Aceito
**Contexto:** velocidade inicial sem hipotecar a escala futura.
**Decisão:** deploy único com fronteiras físicas rígidas; extração posterior sem mudar
contratos (só o transporte de eventos muda).
**Consequências:** simplicidade agora, caminho claro de escala sem reescrita.

## ADR-007 — Persistência poliglota atrás de repositórios
**Status:** Aceito
**Contexto:** necessidades distintas (transacional, vetorial, grafo, série temporal, mídia).
**Decisão:** cada preocupação usa o store adequado; motores acessam via portas/repositórios.
**Consequências:** cada motor dono do seu dado; sem JOIN entre domínios; troca de tecnologia
isolada.

## ADR-008 — Monetização sem viés de mérito
**Status:** Aceito
**Contexto:** confiança é o ativo central; afiliados podem corromper resultados.
**Decisão:** Ranking e Recommendation decidem por valor ao usuário; Affiliate atua **após** a
decisão. Comissão nunca é sinal de ordenação.
**Consequências:** resultados confiáveis; monetização separada e auditável.

## ADR-009 — Segurança na borda, privacidade por design
**Status:** Aceito
**Contexto:** dados sensíveis (memória do usuário, imagens) e múltiplos canais.
**Decisão:** todo acesso passa pelo Security Engine; minimização de dados; auditoria
append-only; direito ao esquecimento coordenado com Memory.
**Consequências:** conformidade e confiança desde o início.

## Decisões deliberadamente adiadas (Fase 0)
Estas **não** são decididas agora, para não acoplar a fundação:
- Linguagem(ns)/runtime de implementação dos motores.
- Produto específico de banco relacional, vector DB e graph DB.
- Provedor(es) de LLM e de embeddings.
- Plataforma de mensageria para a fase de microserviços.
- Infraestrutura de deploy/cloud.

Serão registradas como novos ADRs quando a implementação começar (Fase 1+).

Ver também: [ARCHITECTURE.md](ARCHITECTURE.md) · [DATABASE.md](DATABASE.md) · [ROADMAP.md](ROADMAP.md)
