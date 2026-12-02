# Auditoria — Integração Mercado Livre no Fusion Buy

**Data:** 02/12/2026 · **Tipo:** somente leitura (nenhum código, env, banco ou deploy alterado)
**Fontes:** MCP oficial `mercadolivre-devsite-mcp` (páginas citadas pelo `path`), código em `apps/web/src`, log de produção da Vercel e chamadas HTTP anônimas à API pública.

---

## Resumo executivo

| # | Tema | Situação | Bloqueador |
|---|------|----------|------------|
| 1 | 403 na busca | `GET /sites/MLB/search?q=` **não é mais um recurso documentado para busca por palavra-chave**. A doc atual só mostra esse endpoint com `seller_id`/`nickname`. O substituto oficial para busca por texto é o **Buscador de produtos (`/products/search`)**, que exige a **permissão funcional "Publicação e sincronização"** | Dono: revisar as permissões do app no DevCenter |
| 2 | OAuth | Fluxo correto no geral. Há **3 riscos**: refresh_token de uso único não é persistido, `redirect_uri` é derivada da origem da requisição e não há PKCE | Código (após aprovação) |
| 3 | Endpoints de produto | `/products/search` → `/products/{id}` (`buy_box_winner`) → `/items/bulk?ids=`. Todos exigem Bearer | Permissão do app |
| 4 | Afiliado | **Não existe API oficial de link de afiliado.** O link oficial vem do gerador do painel de Afiliados (`meli.la`, com `matt_word` + `matt_tool`). Hoje **`MELI_LINK_AFFILIATE_TAG` nem existe na Vercel**, então nenhum link do ML sairia comissionado | Dono: inscrição/aprovação no programa e leitura dos termos |
| 5 | Encaixe no pipeline | Dá para trocar só o miolo do conector + normalizador sem tocar em Awin, Amazon ou AliExpress | **Risco contratual** (Termos de Desenvolvedor, cl. 2 e 5.2) a decidir antes |
| 6 | Prova | Plano em duas partes: (a) link → produto certo, automatizado; (b) atribuição, que exige venda real controlada e conferência no painel | — |

---

## 1. Causa do 403 em `/sites/MLB/search`

