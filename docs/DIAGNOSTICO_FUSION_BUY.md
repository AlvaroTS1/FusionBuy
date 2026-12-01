# Diagnóstico — Fusion Buy (v2, 01/12/2026, com testes reais em produção)
**Correção da v1:** a primeira versão dizia que o Fusion Buy "nunca gerou link de afiliado". **Estava errado.** Os contadores que usei ficam só na memória do servidor e zeram a cada nova instância. Testando o site de verdade, **a Awin está ativa com lojas brasileiras e os links saem com o seu ID de publisher.** Os "2 commits" eram o histórico compactado em 16/08/2026; o projeto tem meses.

Como foi testado: 17 buscas reais feitas no site em produção (pela própria API do site, no navegador), sem clicar em links de afiliado, para não gerar cliques artificiais na sua conta Awin. Nada foi alterado.

---

## Resposta curta
**Existe base real de negócio:** o site está no ar, a Awin está integrada com cerca de 18 lojas brasileiras e os links de afiliado têm rastreamento. **O que impede a receita é a qualidade dos resultados**, não a falta de infraestrutura: em quase metade das buscas, o primeiro resultado é um produto do eBay dos EUA que **não gera comissão**, e há muitos duplicados e erros de relevância.
**Recomendação: recuperar, não encerrar.** As correções principais são de ranking e de fontes, e são baratas. O teste de 60 dias com critério de corte continua valendo.

## 1. Resultado medido (17 buscas, 01/12/2026)
| Busca | Resultados | Tempo | 1º resultado | Fonte do 1º | Gera comissão? |
|---|---|---|---|---|---|
| relógio esportivo resistente à água até R$ 500 | **0** | 17,9 s* | — | — | — |
| tênis de corrida até R$ 500 | 15 | 7,0 s | **Sandália feminina** ❌ | Dafiti (Awin) | sim |
| notebook para trabalho até R$ 3.000 | **0** | 5,0 s | — | — | — |
| fone bluetooth com bateria boa | 219 | 5,4 s | JBL Tune 720BT ✅ | Awin | sim |
| PlayStation 5 | 12 | 5,7 s | PS5 (EUA) | eBay | **não** |
| iPhone 15 | 47 | 6,7 s | iPhone 15 (EUA) | eBay | **não** |
| capa para iPhone 15 | 20 | 3,7 s | Capa iPhone 15 Plus ✅ | Awin | sim |
| air fryer | 145 | 4,7 s | Air fryer (EUA, em inglês) | eBay | **não** |
| smart TV 50 polegadas | 24 | 5,5 s | **"Samsung 50 Inch Smart TV 2015"** ❌ | eBay | **não** |
| RTX 4060 | 17 | 3,5 s | MSI RTX 4060 (EUA) | eBay | **não** |
| cadeira gamer | 29 | 3,4 s | **"Serviço de montagem"** ❌ | Awin | sim |
| perfume masculino | 27 | 3,2 s | Perfume NYSE ✅ | Awin | sim |
| furadeira | 47 | 3,5 s | SKIL 570W ✅ | Awin | sim |
| liquidificador | 176 | 4,3 s | **Um CD de música** ❌ | eBay | **não** |
| smartwatch | 11 | 3,3 s | Smartwatch genérico (EUA) | eBay | **não** |
| tênis Nike masculino | 689 | 7,9 s | Nike Court Royale ✅ | Nike BR (Awin) | sim |
| fritadeira elétrica mondial | 27 | — | (só Awin) | Awin | sim |
*primeira chamada, com o servidor frio.

**Indicadores (16 buscas da tabela principal):**
- Buscas sem resultado: **2/16 (12,5%)**, incluindo o exemplo do seu próprio briefing.
- 1º resultado claramente errado (sandália, serviço, CD, TV de 2015): **4/16 (25%)**.
- 1º resultado vindo do eBay EUA, **sem comissão**: **7/16 (44%)**.
- 1º resultado relevante **e** com comissão: **5/16 (31%)**.
- Mercado Livre: **0 resultados em todas as buscas**, embora apareça como "configurado".
- Duplicados: na busca "air fryer", 63 dos 145 resultados repetem título.
- Tempo: de 3,2 a 7,9 s (17,9 s com o servidor frio).

## 2. O que existe e funciona
- **Awin ativa:** lojas vistas nos resultados: Dafiti, Clovis Calçados, Fut Fanatics, Lauri Esporte, Fast Shop, Motorola, Drogal, Casas Bahia, Lojas taQi, Samsung, Efacil, Electrolux, Spicy, Brastemp, Elements, Arno, SharkNinja e Nike. Os links seguem o formato `awin1.com/pclick.php?p=…&a=2986571&m=…`, ou seja, rastreamento de publisher. Não cliquei para não gerar cliques artificiais.
- Preço em BRL, estoque e imagem vêm em todas as ofertas.
- Intenção bem entendida: "até R$ 500" vira `priceMax: 500`, e categoria e atributos são extraídos.
- Filtro de qualidade que descarta itens fora da intenção (`qualityDiscarded`).
- Endpoint de exclusão de conta do eBay respondendo corretamente.

