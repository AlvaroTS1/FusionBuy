# Integração Mercado Livre via Programa de Afiliados — Fusion Buy

Data: 02/12/2026 · Branch: `feat/mercadolivre-afiliados` (não publicada, não mesclada em `master`)
Base: [AUDITORIA_MERCADO_LIVRE.md](AUDITORIA_MERCADO_LIVRE.md)

## 1. Resumo

| Item | Estado |
|---|---|
| Busca no Fusion Buy gera automaticamente um botão "Ver no Mercado Livre" para a oferta correspondente | **Funciona localmente** (sem cadastro manual de links) |
| Link leva à busca pública oficial do ML com os termos do produto | **Funciona** (`lista.mercadolivre.com.br/<termos>`) |
| Comissão de afiliado nesse link | **Desligada até ser comprovada** (`MELI_AFFILIATE_VERIFIED=true`) |
| Produto individual do ML (preço, foto, estoque) no comparador | **Depende de autorização expressa do ML** (API de desenvolvedor, Termos cl. 2 e 5.2) |
| Link de afiliado gerado automaticamente por API oficial | **Não existe mecanismo oficial** (ver §2) |
| OAuth/renovação de token do ML | **Não é mais necessário** para a solução autorizada; não foi alterado |
| Awin, Amazon (`fusionbuybr-20`), AliExpress | Intactos — todas as suítes passam (§5) |

## 2. O que o Programa de Afiliados oferece (fontes)

Investigado: geração de links, listas recomendadas, etiquetas, feeds, exportações e API.