### Situação atual
- O conector monta `GET https://api.mercadolibre.com/sites/MLB/search?q=...&limit=20` com Bearer ([mercadolivre-connector.ts:57-62](../apps/web/src/engines/connectors/mercadolivre-connector.ts#L57)).

### Evidência
**Log real de produção** (busca "fone bluetooth jbl" disparada por mim, 02/12 08:37 UTC):
```
[connector] mercadolivre auth_error  status=auth_error latencyMs=302
falha de autenticacao (403): https://api.mercadolibre.com/sites/MLB/search?q=Jbl%20fone%20bluetooth%20jbl&limit=20
```
O erro acontece na **busca**, não em `/oauth/token`. Ou seja, a renovação do token passou e o token foi aceito, mas o recurso foi negado.

**Chamadas anônimas (sem token), feitas agora:**
| Endpoint | Resposta |
|---|---|
| `/sites/MLB/search?q=iphone` | `403 {"message":"forbidden","error":"forbidden"}` |
| `/products/search?status=active&site_id=MLB&q=iphone 15` | `403 {"blocked_by":"PolicyAgent","code":"PA_UNAUTHORIZED_RESULT_FROM_POLICIES"}` |
| `/items/MLB...` | `403 PolicyAgent` (o mesmo acima) |
| `/products/MLB27172678` | `401 authorization value not present` |
| `/highlights/MLB/category/MLB1055` | `401 unspecified_token` |
| `/sites/MLB` | `200` (metadados do site continuam públicos) |

**Doc oficial:**
- **`itens-e-buscas`** (pt_br, atualizada em 31/08/2026; lida inteira). A tabela de recursos lista `/sites/SITEID/search` **apenas** com `?nickname=` ("Não haverá substituição") e `?seller_id=` ("Substitua por `/users/{User_id}/items/search`"). **Não existe mais nenhum exemplo de busca por `q=`** (palavra-chave livre). A página também anuncia a descontinuação de `/items?ids=` e `/users?ids=` em favor de `/items/bulk?ids=` e `/users/bulk?ids=` (migração até 25/10/2026; em `/items/bulk`, `code`→`status_code` e o prefixo `body.` em `attributes`).
- **`erro-403`**: as causas listadas são token de outro usuário, usuário inativo, **IP não permitido**, **scopes desabilitados**, **aplicação bloqueada** e **validação de dados do usuário incompleta**.
- **`permissoes-funcionais`**: o erro `PA_UNAUTHORIZED_RESULT_FROM_POLICIES / PolicyAgent` significa *"sua integração não tem acesso ao recurso por falta da Permissão funcional correspondente"*. A permissão **"Publicação e sincronização"** dá acesso a *items, pictures, prices* e lista explicitamente **"Busca de items"** e **"Buscador de produtos"**. A permissão **"Métricas do negócio"** cobre *trends, highlights, visits*.
- **`gerenciar-ips-de-um-aplicativo`**: a restrição por IP é *"exclusiva para integradores white-listed"*, então dificilmente se aplica a este app.

### Conclusão (com o grau de certeza)
- **Confirmado pela doc:** a busca por palavra-chave em `/sites/{site}/search?q=` não faz parte da API documentada atual. O único buscador por texto documentado é `/products/search` (catálogo).
- **Muito provável:** o 403 vem do bloqueio desse uso de `/sites/search`. O corpo anônimo (`forbidden`) é diferente do corpo de falta de permissão (`PolicyAgent`), o que indica uma barreira distinta da permissão funcional.
- **Não comprovado:** qual é o corpo exato do 403 **com** o token do app. O `http.ts` descarta o corpo da resposta ([http.ts:54](../apps/web/src/engines/connectors/http.ts#L54)), e as credenciais na Vercel são *sensitive*, então não pude repetir a chamada autenticada. A proposta 1.b resolve isso.

### O que depende do dono
1. No DevCenter → app do Fusion Buy → **Permissões funcionais**: confirmar se **"Publicação e sincronização"** está ativa (leitura basta, porque só usamos GET). Ativar se não estiver. *(Mudar configuração da conta é decisão sua; não fiz.)*
2. Conferir no DevCenter se o app não aparece como bloqueado e se a conta dona concluiu a validação de dados (doc `erro-403`).

### Proposta de código (aguarda aprovação)
- **1.a** Trocar `/sites/MLB/search?q=` por `/products/search` (detalhes no item 5).
- **1.b** No `ConnectorAuthError`, registrar **somente** `status`, `error`, `code`, `blocked_by` e `message` do corpo (nunca headers nem token). Assim o próximo 403 sai com a causa no log.

---

## 2. OAuth e callback em produção

### Situação atual × doc `autenticacao-e-autorizacao` (pt_br, 29/12/2025)
| Item | Doc oficial | Código | OK? |
|---|---|---|---|
| URL de autorização | `https://auth.mercadolivre.com.br/authorization?response_type=code&client_id&redirect_uri&state` | [mercadolivre-oauth.ts:6-15](../apps/web/src/engines/connectors/mercadolivre-oauth.ts#L6) igual | ✅ |
| `state` | recomendado, aleatório e validado pelo app (*"o Mercado Livre não valida este campo"*) | UUID + cookie httpOnly de 5 min, comparado no callback ([callback/route.ts:56](../apps/web/src/app/api/auth/mercadolivre/callback/route.ts#L56)) | ✅ |
| Troca do code | `POST /oauth/token` form-urlencoded, `grant_type=authorization_code`, client_id/secret, code, redirect_uri | [callback/route.ts:62-71](../apps/web/src/app/api/auth/mercadolivre/callback/route.ts#L62) igual | ✅ |
| `redirect_uri` | *"deve corresponder exatamente ao registrado… não pode conter informações variáveis"* | **derivada de `new URL(req.url).origin`** ([authorize/route.ts:19-20](../apps/web/src/app/api/auth/mercadolivre/authorize/route.ts#L19)) | ⚠️ |
| PKCE | opcional, mas **obrigatório se habilitado no app** (`code_challenge` S256 + `code_verifier`) | não implementado | ⚠️ |
| Renovação | `grant_type=refresh_token`; access token dura **6 h**; *"o REFRESH_TOKEN só pode ser usado uma vez… Permitimos usar apenas o último REFRESH_TOKEN gerado"*; o refresh expira em 6 meses ou após 4 meses sem uso | [mercadolivre-connector.ts:29-43](../apps/web/src/engines/connectors/mercadolivre-connector.ts#L29) + [token-manager.ts:39-46](../apps/web/src/engines/connectors/token-manager.ts#L39) | ❌ risco |
| Usuário que autoriza | precisa ser **administrador** (operador dá `invalid_operator_user_id`) | — | dono confere |

### Riscos encontrados
1. **Refresh token de uso único não é persistido (risco alto).** O `TokenManager` guarda o refresh_token rotacionado **só na memória da instância**. Cada *cold start* na Vercel volta ao `MELI_REFRESH_TOKEN` da env, que pela doc já foi invalidado na primeira renovação. Hoje a renovação passa (prova: o 403 é na busca, não em `/oauth/token`), mas pela regra oficial isso é instável e tende a terminar em `invalid_grant`. **Correção:** gravar o refresh_token mais recente no banco (Neon, tabela de credenciais cifrada) e usar a env só como semente.
2. **`redirect_uri` variável.** Se a rota for aberta por `*.vercel.app` ou `www.`, o ML recusa. **Correção:** fixar `https://fusionbuy.atssistemas.ia.br/api/auth/mercadolivre/callback` (env `MELI_REDIRECT_URI`), exatamente como está cadastrado no app.
3. **Sem PKCE.** Recomendo implementar S256 (verifier em cookie httpOnly junto do `state`), como a doc de segurança pede. Isso só deve ser ligado no painel depois do deploy.
4. *(Menor)* O callback exibe o refresh_token em HTML. Com a correção 1 isso deixa de ser necessário: o callback grava no banco e mostra só "conectado".

### O que depende do dono
- Confirmar no DevCenter a **Redirect URI cadastrada** (ela deve ser exatamente a URL acima) e se **PKCE** e **refresh token / offline_access** estão habilitados.

---

## 3. Endpoints oficiais para pesquisar e consultar produtos

| Uso | Endpoint | Doc | Requisitos e limites |
|---|---|---|---|
| Buscar por texto ou GTIN | `GET /products/search?status=active&site_id=MLB&q=…` (ou `product_identifier=GTIN`, opcional `domain_id`, `offset`, `limit`) | `buscador-de-produtos` (disponível no Brasil) | Bearer + permissão "Publicação e sincronização" (`permissoes-funcionais`). Retorna **produtos de catálogo** (id `MLB…`, nome, atributos, `pictures`), **sem preço** |
| Detalhe e oferta vencedora | `GET /products/{product_id}` | `buscador-de-produtos` § Detalhe de produtos | Traz `permalink` (`…/p/MLB…`), `pictures` e **`buy_box_winner`** (`item_id`, `price`, `currency_id`, `shipping.free_shipping`, `seller_id`). `buy_box_winner` pode ser `null` (sem oferta ativa). Produtos "pai" nunca são compráveis (têm `children_ids`) |
| Detalhe de anúncios em lote | `GET /items/bulk?ids=ID1,ID2&attributes=body.id,body.price,…` | `itens-e-buscas` | Até 20 ids por chamada (multiget); resposta usa `status_code`; **`available_quantity` é referencial** (faixas 1, 50, 100…) |
| Itens de um vendedor | `/users/{id}/items/search` | `itens-e-buscas` | Só para a conta do próprio vendedor; **não serve** para comparador |
| Mais vendidos | `/highlights/MLB/category/{cat}` | `permissoes-funcionais` → "Métricas do negócio" | Exige outra permissão; útil para vitrine, não para busca |

**Limites gerais** (`termos-e-condicoes`, 2.2.3 e 7.8): o ML limita chamadas a seu critério e responde `429 local_rate_limited`. **Cláusula 5.3:** anúncios exibidos precisam ser atualizados em no máximo **6 horas** (e o app deve informar essa frequência). Qualquer cache nosso precisa ter TTL < 6 h.

---

## 4. Link de afiliado por produto

### Situação atual
- O Link Engine tem o provedor `mercadolivre` com estratégia `query-param`, que anexa **`matt_word=<MELI_LINK_AFFILIATE_TAG>`** à URL ([provider-catalog.ts:44-48](../apps/web/src/engines/link-engine/providers/provider-catalog.ts#L44)).
- **`MELI_LINK_AFFILIATE_TAG` não existe** em produção (`vercel env ls`: só `MELI_CLIENT_ID`, `MELI_CLIENT_SECRET` e `MELI_REFRESH_TOKEN`). Com isso o provedor fica inerte e **nenhum link do ML seria comissionado** hoje.
- `source-info.ts:36` já marca `mercadolivre` como `monetized: false`.

### Evidência
- **Doc do MCP (devsite):** nenhuma página sobre afiliados. As buscas "afiliados link de afiliado" (pt_br) só retornaram páginas de vendedor. **A API de desenvolvedores não tem recurso de afiliados.**
- **Site oficial do programa** (`afiliados.mercadolivre.com.br`): ao acessar sem login, a página redireciona para `/gz/account-verification` (verificação anti-robô). Não contornei. **Os termos do programa precisam ser lidos pelo dono, logado.**
- **Fontes secundárias** (blogs e guias, não oficiais; ver "Fontes"): o link oficial é gerado no **painel de Afiliados** (barra de afiliado na página do produto ou "Gerador de links") e sai como link curto **`meli.la`**, que leva **`matt_word`** (etiqueta do afiliado) **e `matt_tool`** (código da ferramenta). Comissão de cerca de 0–16% por categoria; janela de atribuição divergente entre as fontes (24 h × 30 dias). Ao menos uma fonte diz que os termos **proíbem encurtar, editar ou mascarar** o link gerado. Os projetos que "automatizam" usam **endpoint interno não documentado** com cookie de sessão. **Isso não é oficial e eu não recomendo.**

### Conclusão
- **Não há forma oficial e documentada de gerar link de afiliado por API.**
- A hipótese automatizável é **anexar `matt_word` + `matt_tool`** do dono à URL do produto (o que nosso Link Engine já faz pela metade, só com `matt_word`). Isso **só pode ser adotado se os termos do programa permitirem** e se o teste do item 6(b) comprovar a atribuição. Até lá, o ML deve continuar **`monetized: false`**.

### O que depende do dono
1. Estar inscrito e **aprovado** no Programa de Afiliados e Criadores do ML.
2. Gerar manualmente no painel **1 link** de um produto qualquer e me passar a URL expandida (sem login, ela mostra `matt_word`/`matt_tool`). **Não é credencial**, é a etiqueta pública.
3. Ler nos termos do programa: (a) se montar o link anexando os parâmetros é permitido; (b) a janela de atribuição; (c) se uso em comparador/site de terceiros é aceito.

---

## 5. Integração ao catálogo e à comparação (sem reinventar)

### ⚠️ Antes do código: risco contratual da API
Os **Termos do Programa de Desenvolvedores** (`termos-e-condicoes`, atualizados em 25/08/2026) dizem:
- **Cl. 2:** a API só pode ser usada *"para facilitar, melhorar o uso e a funcionalidade do Site"* e é proibido usá-la para *"desenvolver serviços e/ou produtos que concorram com os do Mercado Livre"*.
- **Cl. 5.2:** *"O Conteúdo do Mercado Livre exibido… não poderá ser confundido nem combinado com o conteúdo de terceiros."*

Um comparador que mostra ofertas do ML **lado a lado** com Awin e Amazon pode ser enquadrado nessas cláusulas, e o ML pode suspender o app sem aviso (cl. 14). **Recomendo que o dono consulte o ML pelo canal de suporte do DevCenter (cl. 16.4)** antes de ligar a busca por API em produção. Se a resposta for negativa, a alternativa segura é igual ao que já fazemos com a Amazon: **atalho "Ver no Mercado Livre"** (busca no site com link de afiliado), sem consumir a API.

### Encaixe técnico proposto (se liberado)
Somente **2 arquivos** mudam. O pipeline (Intent → `Promise.allSettled` → validação → ranking → dedup → importados por último) continua intacto, porque o conector é só mais uma promessa isolada. Se falhar, Awin, Amazon (`fusionbuybr-20`) e AliExpress (Awin 18879) não são afetados.

1. **`mercadolivre-connector.ts`, `fetchFromPartner`:**
   - `GET /products/search?status=active&site_id=MLB&q=<termos>&limit=10`
   - descartar produtos com `children_ids` (pai);
   - para cada produto: `GET /products/{id}`, buscando a `buy_box_winner` (concorrência limitada, até 10, e timeout atual);
   - opcional: `GET /items/bulk?ids=<item_ids>&attributes=body.id,body.permalink,body.available_quantity,body.thumbnail` (1 chamada para 10 itens);
   - `priceMax` aplicado **depois** (o `/products/search` não tem filtro de preço documentado).
2. **`normalizers/mercadolivre.ts`:** novo mapeamento:
   - `id = ml:<product_id>`; `title = name`; imagem = `pictures[0].url`;
   - preço = `buy_box_winner.price`; frete grátis = `buy_box_winner.shipping.free_shipping`;
   - URL = `permalink` do produto (`/p/MLB…`);
   - `inStock = buy_box_winner != null`;
   - **descartar** produto sem `buy_box_winner` (sem preço, não entra na comparação);
   - remover o fallback `picsum.photos` e o fallback de URL `/p/{item.id}`, que é **errado** (`/p/` recebe product_id, não item_id; [normalizers/mercadolivre.ts:59,70](../apps/web/src/engines/connectors/normalizers/mercadolivre.ts#L59)).
3. **OAuth:** correções do item 2 (refresh persistido, redirect fixa, PKCE).
4. **Afiliado:** `matt_word` + `matt_tool` no Link Engine, ligado **só** depois do item 6(b) aprovado. Até lá, ofertas do ML ficam com `monetized: false` e o ranking não as favorece.
5. **Cache:** TTL ≤ 6 h por termo (cl. 5.3).
6. **Testes:** fixture JSON do exemplo oficial de `/products/{id}` → normalizador; teste de que a falha do ML não altera o resultado Awin/Amazon/AliExpress (já coberto pelo `allSettled`, mas fica explícito).

**Custo por busca:** 1 + até 10 (+1) chamadas. Com latência de cerca de 300 ms por chamada e paralelismo, deve caber no orçamento atual. Será medido no teste.

---

## 6. Plano de teste que PROVA (regra do dono: retornar produtos ≠ concluído)

### (a) O link leva ao produto certo (automatizável; script em `scripts/`, sem alterar produção)
Para 20 buscas da bateria (`recovery-battery.mjs`), pegar as ofertas `connector=mercadolivre` e, para cada uma:
1. resolver a URL final **já com os parâmetros de afiliado**, seguindo redirects (`meli.la` → `mercadolivre.com.br/...`);
2. verificar que a URL final contém o **mesmo `MLB…`** (product_id ou item_id) da oferta;
3. verificar que os parâmetros **`matt_word`/`matt_tool` sobrevivem** ao redirect (ou que o cookie de afiliado é gravado, se o ML os consumir no redirect);
4. comparar o preço exibido no Fusion Buy com `/products/{id}` (tolerância de 0% se consultado no mesmo minuto);
5. **critério:** 100% dos links no produto certo, 0 links 404 ou para página de busca genérica.

### (b) A atribuição de afiliado é contabilizada (manual e controlada; só o dono pode fazer)
1. Anotar no painel de Afiliados os contadores atuais (cliques/visitas, se o painel mostrar).
2. Em um navegador limpo (aba anônima, **outra conta compradora**, não a do afiliado, porque autocompra costuma ser excluída; confirmar nos termos), abrir o Fusion Buy, buscar e clicar em uma oferta do ML.
3. Conferir se o clique aparece no painel (prazo a confirmar).
4. Fazer **1 compra real de baixo valor** pelo link (ou aguardar uma venda orgânica) e acompanhar o status "pendente" → "confirmada" no painel.
5. **Critério de conclusão:** a venda aparece no painel atribuída à etiqueta da Fusion Buy. Só então o ML vira `monetized: true` e a integração é dada como concluída.
6. **Controle negativo:** o mesmo produto aberto sem os parâmetros **não** deve gerar atribuição. Isso prova que é o nosso link que conta.

---

## Proposta de mudança (nada foi feito; aguarda aprovação)

| Ordem | Mudança | Pré-requisito do dono |
|---|---|---|
| P1 | Logar o corpo do 403 (sem segredos) para confirmar a causa | — |
| P2 | OAuth: refresh_token persistido no banco, `MELI_REDIRECT_URI` fixa, PKCE S256 | Confirmar a Redirect URI cadastrada e o PKCE no DevCenter |
| P3 | Conector `/products/search` + `/products/{id}` + `/items/bulk`, novo normalizador e cache < 6 h | Permissão "Publicação e sincronização" ativa **e** OK do ML quanto ao uso em comparador (cl. 2/5.2) |
| P3-alt | Se o ML não liberar: atalho "Ver no Mercado Livre" (como Amazon), sem API | Link de afiliado de exemplo |
| P4 | Link Engine: `matt_word` + `matt_tool` | Aprovação no programa + termos lidos + 1 link gerado no painel |
| P5 | Script de prova 6(a) e roteiro 6(b) | Compra de teste |

**Nada disso quebra Awin, Amazon (`fusionbuybr-20`) nem AliExpress (Awin 18879):** a mudança fica restrita a `mercadolivre-connector.ts`, `normalizers/mercadolivre.ts`, `mercadolivre-oauth.ts`, às rotas `auth/mercadolivre/*` e ao provedor `mercadolivre` no Link Engine.

---

## Fontes

**Oficiais (MCP `mercadolivre-devsite-mcp`, pt_br):** `itens-e-buscas`, `erro-403`, `permissoes-funcionais`, `buscador-de-produtos`, `autenticacao-e-autorizacao`, `gerenciar-ips-de-um-aplicativo`, `termos-e-condicoes`; (en_us) `items-and-searches`.

**Secundárias (não oficiais, só para o programa de afiliados; confirmar no painel):**
- [Rally de Vendas — Afiliados e Criadores ML](https://rallydevendas.com.br/blog/afiliados-criadores-mercado-livre)
- [HunterHub — comissão por categoria](https://hunterhub.com.br/blog/programa-de-afiliados-mercado-livre-como-funciona-comissao-afiliados-ml/)
- [FluxoPromo — matt_word/matt_tool](https://fluxopromo.com/blog/afiliado-mercado-livre-como-funciona)
- [Divulga Ninja — status pendente/confirmado](https://www.divulganinja.com.br/blog/como-funciona-programa-afiliados-mercado-livre-2026/)
- [Conta Ágil — link sem gerador não comissiona](https://www.contaagil.com/contabilidade-digital/afiliado-no-mercado-livre-como-comecar-do-zero-e-gerar-renda/)
- [Smart Afiliado — gerador e barra de afiliado](https://smartafiliado.com/blog/afiliado-mercado-livre-guia/)
- [Grupo Zap — meli.la e matt_tool](https://grupozap.online/afiliados/mercado-livre)
- [Bot do Afiliado — "API" de afiliados (não oficial)](https://botdoafiliado.com/blog/api-de-afiliados-do-mercado-livre/)
- [GitHub Afilimax/mercado-livre-provider — endpoint interno via cookie (não recomendado)](https://github.com/Afilimax/mercado-livre-provider)
