# ARCHITECTURE AUDIT — Fusion Commerce OS
**Fase 0.5 · Auditoria arquitetural independente**
Autor: Principal Software Architect (revisão adversarial)
Premissa: *toda a arquitetura pode estar errada.* Nenhuma implementação foi ou será iniciada.

---

## Sumário executivo

A fundação da Fase 0 é **coerente, bem documentada e alinhada aos princípios declarados**
(DDD, Clean Architecture, EDA). Porém, auditada com rigor para um horizonte de 10 anos,
centenas de milhões de produtos e bilhões de pesquisas, ela apresenta **três classes de
problema graves** que, se não corrigidas agora, forçarão reescrita:

1. **Over-decomposition prematura (velocidade vs. cerimônia).** 15 motores × 4 camadas antes
   de uma linha de código. Vários "motores" são, na verdade, estágios de um único pipeline
   (Search → Ranking → Recommendation) ou infraestrutura (Vector). Isso multiplica hops de
   rede, superfície de contrato e custo de manutenção sem benefício correspondente hoje.
2. **Caminho de leitura (hot path) síncrono e caro.** Uma única pesquisa atravessa ~6–8
   contextos (Intent → Knowledge → Memory → Search → Vector → Ranking → Recommendation →
   Affiliate). Com Knowledge Graph em graph DB no caminho quente e fusão multi-sinal por
   query, isso **não** entrega latência "instantânea" em escala de bilhões.
3. **Distributed monolith latente.** Envelope de evento, contratos e tipos de domínio
   compartilhados vivem em pacotes comuns (`shared/`, `packages/event-bus`) referenciados por
   todos. Uma mudança de schema força rebuild/deploy em lockstep — o oposto do
   desacoplamento pretendido.

Além disso, faltam **capacidades de plataforma inteiras** (Identidade cross-canal, AI
Gateway, Notificação/outbound, Entity Resolution, Oferta/Estoque, Consentimento/Privacidade,
Experimentação, Media pipeline, entrada de voz/ASR) e um artefato de DDD essencial: o
**Context Map** (relações e Anti-Corruption Layers entre os 15 contextos) **não existe**.

**Severidade global: ALTA.** A fundação é boa no papel, mas otimiza para uma escala futura
ao custo de riscos concretos de latência, custo e evolução. As correções abaixo são baratas
agora (só documentação) e caríssimas depois.

Legenda de severidade: 🔴 crítico · 🟠 alto · 🟡 médio · 🟢 baixo.

---

## 1. Pontos fortes da arquitetura

- **F1.** Separação interface ↔ núcleo bem articulada (`apps/` + `gateway/` como adaptadores).
  A intenção de neutralidade de canal está correta como princípio.
- **F2.** Neutralidade de IA via portas (`LlmPort`, `EmbeddingPort`) — direção certa para
  múltiplas LLMs e modelos locais.
- **F3.** Anatomia uniforme dos motores (`domain/application/infrastructure/contracts`)
  reduz carga cognitiva e impõe a regra da dependência **conceitualmente**.
- **F4.** Conhecimento fora do prompt (Knowledge Graph como fonte da verdade) — decisão
  madura, evita dependência de alucinação de LLM.
- **F5.** Integridade comercial explícita (ADR-008): monetização não enviesa mérito. Raro e
  valioso; deve ser preservado a todo custo.
- **F6.** Documentação de fronteiras ("o que o motor NUNCA faz") — ótima prática de DDD
  tática.
- **F7.** Persistência poliglota reconhecida; motores acessam via repositórios/portas.
- **F8.** Roadmap em fases com invariantes preservadas.

> Ressalva honesta: vários "pontos fortes" são **de intenção documentada**, não de mecanismo
> que os garanta. Sem enforcement (build/lint/context map), princípios viram folclore em
> ~6 meses. Ver §6 e §10.

---

## 2. Pontos fracos

