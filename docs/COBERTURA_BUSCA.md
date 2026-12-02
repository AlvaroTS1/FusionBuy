# Cobertura de Busca: Etapa 3 (02/12/2026)

Branch `feat/cobertura-busca`, criada a partir de `c092b9a`, que está em produção. Os commits 24248a7 e c092b9a não foram revertidos. As integrações de afiliados, os links e o `rel` dos atalhos não mudaram, e não houve deploy.

**Objetivo:** recuperar cobertura sem trazer produto errado e sem trocar resultado comissionado por resultado sem comissão.

## 1. As 14 buscas sem resultado correto

A fixture `fixtures/etapa3-antes-20261202.json` foi capturada da produção em c092b9a. Nela, 12 buscas voltam vazias e 2 trazem só produto errado (Galaxy Watch e Nike Revolution 7), o que dá 14 sem resultado correto.

Em todas elas, a única fonte com dados é `awin-feed`. O conector `awin` devolve `[]` quando existem credenciais de feed, e as demais fontes não estão configuradas. Para cada caso, a causa foi verificada direto na API de produção, comparando os campos `sources.found` e `qualityDiscarded` com sondagens que variam os termos.

| Busca | Termos normalizados | Bruto → final | Causa real (evidência) | Correção |
|---|---|---|---|---|
| notebook para trabalho até R$ 3.000 | notebook, trabalho, 000 | só mochilas → 0 | (a) "trabalho" entrava no AND do SQL, e os únicos títulos com "notebook" e "trabalho" juntos são mochilas. (b) "000" do orçamento virava termo. (c) "Memória/Pasta Notebook" ficava na faixa 4 | e9a9c74 (termos de uso fora do AND), 0fd4994 (orçamento fora dos tokens, mantido como filtro de preço), ac11708 |
| PlayStation 5 | playstation, 5 (marca inferida: Sony) | 0 | (a) A marca inferida "Sony" ancorava o SQL e o feed não preenche a marca. "playstation" sozinho traz 2 consoles PS5. (b) Os consoles "… Slim Bundle" eram descartados como acessório por causa de "bundle" | 0759da0 (marca inferida não ancora), 013ab6e |
| RTX 4060 / placa de vídeo RTX 4070 | rtx, 4060 / placa, video, rtx, 4070 | 0 | "geforce" e a marca inferida NVIDIA zeravam o bruto, enquanto "rtx" traz 41 (Inno3D RTX 5050/5060/5070). "placa de video" sem acento dava 0, contra 30 com acento. **RTX 4060 e 4070 não aparecem no catálogo**: continuarão vazias, e isso está correto (não trocamos por 5060) | e9a9c74 (variantes de acento), 0759da0 |
| placa de vídeo RX 7600 | placa, video, rx, 7600 | 0 | Mesmo problema de acento. Nenhum RX 7600 encontrado no feed: **vazio correto** | e9a9c74 |
| iPhone 15 / iPhone 15 128GB / iPhone 13 256GB azul / capa para iPhone 15 | iphone, 15… (marca: Apple) | 0 | A marca inferida Apple ancorava o SQL. **Confirmado após o deploy:** os iPhones 15 e 13 recondicionados estão no feed (seção 8) | 0759da0; os dígitos de modelo continuam obrigatórios |
| notebook Dell | notebook, dell | 0 | Após o deploy: 1 resultado (Dell Inspiron 3520). A causa era a mesma cascata de termos e categoria | e9a9c74, 0759da0 |
| Apple Watch | apple, watch | 0 | Os títulos usam "Relógio"/"Smartwatch". Foi adicionada a equivalência relógio ≡ watch. Não confirmei Apple Watch no feed | e9a9c74 |
| Galaxy Watch | galaxy, watch | 327 → só combos | Combos "celular + Watch" saem da faixa principal (1eff996). **Correção posterior (seção 8):** depois do deploy apareceram relógios Galaxy Watch avulsos no bruto, que eram descartados por categoria | 1eff996, a77b6c3 |
| fone JBL Tune 520BT preto | jbl, tune, 520bt, preto | 1 descartado → 0 | O título real é "JBL Tune T520BTB", e o literal 520bt nunca casava com ele | 75bd1fe (`modelCodeIn`: tolera 1 letra antes e 1 depois) |
| tênis Nike Revolution 7 masculino | … | 4 → Precision 7 | Revolution 7 não aparece no feed. O topo é outro modelo, que o critério do teste marca como erro. Nenhuma troca forçada | — |

