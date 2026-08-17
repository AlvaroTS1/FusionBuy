# MÓDULOS / MOTORES — Fusion Commerce OS

Este documento detalha os 15 motores. Cada motor é um **bounded context** com
responsabilidade única. A regra mestra: **um motor nunca faz o trabalho de outro.**

Legenda:
- **Faz** — a responsabilidade única do motor.
- **Nunca faz** — fronteiras explícitas (o que pertence a outro motor).
- **Consome** — contratos/eventos de entrada.
- **Produz** — contratos/eventos de saída.

---

## 1. Intent Engine — [`intent/`](../intent/)

- **Faz:** transformar linguagem/contexto/atributos de imagem em uma `PurchaseIntent`
  estruturada (categoria, restrições, objetivos, orçamento, atributos desejados).
- **Nunca faz:** pesquisar produtos, responder mensagens, conhecer lojas ou marketplaces.
- **Consome:** `InboundUtterance`, `ImageAttributes` (do Vision), contexto de conversa.
- **Produz:** `PurchaseIntent`, evento `IntentDetected`.
- Doc: — (coberto aqui e em [KNOWLEDGE_GRAPH.md](KNOWLEDGE_GRAPH.md) para enriquecimento).

## 2. Conversation Engine — [`conversation/`](../conversation/)

- **Faz:** gerir fluxo, estado, contexto e histórico da conversa; decidir quando perguntar,
  confirmar ou avançar; manter a sessão.
- **Nunca faz:** pesquisar produtos, interpretar intenção (delega ao Intent), recomendar.
- **Consome:** `PurchaseIntent`, `InboundMessage`, resultados dos demais motores.
- **Produz:** `ConversationState`, `OutboundMessage` (neutro de canal), evento `TurnCompleted`.

## 3. Search Engine — [`search/`](../search/)

- **Faz:** busca textual, vetorial, híbrida, semântica e multimodal sobre o Product Index.
- **Nunca faz:** interpretar linguagem natural crua, ranquear resultado final, recomendar.
- **Consome:** `SearchQuery` (derivada da intenção + conhecimento).
- **Produz:** `ResultSet` (bruto, não ordenado por valor), evento `SearchExecuted`.
- Doc: [SEARCH_ENGINE.md](SEARCH_ENGINE.md), [VECTOR_SEARCH.md](VECTOR_SEARCH.md).

## 4. Product Index Engine — [`product-index/`](../product-index/)

- **Faz:** manter o índice de produtos com **atributos extremamente detalhados** (não apenas
  nome): specs, dimensões, materiais, compatibilidades, mídia, disponibilidade.
- **Nunca faz:** buscar (isso é do Search), decidir ordem, importar feeds (isso é Ingestion).
- **Consome:** `NormalizedProduct` (do Ingestion), embeddings (do Vector).
- **Produz:** `IndexedProduct`, evento `ProductIndexed`.
- Doc: [PRODUCT_INDEX.md](PRODUCT_INDEX.md).

## 5. Knowledge Graph — [`knowledge/`](../knowledge/)

- **Faz:** armazenar **conhecimento** (não milhões de produtos): categorias, tecnologias,
  materiais, marcas, compatibilidades, tipos, características e **relações**.
- **Nunca faz:** armazenar catálogo de produtos, buscar, recomendar.
- **Consome:** consultas de enriquecimento (do Intent/Search).
- **Produz:** `KnowledgeExpansion` (sinônimos, atributos implícitos, compatibilidades).
- Doc: [KNOWLEDGE_GRAPH.md](KNOWLEDGE_GRAPH.md).

## 6. Recommendation Engine — [`recommendation/`](../recommendation/)

- **Faz:** montar recomendações (seleção, bundles, alternativas) a partir de resultados
  ranqueados + conhecimento + memória.
- **Nunca faz:** interpretar linguagem, pesquisar, ordenar (usa o Ranking).
- **Consome:** `RankedResultSet`, `UserProfile` (Memory), `KnowledgeExpansion`.
- **Produz:** `RecommendationBundle`, evento `RecommendationDelivered`.
- Doc: [RECOMMENDATION_ENGINE.md](RECOMMENDATION_ENGINE.md).

## 7. Ranking Engine — [`ranking/`](../ranking/)

- **Faz:** ordenar resultados por preço, qualidade, entrega, reputação, histórico,
  popularidade e afinidade com o usuário.
- **Nunca faz:** pesquisar, interpretar, recomendar.
- **Consome:** `ResultSet` (do Search), sinais de `Memory`, `Pricing`, `Analytics`.
- **Produz:** `RankedResultSet`, evento `ResultsRanked`.
- Doc: [RANKING_ENGINE.md](RANKING_ENGINE.md).