- **W1 🔴 Ausência de Context Map (DDD).** Os 15 contextos declaram fronteiras, mas nenhum
  documento define a **relação** entre cada par (Customer/Supplier, Conformist, Anti-Corruption
  Layer, Shared Kernel, Published Language). Este é o artefato central de DDD estratégico e
  está faltando. Sem ele, tradução de modelos e ACLs ficam implícitas → vazamento de modelo.
- **W2 🔴 Shared Kernel inchado.** `shared/` guardando `AttributeSet`, `Money`, `ProductRef`,
  `KnowledgeRef`, envelope de evento e eventos transversais cria acoplamento global: mudar um
  VO compartilhado ricocheteia em todos os contextos. Shared Kernel deve ser minúsculo e
  fortemente governado; hoje é um depósito.
- **W3 🟠 `engines/` não contém engines.** É uma pasta "registro" enquanto os motores estão no
  nível raiz. Category error organizacional que confunde qualquer recém-chegado.
- **W4 🟠 `packages/` vs `shared/` sobrepostos.** Ambos hospedam código transversal; a
  distinção (kernel técnico vs. domínio compartilhado) é sutil e vai virar dumping ground.
- **W5 🟠 Layout raiz plano com 26 pastas.** Motores, infraestrutura, apps e docs no mesmo
  nível, sem agrupamento. Não escala organizacionalmente.
- **W6 🔴 Regra da dependência não é imposta.** Nada física/tecnicamente impede um motor de
  importar `domain/` de outro. É só texto. Arquitetura documentada ≠ arquitetura garantida.
- **W7 🟠 Fronteira Intent ↔ Conversation ambígua.** Slot-filling/desambiguação exige saber o
  que falta na intenção; isso mora entre os dois motores e vai gerar acoplamento chatty.
- **W8 🟠 Agregado `Product` gigante.** Identidade + atributos + dimensões + materiais +
  compatibilidade + mídia + embeddings + ofertas + qualidade num só agregado viola "small
  aggregates" e causa write amplification a cada mudança de preço/estoque/review.
- **W9 🟡 Modelo de resposta enviesado para chat.** `OutboundMessage { blocks[], actions[] }`
  é presentation-model de chat, não semântico — contradiz a promessa de prontidão para voz e
  computação espacial (ver §10, R-SPATIAL).
- **W10 🟡 Event Sourcing aplicado por analogia, não por necessidade** (ver §8/§15).

---

## 3. Riscos futuros (10 anos)

- **R1 🔴 Distributed monolith.** Contratos/eventos/tipos compartilhados como dependências de
  código → deploys em lockstep. O sistema herda o custo de microserviços sem a autonomia.
- **R2 🔴 Erosão arquitetural.** Sem enforcement, as fronteiras degradam; em 2–3 anos o
  "modular monolith" vira big ball of mud com nomes bonitos de pasta.
- **R3 🟠 Regressão silenciosa ao trocar de LLM/modelo.** Sem AI Gateway + harness de
  avaliação, substituir modelo (inevitável em 10 anos) muda comportamento sem ninguém notar.
- **R4 🟠 Conflito Event Sourcing × Direito ao Esquecimento.** LGPD/GDPR sobre stores
  append-only (Memory, Analytics) é genuinamente difícil; hoje é resolvido com um aceno
  ("tombstones"). Precisa de design real (crypto-shredding, particionamento por titular).
- **R5 🟠 Identidade cross-canal órfã.** "Mesmo cérebro em todo lugar" exige unificar o mesmo
  usuário entre WhatsApp/web/voz. Ninguém é dono disso hoje (`actor` é opaco). Sem isso, a
  Memory fragmenta por canal e a promessa central falha.
- **R6 🟡 Explosão de custo de embeddings.** Vetorizar centenas de milhões de produtos (texto
  + imagem) e reindexar a cada troca de modelo é um custo/latência massivo sem plano.
- **R7 🟡 Governança de conhecimento.** Knowledge Graph "amplo desde o nascimento" pode virar
  dívida de curadoria impossível de manter atualizada por humanos.