- **Geração de link:** só por ferramentas logadas — barra de afiliado no site, botão "Compartilhar" e o gerador de links do painel. Páginas oficiais: [Programa de Afiliados](https://www.mercadolivre.com.br/l/afiliados-home) e as páginas de ajuda "gerar link" e "boas práticas de links" do programa (exigem login ou devolvem 403 a robôs; o conteúdo foi confirmado por trechos indexados).
- **Regras dos links:** apenas produtos novos de vendedores com reputação verde; proibidos encurtadores externos e links para a página inicial.
- **API / feed / exportação de afiliados:** **não encontrados** em nenhuma fonte oficial. A documentação de desenvolvedores (consultada pelo MCP oficial `mercadolivre-devsite-mcp`) não tem nenhum endpoint de afiliados. O ML também não está na Awin, na Lomadee ou em outras redes consultadas.
- **Formato do link (`matt_word` / `matt_tool`, `meli.la`):** aparece só em fontes **secundárias** (blogs e ferramentas de terceiros: Rally de Vendas, ProAfiliados, FluxoPromo, Bot do Afiliado, GrupoZap, projeto Afilimax no GitHub, AffDude). Por isso o formato **não é tratado como oficial**: só é usado depois que o dono confirmar com um link gerado no próprio painel.
- **Ferramentas de terceiros que "geram links automaticamente"** fazem isso com sessão/cookies do painel ou automação de navegador — **vetado** por você e arriscado para a conta. Não foi usado.

**Conclusão:** não há mecanismo oficial e automatizado para encontrar produtos e gerar link comissionável por produto. A alternativa técnica mais próxima e permitida é a implementada abaixo.

## 3. O que foi implementado

### 3.1 API de desenvolvedor fora do comparador (commit `9dd5120`)
`MercadoLivreConnector.isConfigured()` só retorna `true` com `MELI_API_COMPARATOR_AUTHORIZED=true` (valor exato). Sem isso, a busca devolve `[]` e **não faz nenhuma chamada** à API, mesmo com `MELI_CLIENT_ID/SECRET/REFRESH_TOKEN` presentes. Motivo: Termos de desenvolvedor, cláusulas 2 e 5.2, e o endpoint `/sites/MLB/search?q=` (origem do 403) não é documentado.

### 3.2 Link Engine: afiliado só com comissão comprovada (commit `877dc8a`)
- Spec `mercadolivre`: `needsApproval: true`, credenciais `MELI_LINK_AFFILIATE_TAG` + `MELI_LINK_AFFILIATE_TOOL`, parâmetros `matt_word` + `matt_tool`, trava `verifiedEnv: MELI_AFFILIATE_VERIFIED`.
- Novo no `GenericLinkProvider`: `verifiedEnv` (sem `"true"` o estado fica `WAITING_APPROVAL`, link sai sem parâmetros e `affiliate=false`) e `build.extraParams`.
- Os demais provedores não declaram `verifiedEnv` e não mudam de comportamento.

### 3.3 Atalho automático na busca (commit `311c73b`)
- `src/engines/connectors/mercadolivre-search/index.ts`
  - `mercadoLivreSearchTerms()` — tira orçamento ("até R$ 500", "R$ 3.000", "300 reais") e pontuação; mantém modelos e números do produto ("iPhone 15", "TV 55 polegadas").
  - `buildMercadoLivreSearchUrl()` — `https://lista.mercadolivre.com.br/<termos-em-hifen>` com codificação correta.
  - `matchMercadoLivreSearch()` — passa a URL pelo Link Engine; `monetized=true` **só** se o provedor confirmar `affiliate=true`. Erro ou resposta não confirmada → link comum.
- `/api/search` devolve `mercadolivreSearch` (campo aditivo, nunca vira produto/preço inventado).
- `MercadoLivreSearchBanner`: botão "Ver no Mercado Livre"; `rel="sponsored"` só quando monetizado, senão `nofollow`.
- `source-info`: fonte `mercadolivre-search` declarada `monetized: false`.

## 3.4 Formato validado (atualização 02/12/2026)

O dono testou e comprovou em 01/12 o link oficial do painel:
`https://www.mercadolivre.com.br/social/saal9256152?matt_word=saal9256152&matt_tool=67684370&forceInApp=true&ref=<token assinado>`

| Parâmetro | Validado | Implementação |
|---|---|---|
| `matt_word` (etiqueta) | `saal9256152` | `MELI_LINK_AFFILIATE_TAG` → `matt_word` ✔ |
| `matt_tool` | `67684370` | `MELI_LINK_AFFILIATE_TOOL` → `matt_tool` ✔ |
| `ref` | token opaco assinado pelo painel, vinculado àquela página `/social/` | **não reproduzido** (não se gera por produto; nada inventado) |
| `forceInApp=true` | abre o app no celular | não usado (não é parâmetro de atribuição) |

Nenhuma correção de código foi necessária: o Link Engine já gera `lista.mercadolivre.com.br/<termos>?matt_word=…&matt_tool=…`. O teste `[6]` de `scripts/mercadolivre-affiliate.test.ts` usa exatamente esses valores. Checagem do destino: `lista.mercadolivre.com.br/fone-bluetooth-jbl?matt_word=saal9256152&matt_tool=67684370` responde 302 para a verificação anti-robô do ML com `go=` preservando os dois parâmetros.

**Para ligar em produção (exige autorização do dono):** criar na Vercel `MELI_LINK_AFFILIATE_TAG=saal9256152`, `MELI_LINK_AFFILIATE_TOOL=67684370` e `MELI_AFFILIATE_VERIFIED=true`, fazer o merge e publicar.

Ponto de atenção: o link validado é da página `/social/` (com `ref`). O destino do botão é a **busca**, só com `matt_word` + `matt_tool`. Recomenda-se conferir no painel, nos primeiros dias, se os cliques vindos do Fusion Buy aparecem.

## 4. O que funciona e o que depende de autorização

**Funciona agora (local):** busca → botão automático para a busca do ML com os termos certos, sem comissão e sem tocar na API de desenvolvedor.

**Depende do dono (passos, nesta ordem):**
1. Confirmar que a conta da **Fusion Buy** (não a `atsautomacoes-20`) está aprovada no Programa de Afiliados e ler os termos do programa. Eu não aceitei nada em seu nome.
2. No painel, gerar **um** link oficial de uma busca ou produto e conferir se ele contém `matt_word` e `matt_tool`. Se o formato for outro (ex.: só `meli.la`, que é encurtador do próprio ML e não reproduzível sem o painel), **não ligue** a monetização — me mande o formato e eu ajusto.
3. Configurar em ambiente de teste/preview: `MELI_LINK_AFFILIATE_TAG` (etiqueta) e `MELI_LINK_AFFILIATE_TOOL`.
4. Fazer uma compra de teste **com outra conta** clicando no botão e confirmar que ela aparece no painel de afiliados.
5. Só então criar `MELI_AFFILIATE_VERIFIED=true`. A partir daí o botão passa a ser `monetized=true`.
6. Para mostrar produtos individuais do ML no comparador: pedir ao suporte de desenvolvedores do ML autorização **por escrito** para uso da API em comparador multiloja. Com ela, `MELI_API_COMPARATOR_AUTHORIZED=true` (e aí, sim, corrigir OAuth/persistência do refresh token e o redirect_uri fixo, conforme a auditoria).

**Recomendação de limpeza (produção, fica com você):** como o OAuth não é mais usado, remova/revogue `MELI_REFRESH_TOKEN` (e demais `MELI_*` da API) da Vercel, para não deixar refresh token antigo em variável de ambiente. Não alterei produção.

## 5. Testes executados (02/12/2026)

`npx tsc --noEmit` — OK.

| Suíte | Resultado |
|---|---|
| `scripts/mercadolivre-affiliate.test.ts` (novo) | 25 / 0 |
| `src/engines/link-engine/tests/link-engine.test.ts` | 58 / 0 |
| `scripts/connectors.test.ts` | 21 / 0 |
| `scripts/hub.test.ts` | 42 / 0 |
| `scripts/meli-oauth.test.ts` | 10 / 0 |
| `scripts/aliexpress-search.test.ts` | 8 / 0 |
| `scripts/amazon-search.test.ts` | 16 / 0 |
| `scripts/shopee-affiliate.test.ts` | 19 / 0 |
| `scripts/purchase-link-service.test.ts` | 17 / 0 |
| `scripts/awin.test.ts` | 66 / 0 |
| `scripts/feed-engine.test.ts` | 70 / 0 |
| `scripts/feed-memory.test.ts` | 21 / 0 |
| `scripts/recovery-week1.test.ts` | 14 / 0 |
| `scripts/search-acceptance.test.ts` | 50 / 0 |

Cobertura do teste novo: API desligada sem autorização (0 chamadas); correspondência de termos (orçamento removido, modelo mantido, só-orçamento → sem atalho); URL (host, slug, acentos, sem `matt_`); identificação de afiliado (etiqueta sem comprovação → sem comissão; com comprovação → `matt_word` + `matt_tool` e mesmo destino; só `"true"` vale); ausência de comissão (erro no Link Engine, provedor que não confirma `affiliate`, fontes declaradas sem comissão).

## 6. Limitações honestas

- **Destino não verificado daqui:** o ML bloqueia acessos automatizados (o navegador embutido cai na verificação de conta). Abra no celular, por exemplo, `https://lista.mercadolivre.com.br/fone-bluetooth-jbl` e confirme que mostra a busca certa.
- **Atribuição não comprovada:** depende dos passos 2–5 do §4. Até lá, o sistema **não declara comissão**.
- O atalho leva à **busca**, não a um anúncio específico. Isso só muda com autorização do ML para a API (§4, passo 6).
- Nada foi publicado: sem deploy, sem merge em `master`, sem alteração de produção, sem compras.
