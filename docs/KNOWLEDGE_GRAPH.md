# KNOWLEDGE GRAPH — Fusion Commerce OS

O Knowledge Graph é o **conhecimento** do sistema. Ele **não** guarda milhões de produtos —
guarda o entendimento sobre o mundo dos produtos: categorias, atributos, materiais, marcas,
tecnologias, tipos, características e, sobretudo, **relações**.

> Regra: nunca depender exclusivamente da LLM para conhecer um produto. O conhecimento é
> explícito, versionado e auditável — vive aqui, não em um prompt.

## 1. Papel no sistema

- **Enriquece a intenção:** ao receber "tênis para corrida", expande para atributos
  implícitos (drop, amortecimento, tipo de pisada, respirabilidade) e marcas afins.
- **Guia a busca:** fornece sinônimos, atributos filtráveis e compatibilidades.
- **Habilita compatibilidade:** "TV para jogar Playstation" → HDMI 2.1, 120Hz, VRR, ALLM.
- **Sustenta a recomendação:** relações `COMPATIBLE_WITH`, `USED_FOR`, `SIMILAR_TO`.

## 2. Modelo do grafo

**Nós (tipos):**
`Category`, `Subcategory`, `Attribute`, `AttributeValue`, `Material`, `Brand`,
`Technology`, `Type`, `Feature`, `UseCase`, `Standard`.

**Arestas (relações):**
- `IS_A` — hierarquia de categorias (tênis_corrida `IS_A` calçado).
- `HAS_ATTRIBUTE` — categoria → atributo relevante.
- `HAS_VALUE` — atributo → valores possíveis.
- `MADE_OF` — produto/tipo → material.
- `COMPATIBLE_WITH` — compatibilidades técnicas.
- `USED_FOR` — categoria/tecnologia → caso de uso.
- `SIMILAR_TO` / `ALTERNATIVE_TO` — relações de similaridade.
- `PRODUCED_BY` — linha → marca.
- `REQUIRES` / `IMPLIES` — dependências e implicações.

## 3. Cobertura de conhecimento (nasce amplo)

O grafo nasce preparado para praticamente qualquer categoria existente, incluindo:

Esportes · Academia · Moda · Eletrônicos · Informática · Celulares · Fotografia · Vídeo ·
Games · Consoles · Casa · Decoração · Ferramentas · Automóveis · Motos · Camping · Pesca ·
Pet · Saúde · Beleza · Instrumentos Musicais · Livros · Brinquedos · Jardinagem ·
Construção · Iluminação · Móveis · Viagem · Cozinha · Eletrodomésticos · Climatização ·
Energia Solar · Smart Home · Wearables · Impressão 3D · Robótica · Drones · Colecionáveis ·
Joias · Pedras Preciosas · Relógios.

Para cada domínio, o grafo modela **atributos relevantes e suas relações**, não instâncias
de produto.

## 4. Exemplo — domínio "tênis de corrida"

```
Category: Tênis de Corrida  IS_A  Calçado Esportivo
  HAS_ATTRIBUTE → Drop (mm), Amortecimento, Tipo de Pisada, Peso, Respirabilidade
  Tipo de Pisada  HAS_VALUE → Neutra | Pronada | Supinada
  USED_FOR → Corrida de Rua, Trail, Maratona
  COMPATIBLE_WITH → Palmilha de Pisada Pronada (quando Pisada = Pronada)
  PRODUCED_BY → Nike, Asics, Adidas, Mizuno, Olympikus...
```

## 5. Exemplo — "TV para jogar Playstation"

```
UseCase: Jogar PlayStation 5
  REQUIRES → HDMI 2.1, 4K@120Hz, VRR, ALLM
  IMPLIES  → Baixo input lag, Modo Game
Category: TV  HAS_ATTRIBUTE → Painel (OLED/QLED/LED), Taxa de Atualização, HDR...
```

O Intent Engine consulta essas relações para transformar uma frase vaga em uma
`SearchQuery` precisa.

## 6. Governança e evolução

- Conhecimento é **versionado**; mudanças são auditáveis.
- Pode ser **semeado** por especialistas e **expandido** por curadoria assistida por IA —
  mas a IA propõe, o grafo é a fonte da verdade.
- Novos domínios entram como subgrafos, sem afetar os existentes (alta coesão, baixo
  acoplamento também no conhecimento).

## 7. O que o Knowledge Graph NUNCA faz

- ❌ Não armazena o catálogo de produtos (isso é do Product Index).
- ❌ Não busca (isso é do Search).
- ❌ Não recomenda (isso é do Recommendation).

Ver também: [PRODUCT_INDEX.md](PRODUCT_INDEX.md) · [SEARCH_ENGINE.md](SEARCH_ENGINE.md) · [MODULES.md](MODULES.md)