---

## 4. Gargalos prováveis

- **B1 🔴 Knowledge Graph no caminho quente.** Graph DBs escalam mal para leituras de alta
  QPS. Enriquecer *cada* query (bilhões) com travessia de grafo ao vivo é gargalo clássico.
  → Materializar expansões (cache/denormalização), não traversar por query.
- **B2 🔴 Fan-out por pesquisa.** Uma query toca Intent, Knowledge, Memory, Vector, índice
  léxico, Ranking (sinais de Pricing/Analytics). ~6–8 sistemas síncronos por request ×
  bilhões = orçamento de latência inviável sem colapsar o read path e cachear agressivamente.
- **B3 🟠 Assinantes universais.** Analytics **e** Memory consomem "todos os eventos".
  `search.executed` já é firehose; dois consumidores globais síncronos não escalam. Precisa de
  stream tiering/sampling e um backbone de streaming, não um event bus genérico.
- **B4 🟠 Write amplification no Product-Index** (agregado gigante, W8). Preço/estoque mudam
  em altíssima frequência e reescrevem o produto inteiro.
- **B5 🟡 Vision/Ingestion como picos de carga** já reconhecidos (filas), mas sem plano de
  throughput/custo para o volume-alvo.

---

## 5. Problemas de escalabilidade

- **S1 🔴 Nenhuma estratégia de caching de primeira classe.** "Cache quente" é vago. Para
  bilhões de buscas são load-bearing: cache de resultado de query, de expansão do KG, de
  embedding de query e de personalização. Todos indefinidos.
- **S2 🔴 Sem modelo de geo-distribuição / data residency.** Sistema global de 10 anos sem
  regiões, replicação ou residência de dados. Latência e conformidade (LGPD/GDPR/multi-país)
  ficam impossíveis de adaptar depois.
- **S3 🟠 Sharding/tenancy só mencionado, não desenhado.** "Particionar por
  marketplace/categoria/usuário" são eixos conflitantes; falta uma estratégia coerente.
- **S4 🟠 Ofertas > Produtos.** Com N sellers por produto, o volume real é de **ofertas**
  (preço/estoque/entrega), não de produtos. A arquitetura dimensiona "centenas de milhões de
  produtos" mas o número dominante são bilhões de ofertas — subdimensionado.
- **S5 🟠 Reindexação vetorial versionada** sem estratégia de namespace-por-versão + dual-write
  → migração de embeddings vira downtime/big bang.
- **S6 🟡 Ranking re-scoring** sobre top-N grande em tempo real sem orçamento definido.

---

## 6. Problemas de manutenção

- **M1 🔴 Sem enforcement da regra de dependência.** Precisa de fronteiras físicas de build
  (workspaces/módulos) + linter de arquitetura (ex.: regras de import) + testes de
  dependência em CI. Caso contrário, tudo aqui é sugestão.
- **M2 🟠 Cerimônia desproporcional ao estágio.** ~80 pastas de módulo (15×4 + infra) sem
  código. Custo alto de navegação/scaffolding para um time que ainda não validou o produto.
- **M3 🟠 Split de idioma na linguagem ubíqua.** Docs em PT, código presumivelmente em EN →
  drift de tradução dos termos de domínio ("pisada" vs. "stride"?). Definir glossário
  canônico bilíngue por contexto.
- **M4 🟡 Ausência de glossário por bounded context.** "Product" significa coisas diferentes
  em Ingestion/Index/Search/Recommendation sem mapa de tradução (ACL) explícito.
- **M5 🟡 Versionamento de contratos/eventos** descrito, mas sem schema registry nem
  ferramenta de compatibilidade → regras de versionamento não verificáveis.

---

## 7. Possíveis violações do SOLID

