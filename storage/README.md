# storage/ — Persistência (poliglota)

Adaptadores e configuração dos mecanismos de persistência. **Persistência poliglota**: cada
necessidade usa o store adequado. Motores nunca acessam storage diretamente — apenas por
**repositórios/portas** implementados em `infrastructure/` de cada motor.

## Subpastas
- `postgres/` — estado transacional (relacional).
- `vector-db/` — embeddings para busca semântica/multimodal.
- `graph-db/` — Knowledge Graph (nós e relações).
- `cache/` — sessões quentes e consultas recorrentes.
- `object-store/` — imagens e mídias.

## Fronteira de dados
- Cada motor é **dono** do seu dado; nenhum motor lê a tabela de outro.
- Compartilhamento por eventos/contratos, nunca por JOIN entre domínios.
- Isso permite extrair um motor para microserviço com seu próprio banco.

> **Fase 0:** nenhum schema implementado. Estratégia em [../docs/DATABASE.md](../docs/DATABASE.md).