## 8. Memory Engine — [`memory/`](../memory/)

- **Faz:** aprender e servir preferências do usuário (marcas favoritas, faixa de preço,
  numeração, cor, hábitos, histórico).
- **Nunca faz:** responder mensagens, pesquisar, recomendar.
- **Consome:** eventos de comportamento (`SearchExecuted`, `RecommendationDelivered`, compras).
- **Produz:** `UserProfile`, `PreferenceSignals`, evento `PreferenceUpdated`.
- Doc: [MEMORY_ENGINE.md](MEMORY_ENGINE.md).

## 9. Vision Engine — [`vision/`](../vision/)

- **Faz:** receber imagens e extrair atributos: objetos, OCR, logotipos, cores, texturas,
  formato, dimensões aproximadas.
- **Nunca faz:** recomendar, pesquisar produtos, decidir intenção.
- **Consome:** `ImageInput`.
- **Produz:** `ImageAttributes`, evento `ImageAnalyzed`.
- Doc: [VISION_ENGINE.md](VISION_ENGINE.md).

## 10. Affiliate Engine — [`affiliate/`](../affiliate/)

- **Faz:** gerir programas de afiliados, links, comissões e parceiros; resolver o link
  monetizável de um produto.
- **Nunca faz:** pesquisar produtos, recomendar, ranquear.
- **Consome:** `ProductRef`, `PartnerCatalog`.
- **Produz:** `AffiliateLink`, `CommissionRecord`, evento `AffiliateLinkResolved`.
- Doc: [AFFILIATE_ENGINE.md](AFFILIATE_ENGINE.md).

## 11. Marketplace Connector Engine — [`connectors/`](../connectors/)

- **Faz:** conectar marketplaces; **cada marketplace tem um conector independente** (mesma
  interface, implementações distintas).
- **Nunca faz:** normalizar/importar em massa (delega os dados brutos ao Ingestion), buscar.
- **Consome:** credenciais/config por parceiro.
- **Produz:** `RawProductPayload`, `RawPriceUpdate`, evento `MarketplaceSynced`.

## 12. Product Ingestion Engine — [`ingestion/`](../ingestion/)

- **Faz:** importação automática de produtos (feeds, APIs, parceiros): normalização,
  deduplicação, enriquecimento e entrega ao Product Index. **Jamais cadastro manual.**
- **Nunca faz:** buscar, ranquear, recomendar.
- **Consome:** `RawProductPayload` (dos Connectors).
- **Produz:** `NormalizedProduct`, evento `ProductIngested`.

## 13. Price Intelligence Engine — [`pricing/`](../pricing/)

- **Faz:** histórico de preços, detecção de promoções, alertas e tendências.
- **Nunca faz:** buscar, recomendar, ranquear (apenas fornece sinais de preço ao Ranking).
- **Consome:** `RawPriceUpdate`, eventos de indexação.
- **Produz:** `PriceHistory`, `PriceAlert`, `PriceTrend`, evento `PriceChanged`.
- Doc: [PRICE_ENGINE.md](PRICE_ENGINE.md).

## 14. Analytics Engine — [`analytics/`](../analytics/)

- **Faz:** capturar e computar inteligência analítica — eventos, conversões, pesquisas,
  produtos e categorias mais buscados.
- **Nunca faz:** responder ao usuário, pesquisar, recomendar.
- **Consome:** **todos** os eventos de domínio do sistema.
- **Produz:** `Metric`, `Insight`, `Report`, evento `InsightComputed`.

## 15. Security Engine — [`security/`](../security/)

- **Faz:** permissões, autenticação, criptografia, logs e auditoria.
- **Nunca faz:** lógica de comércio.
- **Consome:** `Credential`, `AccessRequest`, eventos sensíveis (para auditoria).
- **Produz:** `AuthDecision`, `AuditRecord`, evento `AccessAudited`.
- Doc: [SECURITY.md](SECURITY.md).

---

## Matriz de fronteiras (quem NUNCA invade quem)

| Preocupação | Dono único |
|-------------|------------|
| Interpretar linguagem | Intent |
| Conduzir a conversa | Conversation |
| Buscar | Search |
| Guardar produtos | Product Index |
| Guardar conhecimento | Knowledge Graph |
| Recomendar | Recommendation |
| Ordenar | Ranking |
| Lembrar do usuário | Memory |
| Ver imagens | Vision |
| Monetizar links | Affiliate |
| Falar com marketplaces | Connectors |
| Importar/normalizar | Ingestion |
| Inteligência de preço | Pricing |
| Medir | Analytics |
| Proteger | Security |

Ver também: [ARCHITECTURE.md](ARCHITECTURE.md) · [EVENTS.md](EVENTS.md)