- **SO1 🟠 SRP macro super-aplicado / SRP micro violado.** Decompomos demais no nível de
  sistema (muitos motores) e de menos dentro de alguns:
  - **Security Engine** acumula authn + authz/policy + criptografia/segredos + auditoria +
    rate-limit = **5 responsabilidades**. Candidato a dividir (Policy/AuthZ ≠ Secrets/Crypto ≠
    Audit).
  - **Memory Engine** = perfil + histórico + inferência comportamental + gatilho de alerta.
- **SO2 🟠 DIP incompleto.** Portas existem (bom), mas o **event bus e o envelope
  compartilhados** são dependência concreta comum; contextos dependem de um detalhe de
  transporte/serialização compartilhado, não de uma abstração isolada por contexto.
- **SO3 🟡 OCP frágil.** Adicionar um novo motor ou connector exige tocar orquestração e
  possivelmente o shared kernel; não há mecanismo de extensão/plugin real (ver §11).
- **SO4 🟡 ISP.** Contratos como `SearchQuery` (retrieval + fusão semântica + filtros +
  facetas + paginação num só DTO) são "fat interfaces"; consumidores diferentes querem
  subconjuntos diferentes.

---

## 8. Possíveis violações do DDD

- **DD1 🔴 Falta o Context Map** (W1) — a violação estratégica mais séria.
- **DD2 🔴 Shared Kernel inflado** (W2) — anti-pattern quando grande e não-governado.
- **DD3 🟠 Agregados grandes** (W8, Product-Index) — viola "prefira agregados pequenos".
- **DD4 🟠 Modelos anêmicos por baixo, ricos só no papel.** Muitos DTOs de `contracts/`
  parecem estruturas de dados; risco de lógica de domínio migrar para "application" ou
  orquestração (Anemic Domain Model).
- **DD5 🟡 Ubiquitous language sem glossário por contexto** (M4).
- **DD6 🟡 Possível context mal-cortado: Recommendation vs. Ranking vs. Search.** Três
  contextos para um subdomínio coeso de "descoberta e decisão". Provável que sejam
  **um** Core Domain (Discovery) com módulos internos, não três Bounded Contexts.

---

## 9. Possíveis violações da Clean Architecture

- **CA1 🔴 Saga síncrona no hot path.** `services/orchestration` conhece a ordem e encadeia
  8+ contextos de forma síncrona no request do usuário. Funcionalmente é uma transação
  distribuída na leitura — frágil, lenta e difícil de degradar graciosamente.
- **CA2 🟠 Presentation model vazando para o core** (W9): `OutboundMessage` com blocks/actions
  é detalhe de entrega (chat) exposto como contrato de núcleo.
- **CA3 🟠 Envelope de evento no kernel compartilhado** acopla o domínio ao formato de
  transporte/serialização (deveria ser Published Language versionada de forma independente,
  não dependência de código comum).
- **CA4 🟡 Risco de dependência oculta via `shared/`** — se `shared/` contém regra (não só
  tipos), vira um caminho lateral que fura a regra da dependência.

---

## 10. Melhorias recomendadas

- **I1 🔴 Criar `docs/CONTEXT_MAP.md`** com a relação de cada par de contextos e onde há ACL.
  Entregável de maior ROI desta auditoria.
- **I2 🔴 Reagrupar o layout raiz** em áreas:
  `channels/` (apps+gateway) · `engines/<motor>/` (motores de verdade) ·
  `platform/` (core-kernel, event-backbone, ai-gateway, identity, security) ·
  `data/` (storage) · `docs/` · `tests/`. Elimina W3/W4/W5.
- **I3 🔴 Impor fronteiras** com workspaces + linter de arquitetura + testes de dependência em
  CI (M1). Sem isto, nada aqui se sustenta.
- **I4 🔴 Introduzir um AI Gateway** (roteamento, fallback, cache, controle de custo,
  versionamento de prompt, redação de PII antes de sair para LLM externa, harness de eval).
  Transforma "múltiplas LLMs/local" de promessa em capacidade governada (mitiga R3).