## 3. Por que a busca ainda é ruim (causa raiz, com evidência)
1. **O eBay EUA domina o topo e não paga nada.** O preço é convertido para BRL sem frete nem imposto de importação (air fryer a R$ 143,67), então "ganha" o ranking de "melhor preço" de forma enganosa. Não há campanha do eBay Partner Network nos links (sem `campid`).
2. **O Mercado Livre está morto em produção**, apesar de marcado como "configurado". Causa provável: o refresh token OAuth expirou ou o acesso está sendo bloqueado (403). Precisa de confirmação nos logs.
3. **Relevância por palavra, sem checar o tipo de produto:** "liquidificador" trouxe um CD; "cadeira gamer" trouxe "serviço de montagem"; "tênis de corrida" trouxe uma sandália.
4. **Duplicação:** a mesma oferta aparece várias vezes, inclusive do mesmo feed.
5. **Buscas vazias com orçamento:** "notebook até R$ 3.000" e "relógio até R$ 500" ficam sem nada, porque o filtro descarta o eBay e não há fonte brasileira para essas categorias.

## 4. Por que conseguir afiliações foi difícil
As redes aprovam publishers com tráfego e conteúdo. A Awin deu certo (há anunciantes BR ativos). Os outros 27 programas "aguardando aprovação" dependem de tráfego comprovado, e na Amazon é preciso ter 3 vendas em 180 dias. **Prioridade: tirar o máximo da Awin antes de abrir novas frentes.**

## 5. Convites recebidos — avaliação (não verifiquei a validade no seu e-mail ou painel)
| Oportunidade | Encaixe | Ação |
|---|---|---|
| House-of-Sneakers 8% | Baixo (Europa) | Só se abrir mercado europeu |
| TSAR BOMBA 5–12% | Baixo/médio (relógios, loja estrangeira) | Opcional; não resolve a busca vazia de relógios no Brasil |
| World Businesses for Sale até 30% | Nenhum (vende empresas) | Recusar |
| Lunzo / Lapert | Baixo | Ignorar |
| FlixBus BR (recusada) | — | Reaplicar com tráfego |
| OneBioShop (encerrado) | — | Remover do catálogo/feeds, se existir |
| eBay | O endpoint funciona, mas não há comissão | Criar campanha EPN **ou** tirar o eBay do topo para o público BR |
| **Awin Brasil (novos anunciantes)** | **Alto** | Candidatar-se a lojas BR de eletrônicos e informática (cobre "notebook", "relógio", "smart TV") |
| **Shopee Afiliados (API oficial BR)** | Alto | Inscrição |
| **Mercado Livre** | Alto | Consertar a integração; confirmar o formato de link de afiliado |

## 6. Experiência do usuário (medida)
- Encontra o que procura? Em 5/16 o topo é relevante **e** comprável no Brasil.
- Preço confiável? Nas ofertas BR, sim. No eBay, o preço exibido ignora frete e importação: **risco de enganar o usuário**.
- Sabe onde compra? A loja aparece em cada oferta.
- **Sem aviso de link de afiliado e sem links para Termos e Privacidade na home** → corrigir (transparência e LGPD).

## 7. Segurança e conformidade
- ⚠️ `/api/connectors`, `/api/health` e `/api/link-engine` são públicos e expõem o mapa de integrações.
- ⚠️ Falta o aviso "links de afiliado"; falta a política de privacidade visível.
- ⚠️ Preço do eBay sem custos de importação → risco de publicidade enganosa (CDC).
- ✅ Credenciais em variáveis de ambiente; desafio de exclusão de conta do eBay implementado.

## 8. Plano de recuperação priorizado
**Semana 1 (sem custo, alto impacto):**
1. Tirar o eBay do ranking padrão para o Brasil (ou exibir em uma seção "importados", com aviso de frete e impostos). Assim a busca passa a mostrar primeiro o que gera comissão.
2. Consertar o Mercado Livre (ver o log da causa; renovar o token).
3. Deduplicar por loja, título normalizado e preço.
4. Filtro de tipo de produto (descartar serviços, mídias e acessórios quando a busca pede o produto principal).
5. Aviso de afiliado e links de Termos e Privacidade na home.
6. Fechar os endpoints internos.
7. Transformar estas 17 buscas em teste de regressão com metas (vazias < 5%, topo relevante e monetizável > 70%).

**Semanas 2–4:**
- Novos anunciantes Awin BR para as categorias vazias.
- Inscrição no Shopee Afiliados.
- 30 páginas de SEO "melhores X até R$ Y", só nas categorias em que a busca passar no teste.

**Depois de haver tráfego:** painel de fornecedor (CSV/XML/API), destaques patrocinados (sempre identificados e fora do ranking orgânico) e a assinatura Plus.

**Congelar:** as cerca de 22 pastas de "motores" vazias, as promessas de TV/AR/óculos e os 40+ conectores "aguardando".

**Custos:** precisam ser lidos nos painéis (Vercel, banco, OpenAI). O LLM está ativo em cada busca (`usedLlm: true`); avaliar desligar o resumo para reduzir custo e tempo.

**Ponto de equilíbrio:** vendas por mês = custo mensal ÷ (ticket médio × comissão). Ilustração: um ticket de R$ 200 com 8% de comissão rende R$ 16 por venda.

**Critério de corte (dia 60):** sem nenhuma venda atribuída na Awin e sem crescimento semanal dos cliques de saída → encerrar.

## 9. O que ainda não verifiquei
- Seu painel Awin: cliques e vendas históricas, que são a **prova definitiva** de receita.
- O motivo exato da falha do Mercado Livre (logs da Vercel).
- Os custos mensais.
- A validade dos convites no seu e-mail.