Outros falsos descartes corrigidos ao longo do caminho:
- relógios com "Pulseira" ou "Caixa" no título;
- kits "Tênis + Relógio" que caíam na faixa 4;
- "Liquidificador … com Filtro";
- "Furadeira + Maleta/Bateria";
- "Tênis … Cadarço".

A regra usada em todos eles (0b8e9af) é que um título que *começa* pelo produto buscado não é acessório. A exceção não vale para mídia: "Liquidificador - Audio CD" continua rejeitado.

## 2. Busca em cascata (sem trocar um produto por outro)

- **Sinônimos e variações:**
  - acento (`accentVariants`);
  - equivalências de recuperação (relógio/relogio/watch);
  - códigos de modelo com prefixo ou sufixo de 1 letra.
- **Preservado:**
  - marca escrita, que ancora o SQL;
  - modelo e capacidade, porque os tokens com dígito continuam obrigatórios no filtro de intenção;
  - voltagem: "air fryer 220V" não traz 127V.
- **Orçamento:** sai da identificação do produto (`stripBudgetText`) e continua como filtro de preço.
- **Marca inferida:** só deixa de ser exigida no SQL. A ordenação ainda a usa.

## 3. Qualidade

As métricas abaixo vêm do avaliador `--refilter`, que reaplica os filtros e a ordenação do código novo sobre resultados e descartes da produção. Isso mede o efeito dos *filtros*. O efeito da *recuperação* (SQL) só aparece com o catálogo real, depois do deploy.

| Métrica (34 buscas) | Antes (c092b9a) | Depois (branch) |
|---|---|---|
| 1º resultado correto | 20 | 21 |
| Vazias | 12 | 11 |
| % BR no top 10 | 100% | 100% |
| % com comissão no top 10 | 100% | 100% |
| Duplicados no top 10 | 0 | 0 |

Os ganhos de volume na mesma comparação:
- smartwatch: +17
- liquidificador: +11
- furadeira: +9
- fritadeira sem óleo: +12
- celular Samsung: +26
- JBL 520BT: recuperado

Já "notebook gamer" caiu de 81 para 70, porque saíram Memória e Pasta para notebook. É ganho de precisão.

Dois cortes nesta medição *offline* não refletem o código: relógio esportivo (55 → 3) e air fryer 220V (8 → 2). Com o código antigo, na mesma condição offline, os números são idênticos. A causa é a fixture não ter a descrição dos produtos, não uma regressão.

**Atalhos de loja não se confundem com produtos** (0fbeb51):
- o texto dos banners de Mercado Livre, Amazon e AliExpress diz "Buscar no/na <loja> (abre a busca da loja, não é um produto encontrado aqui)";
- quando os atalhos aparecem antes da lista, uma nota explica que são buscas;
- o texto "Encontramos resultados oficiais na Amazon" foi removido;
- links e `rel` não mudaram.

## 4. Notebook: causa real

O catálogo tem notebooks, e "notebook gamer" traz 81. A busca "notebook para trabalho até R$ 3.000" zerava por três motivos somados:
1. "trabalho" é finalidade, não atributo do título, mas entrava no AND do SQL e só casava com mochilas;
2. "3.000" virava o token "000";
3. acessórios com "Notebook" no título (Memória, Pasta) ficavam bem ranqueados.

Correções: termos de uso (`USE_ONLY_TERMS`) ficam fora do AND, o orçamento vira filtro de preço e as cabeças de acessório foram ampliadas.

## 5. Latência

O tempo típico fica em torno de 1,8–4 s, com p50 de 4,1 s na fixture, e cresce com o número de linhas brutas: 8 linhas levam 0,7 s e 1016 levam 2,8 s. A causa é o `ILIKE '%…%'` em título, marca e categoria, que faz varredura completa da tabela porque não há índice de trigramas.

O timeout de 21,7 s (504) na primeira busca após o deploy combina instâncias novas da Vercel, conexão nova e a compute do Neon acordando. A rota tem `maxDuration` 30.