- **I5 🔴 Colapsar o read path.** Precomputar/cachear expansão de KG (B1), materializar
  read-models de busca (CQRS de verdade), e tornar a personalização um sinal
  pré-computado, não uma chamada síncrona à Memory por query (B2).
- **I6 🟠 Quebrar o agregado Product** em `Product` (catálogo estável), `Offer`
  (preço/estoque/entrega volátil, por seller) e `Enrichment` (embeddings/qualidade). Resolve
  W8/B4/S4.
- **I7 🟠 Tornar `OutboundMessage` semântico** (ex.: `DecisionResponse { recommendation,
  alternatives[], rationale, comparableAttributes[] }`) e mover blocks/actions para
  renderizadores por canal (R-SPATIAL). Adicionar **negociação de capacidade** do canal.
- **I8 🟠 Definir o Event Backbone** explicitamente (streaming + schema registry + tiering:
  eventos de domínio vs. stream comportamental de alto volume) em vez de um event bus genérico
  (B3, M5).
- **I9 🟡 Glossário por contexto** e política bilíngue (M3/M4).
- **I10 🟡 Design real de privacidade** sobre stores append-only: crypto-shredding e
  particionamento por titular (R4).

---

## 11. Motores que deveriam ser adicionados

Ordenados por criticidade. Todos são **capacidades reais e órfãs** hoje.

- **A1 🔴 Identity & Profile Engine** — resolução de identidade cross-canal (unificar o mesmo
  usuário entre WhatsApp/web/voz/AR). Sem ele, "mesmo cérebro em todo lugar" e a Memory
  quebram (R5). Distinto de Security (que faz authn/authz, não identidade de negócio).
- **A2 🔴 AI Gateway / Model Orchestration Engine** — ver I4. Hoje cada motor teria seu
  `LlmPort` sem governança central de custo/fallback/eval/PII.
- **A3 🔴 Offer & Availability Engine** — separar oferta/estoque/entrega volátil do catálogo
  (I6). É o volume dominante do sistema (S4).
