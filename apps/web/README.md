# Fusion Buy AI — Web (produção)

App Next.js (App Router) do Fusion Buy AI: busca inteligente, decisão explicada, comparação,
favoritos e conectores oficiais de comércio. Roda em **modo demo sem nenhuma credencial**
(catálogo seed + fonte real Apple/iTunes) e ativa fontes/recursos conforme as variáveis de
ambiente.

## Rodar localmente

```bash
npm install         # gera o Prisma client (postinstall)
npm run dev         # http://localhost:3000  (modo demo)
```

Produção local:

```bash
npm run build
npm run start       # http://localhost:3000
```

Modo completo (opcional): `cp .env.example .env`, preencha `DATABASE_URL`/`OPENAI_API_KEY`,
depois `npm run db:up && npm run setup && npm run start`.

## Deploy na Vercel

1. Faça push do repositório para o GitHub.
2. Na Vercel: **Add New → Project → Import** o repositório.
3. Em **Root Directory**, selecione **`apps/web`** (o app fica nesse subdiretório).
4. Framework: **Next.js** (auto-detectado). Build/Install: padrão.
5. (Opcional) Adicione variáveis de ambiente — veja abaixo. Nenhuma é obrigatória para o
   app subir em modo demo com produtos reais da Apple.
6. **Deploy**.

## Variáveis de ambiente

Todas são **opcionais** — sem elas o app funciona (demo + Apple real). Lista completa em
[`.env.example`](.env.example). Principais:

| Variável | Efeito |
|----------|--------|
| `DATABASE_URL` | Liga o Postgres (Prisma). Ausente → repositório em memória (seed). |
| `OPENAI_API_KEY` | Liga a IA (interpretação/visão/resumos). Ausente → parser por regras. |
| `EBAY_CLIENT_ID` / `EBAY_CLIENT_SECRET` | Ativa a fonte real eBay (code-complete). |
| `MELI_CLIENT_ID` / `MELI_CLIENT_SECRET` | Ativa a fonte real Mercado Livre. |
| `FEATURE_OPENFOODFACTS` | `on` liga a fonte aberta Open Food Facts. |
| `FEATURE_<ID>` | Liga/desliga cada adapter individualmente (padrão: on). |

## Rotas

- App: `/`
- API: `/api/search`, `/api/decision`, `/api/products`, `/api/health`,
  `/api/connectors` (health monitor do hub), `/api/subscribe`, `/api/auth/status`
- Metadata: `/manifest.webmanifest`, `/icon.svg`

## Scripts úteis

`npm run typecheck` · `npm run lint` · `npm run build`