Já feito no código: a busca passou a ter passada única. A cascata em duas passadas, que podia gerar até 4 varreduras, foi removida.

**Recomendações (cada uma precisa de autorização própria):**
1. **Índice `pg_trgm` GIN em `title`.** Exige mudar o `schema.prisma`, e o build roda `prisma db push` na produção. É o maior ganho esperado para o ILIKE.
2. **Configuração do Neon** (autosuspend/pooler) para reduzir a partida a frio. É uma configuração externa.

## 6. Teste antigo "reais/ate/500"

O teste falhava desde o commit inicial a44f43b, ou seja, antes destas etapas. A causa era o parser manter "reais", "ate" e "500" como tokens do produto. Ele foi corrigido em commit separado (0fd4994) com `stripBudgetText` e agora passa (33/0).

## 7. Testes

- `scripts/search-coverage.test.ts` tem 42 verificações e usa um Prisma falso que avalia o `where` sobre títulos reais. Todas passam.
- As 45 suítes do projeto passam.
- tsc e lint estão limpos.
- O preview local não renderiza a interface em modo dev, porque a CSP bloqueia o `unsafe-eval` do React Refresh. Esse problema já existia e não tem relação com estas mudanças. Por isso, a mudança de texto foi validada por tsc, lint e pelos testes de i18n e de banners.

## 8. Resultado real após o deploy (merge 71ea713, 02/12/2026)

A fixture `fixtures/etapa3-depois-20261202.json` foi capturada da produção logo após o deploy. Os critérios do avaliador também ficaram mais justos:
- iPhone 15 **Pro/Plus/Max** deixou de contar como "iPhone 15";
- "2 Jogos" no bundle do PS5 e "Cadarço" na descrição de um tênis deixaram de contar como acessório.

| Métrica (34 buscas) | Antes (c092b9a) | Produção após o deploy | + ajustes na branch (não publicados) |
|---|---|---|---|
| 1º resultado correto | 20 | 25 | **29** |
| Vazias | 12 | **4** | 4 |
| % com comissão no top 10 | 100% | 100% | 100% |
| Duplicados no top 10 | 0 | 0 | 0 |

**Recuperadas em produção:**

| Busca | Resultados |
|---|---|
| iPhone 15 | 39 |
| iPhone 15 128GB | 19 |
| iPhone 13 256GB azul | 5 |
| capa para iPhone 15 | 63 |
| PlayStation 5 | 2 consoles |
| notebook Dell | 1 (Inspiron 3520) |
| notebook para trabalho até R$ 3.000 | 18 |
| JBL Tune 520BT | T520BTB |

O iPhone 15 e o 13 **estavam no catálogo**, nos anúncios recondicionados. Quem os escondia era a âncora de marca, não a falta de catálogo.

**Erros encontrados na captura e corrigidos na branch:** todos de ordenação ou filtro, e todos sem trocar um produto por outro.
1. **iPhone 15 Pro aparecia antes do iPhone 15 exato.** A camada semântica (FSKE) reordenava a lista inteira e atravessava as faixas de relevância. Ela passou a ordenar só dentro da faixa (09f4386). No mesmo caso, o teto de "usado" igualava a faixa do modelo exato à do Pro. Agora o modelo exato vence o desempate (d503b17).
2. **"Mala de Viagem … Notebook" e "HD Notebook" vinham antes dos notebooks em "notebook para trabalho".** Agora o título que começa pelo produto pedido vence o desempate, e "trabalho" deixou de contar como termo exigido (d503b17).
3. **Galaxy Watch era descartado.** O catálogo tem Watch6 Classic, Watch8 e Watch Ultra2, mas a linha "galaxy" classificava a busca como celular (`category_mismatch`). As linhas "galaxy watch", "apple watch", "galaxy tab" e "galaxy buds" agora vencem "galaxy" (a77b6c3). Pelo `--refilter`, a busca vai de 8 combos de celular para 48 relógios.

**Vazias corretas, verificadas na produção:**