- **A4 🟠 Notification / Outbound Engine** — mensageria proativa (alertas de preço, "voltou ao
  estoque"). Conversation é request-response; outbound iniciado pelo sistema não tem dono.
- **A5 🟠 Entity Resolution / Product Matching Engine** — casar o mesmo produto entre N
  marketplaces é um sistema difícil por si só em escala; hoje está escondido no Ingestion.
- **A6 🟠 Consent & Privacy Engine** — consentimento, retenção, residência, direito ao
  esquecimento coordenado (R4). Grande demais para ser subtópico de Security/Memory num
  horizonte de 10 anos e multi-país.
- **A7 🟠 Feedback / Signals Engine (ou stream explícito)** — hoje **não há loop de feedback
  do usuário** (👍/👎, "não era isso", cliques, conversões) como cidadão de primeira classe.
  Para um sistema que aprende por 10 anos, esta é uma omissão grave.
- **A8 🟡 Experimentation & Config Engine** — A/B, feature flags, tuning de pesos de ranking ao
  longo dos anos. Analytics ≠ experimentação.
- **A9 🟡 Media / Asset Engine** — ingestão, transcodificação, CDN, lifecycle de imagens.
  Hoje difuso entre Vision/object-store/Product-Index.
- **A10 🟡 Speech / ASR (entrada de voz)** — voz é listada como canal, mas quem faz
  STT/entendimento de áudio? Vision cobre imagem; áudio não tem dono. (Pode ser modalidade do
  AI Gateway, mas precisa ser nomeado.)
- **A11 🟢 Trust / Fraud / Reputation Engine** — o sinal "reputação" usado pelo Ranking não
  tem produtor; fraude de clique de afiliado e reviews falsos não têm dono.
- **A12 🟢 Localization / Region Engine** — i18n, FX/moeda, formatação regional para escala
  global (parcialmente coberto por Pricing/currency, mas não é dono).

---

## 12. Motores que deveriam ser removidos ou fundidos

- **X1 🟠 `vector/` NÃO é um bounded context.** É infraestrutura de busca. Fundir em
  `search/infrastructure` + porta `VectorStorePort` no platform. Remover como motor.
- **X2 🟠 Fundir Search + Ranking** em um único contexto **Retrieval** com duas etapas
  internas (retrieval + rerank). A separação atual cria hop de evento e fronteira falsa no
  hot path (DD6, CA1). Learning-to-rank quer os dois estágios juntos.
- **X3 🟡 Reenquadrar Recommendation.** Ou vira o *assembler* dentro do Core Domain de
  Discovery (podendo chamar Retrieval para complementos de bundle), ou some como contexto
  separado. Três contextos (Search/Ranking/Recommendation) para um subdomínio é over-split.
- **X4 🟠 Fundir Connectors + Ingestion** em um contexto **Integration / Data Onboarding** com
  **connectors como plugins** (não um único deployable acoplado). Marketplace e Affiliate
  connectors compartilham "integração de parceiro externo com credenciais + resolução de
  links" → considerar um **Connector Platform** comum com tipos de connector.
- **X5 🟢 Remover a pasta `engines/`** como "registro" (W3) — sua função vira o Context Map +
  o reagrupamento de I2.

> Resultado líquido sugerido: sair de 15 motores mal-cortados para **~10 contextos bem
> cortados + capacidades de plataforma**, evitando tanto o over-split quanto as lacunas.

---

## 13. Interfaces que deveriam mudar

- **P1 🔴 `LlmPort` por motor → AI Gateway.** A porta continua, mas atrás dela há um serviço
  central, não N integrações soltas (A2/I4).
- **P2 🟠 `OutboundMessage` → resposta semântica** + renderers por canal + negociação de
  capacidade (I7). É a mudança-chave para voz/AR/espacial.
- **P3 🟠 `VectorStorePort` com namespace-por-versão-de-modelo** de primeira classe (não
  versão em metadados), habilitando dual-write e migração sem big bang (S5).
- **P4 🟡 Repositórios do Product-Index** divididos por `Product`/`Offer`/`Enrichment` (I6).
- **P5 🟡 Portas de Security segmentadas** (`AuthNPort`, `PolicyPort`, `SecretsPort`,
  `AuditPort`) refletindo a divisão de responsabilidades (SO1).

---

## 14. Contratos que deveriam mudar

- **C1 🔴 `PurchaseIntent` precisa modelar intenção composta/multi-item.** "Montar escritório"
  = múltiplas categorias + restrições cruzadas + objetivos; hoje `category: KnowledgeRef`
  (singular) não comporta. Adicionar `goals[]`, `items[]`, `constraints (graph)`,
  `unresolvedAmbiguities[]`, `confidencePerSlot`.
- **C2 🟠 Separar `SearchQuery` em `RetrievalSpec` + `ScoringPolicy`** (ISP, SO4) — retrieval
  e política de valor são preocupações distintas com donos distintos.
- **C3 🟠 `IndexedProduct` fatiado** em `ProductCore` + `Offer[]`(referência) +
  `Enrichment` (I6/P4).
- **C4 🟡 Envelope de evento como Published Language versionada** independentemente do código
  compartilhado (CA3): schema em registry, não `import` comum.
- **C5 🟡 `AffiliateLink`/`CommissionRecord`** precisam de fonte de conversão explícita
  (postback de marketplace) — hoje a atribuição depende de eventos de conversão sem produtor
  definido.

---

## 15. Eventos que deveriam existir (e correções nos atuais)

Faltando (mínimo):
- **E1 🔴 `feedback.received`** (👍/👎, "não era isso", clique, dwell) — loop de aprendizado
  ausente (A7).
- **E2 🔴 `identity.resolved` / `identity.merged`** (A1/R5).
- **E3 🟠 `offer.changed` / `availability.changed`** — separado de `price.changed` (A3/I6).
- **E4 🟠 `notification.requested` / `notification.delivered` / `notification.failed`** (A4).
- **E5 🟠 `product.matched` / `duplicate.detected`** (A5).
- **E6 🟠 `consent.updated` / `data.erasure_requested`** (A6/R4).
- **E7 🟡 `model.invoked` / `ai.completion`** (custo, auditoria, eval — A2).
- **E8 🟡 `experiment.assigned` / `experiment.exposed`** (A8).
- **E9 🟡 `session.started` / `session.ended`** e **`review.ingested`** (sinal de qualidade).

Correções nos eventos atuais:
- **E10 🟠 Tiering.** Separar **eventos de domínio** (baixo volume, forte semântica) de
  **stream comportamental** (`search.executed`, cliques — altíssimo volume). Não podem
  compartilhar o mesmo backbone/garantias (B3).
- **E11 🟡 `correlationId` não basta para ordering** em escala; definir chave de partição por
  agregado e política de ordenação por stream, não "quando necessário".

---

## 16. Dependências desnecessárias

- **N1 🔴 Todos → `shared/` (kernel de domínio inchado)** (W2/DD2). Reduzir ao mínimo
  governado; mover VOs específicos de contexto para dentro do contexto.
- **N2 🟠 Todos → envelope/event-bus concretos** (CA3/SO2). Abstrair por contexto; publicar
  eventos como schema, não como tipo compartilhado.
- **N3 🟠 Intent → Knowledge no hot path (síncrono)** para slot-filling. Trocar por
  configuração de slots materializada/caching, evitando dependência quente Intent↔KG.
- **N4 🟡 Ranking → Analytics/Pricing/Memory síncronos.** Converter em **sinais
  pré-computados** consumidos localmente (read-model), não chamadas por query.
- **N5 🟡 Recommendation → Search implícito** para bundles (fronteira que a doc nega mas a
  realidade exige). Explicitar via reenquadramento X3.

---

## 17. Sugestões para simplificar a arquitetura

- **Y1.** **Menos contextos, melhor cortados:** fundir Search+Ranking (Retrieval), reenquadrar
  Recommendation, fundir Connectors+Ingestion, remover Vector como motor. (~15 → ~10.)
- **Y2.** **Começar como monólito modular de verdade**, com poucos módulos grossos e **seams**
  claros (contratos + eventos), extraindo microserviços só quando um seam doer de fato.
  Evita R1/M2 sem perder o caminho de escala.
- **Y3.** **Um único read-model de Discovery** (produto denormalizado + sinais + embeddings)
  para o hot path, alimentado assíncronamente por eventos — em vez de fan-out síncrono por
  query. Simplifica B1/B2/S1 de uma vez.
- **Y4.** **Plataforma vs. Domínio explícitos:** mover kernel, event-backbone, AI Gateway,
  Identity, Security, Notification para `platform/`; deixar `engines/` só com Core Domain
  (Discovery) e Supporting/Generic Subdomains. Clareza estratégica (Core vs. Supporting vs.
  Generic — que também está faltando na doc atual).
- **Y5.** **Event Sourcing só onde há necessidade real** (replay/auditoria de decisão). Pricing
  → time-series DB; Analytics → stream+warehouse; Conversation → state store simples com TTL.
  Mantém ES talvez só em Memory/Consent. Reduz complexidade acidental.
- **Y6.** **Adiar o que ainda não tem escala:** grafo materializado > graph DB até QPS exigir;
  um único vector store até a modalidade exigir separação. Provisionar o desenho, não a
  infraestrutura.

---

## 18. Roadmap arquitetural revisado

> Continua **sem implementação**. As fases abaixo são de **arquitetura/design**, corrigindo a
> ordem: fundação estratégica (context map, enforcement, seams) **antes** de tática.

**Fase 0.6 — Correções estratégicas de fundação (docs)**
- `CONTEXT_MAP.md` (I1/DD1) com relações e ACLs.
- Classificação Core / Supporting / Generic dos subdomínios (Y4).
- Reagrupamento de layout (I2) e decisão sobre fusões/remoções de motores (§12).
- Design do Event Backbone + tiering + schema registry (I8/E10).
- Decisão sobre AI Gateway (I4/A2) e Identity Engine (A1).

**Fase 0.7 — Contratos e fronteiras revisados (docs)**
- Reescrever contratos-chave: `PurchaseIntent` composta (C1), `RetrievalSpec`/`ScoringPolicy`
  (C2), `Product`/`Offer`/`Enrichment` (C3/I6), resposta semântica (C4/P2).
- Catálogo de eventos v2 incluindo os faltantes (§15).
- Design de privacidade sobre append-only (I10/R4).
- Definir política de enforcement de dependência (I3/M1) — a executar já na Fase 1.

**Fase 1 — Kernel + Plataforma (implementação começa aqui)**
- `platform/core-kernel`, event-backbone, AI Gateway (esqueleto), Identity, Security.
- **CI com testes de dependência/arquitetura desde o primeiro commit** (M1).

**Fase 2 — Core Domain: Discovery (read-model único)**
- Intent (com KG materializado, não hot-path graph), Retrieval (Search+Ranking fundidos),
  Recommendation como assembler. Read-model de Discovery alimentado por eventos (Y3).

**Fase 3 — Onboarding de dados**
- Integration/Connectors (plugins) + Ingestion + Entity Resolution + Offer/Availability.

**Fase 4 — Canal WhatsApp + Feedback loop**
- `channels/whatsapp`, Notification/outbound, `feedback.received` desde o início (A7/E1).

**Fase 5 — Inteligência comercial**
- Pricing (time-series), Affiliate (com fonte de conversão), Experimentation.

**Fase 6+ — Multimodal, escala e novos canais**
- Media/ASR, Vision aprofundado, geo-distribuição/residência, extração seletiva de
  microserviços pelos seams que doerem.

---

## Apêndice — Top 10 correções por ROI (fazer agora, custam só documentação)

| # | Correção | Resolve | Sev |
|---|----------|---------|-----|
| 1 | Criar Context Map + ACLs | DD1/W1 | 🔴 |
| 2 | Impor regra de dependência em CI | M1/W6/R2 | 🔴 |
| 3 | Colapsar o read path num read-model de Discovery | B1/B2/S1 | 🔴 |
| 4 | AI Gateway (governança de LLMs) | A2/R3 | 🔴 |
| 5 | Identity/Profile Engine cross-canal | A1/R5 | 🔴 |
| 6 | Quebrar Product em Product/Offer/Enrichment | W8/B4/S4 | 🟠 |
| 7 | Fundir Search+Ranking; reenquadrar Recommendation; remover Vector | DD6/X1-X3 | 🟠 |
| 8 | Resposta semântica + negociação de capacidade (voz/AR) | W9/P2 | 🟠 |
| 9 | Event backbone com tiering + eventos faltantes (feedback!) | B3/A7/§15 | 🟠 |
| 10 | Encolher Shared Kernel + Published Language versionada | W2/CA3 | 🟠 |

---

**Conclusão da auditoria.** A fundação não precisa ser jogada fora, mas **não deve avançar
para implementação como está**. As três correções estruturais (read-path colapsado,
fronteiras impostas, contextos re-cortados) e as capacidades órfãs (Identity, AI Gateway,
Offer, Feedback, Notification, Consent) precisam entrar **agora**, na fase de papel, onde
custam apenas edição de Markdown — não daqui a três anos, onde custariam uma reescrita.

Ver também: [ARCHITECTURE.md](ARCHITECTURE.md) · [MODULES.md](MODULES.md) · [EVENTS.md](EVENTS.md) · [ROADMAP.md](ROADMAP.md) · [TECH_DECISIONS.md](TECH_DECISIONS.md)