| Busca | Verificação |
|---|---|
| RTX 4060 | o único bruto é um notebook (descartado). O feed tem RTX 5050/5060/5070, que não são o produto pedido |
| RTX 4070 | o bruto tem só Quadro RTX 6000/PRO, descartados por intenção |
| RX 7600 | 0 bruto |
| Apple Watch | "apple" traz 180 itens: iPhones, iPads e acessórios ("Capa … para Apple Watch", "Película … Apple Watch SE"). Nenhum relógio |
| Nike Revolution 7 | o feed tem Precision 7, que é outro modelo |

## 9. Latência após o deploy

A captura logo depois do deploy teve p50 de 5,5 s, com instâncias e banco frios. Medi de novo 3 rodadas de 8 buscas:

| Situação | 1ª rodada (fria) | 2ª e 3ª rodadas (quentes) |
|---|---|---|
| Típica | 4–6 s | **2–2,5 s** |
| Poucas linhas (RTX 4060) | 2,3 s | 0,8–1 s |
| Pool cheio (1200 linhas, "tênis de corrida") | 6,1 s | 3,4–4 s |

Com instâncias quentes não há regressão. O custo continua sendo a varredura `ILIKE`, e as recomendações da seção 5 (índice `pg_trgm` e configuração do Neon) continuam válidas.

## 10. Ajustes publicados (merge d5fab5f) e captura final

A captura `fixtures/etapa3-final-20261202.json` foi feita na produção em d5fab5f e confirma dois dos três ajustes no ar:
- iPhone 15 128GB agora mostra primeiro "iPhone 15 128GB Azul", não o Pro;
- notebook para trabalho agora mostra primeiro um Notebook Positivo, não a mala de viagem.

O resultado: 28/34 corretas, 4 vazias corretas, 100% com comissão e 0 duplicados.

O terceiro ajuste, **Galaxy Watch, não funcionou em produção**. A consulta chega ao filtro reescrita como "galaxy relógio" (`effectiveQuery`), então a frase "galaxy watch" some e a linha "galaxy" volta a classificar a busca como celular. A captura offline usava o texto original, e por isso não detectou o problema.

A correção está no commit 1d7f7f1 e **ainda não foi publicada**: quando o texto diz o tipo de aparelho (relógio, smartwatch, fone, tablet, notebook) e o fabricante da linha também faz esse tipo, o tipo escrito vence. Simulado com o texto reescrito e os títulos reais da captura final, o filtro mantém 48 dos 133 descartes, entre eles os relógios Galaxy Watch6, 8, 9 e Ultra2.

## 11. Galaxy Watch publicado (merge af9a2fd) e ordem dos relógios

Com 1d7f7f1 no ar (captura `fixtures/etapa3-galaxy-20261202-20261202.json`), o Galaxy Watch passou de 8 para 28 resultados: os relógios Galaxy Watch6/8, Fit3 e outros voltaram. A ordem, porém, continua errada: os 8 combos "Galaxy A57/S26+ + Watch" ficam em 1º a 8º e o primeiro relógio avulso aparece em 11º. O placar segue 28/34, com 4 vazias corretas, 100% com comissão e 0 duplicados.

**Causa:** a faixa de relevância usa o texto original "Galaxy Watch". "Watch8" no título não casava com "watch", então combos e relógios empatavam na faixa 2 (só "galaxy" casava), e o combo vencia por começar com "Galaxy".

**Correção (09418fc, na branch, não publicada):** um termo do pedido colado a um número de geração no título ("watch" × "Watch8") conta como presente. Com isso o relógio avulso fica na faixa 4 e o combo, por ser kit, na faixa 2. "watch" continua sem casar com "watchband". O rerank da captura de produção dá **29/34**, com 4 vazias corretas, 100% com comissão e 0 duplicados; tsc, lint e as 44 suítes passam.

## Commits

- Publicados (merge 71ea713): e9a9c74 · 013ab6e · 75bd1fe · ac11708 · 0b8e9af · 1eff996 · 0759da0 · 50182e4 · 0fd4994 (teste antigo, separado) · 8cc2520 · 7eb6334 · 0fbeb51 · 3c942a0
- Publicados (merge d5fab5f): 09f4386 · d503b17 · 8dde422 · a77b6c3 · 216f8a7
- Publicados (merge af9a2fd): 1d7f7f1 · a0d395c
- Na branch, aguardando autorização de deploy: 09418fc
