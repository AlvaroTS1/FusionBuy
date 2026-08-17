# AFFILIATE ENGINE — Fusion Commerce OS

O Affiliate Engine gerencia **programas de afiliados, links, comissões e parceiros**. Ele
resolve o link monetizável de um produto **depois** que a decisão já foi tomada por mérito.

## 1. Responsabilidade única

Monetizar links e gerir o relacionamento de afiliados.

**Nunca faz:** pesquisar (Search), recomendar (Recommendation), ordenar (Ranking). A
comissão **jamais** influencia a ordem ou a recomendação.

## 2. O que gerencia

- **Parceiros / programas** — cadastro, credenciais, regras de cada programa.
- **Links** — geração de links rastreáveis por parceiro/campanha.
- **Comissões** — modelos (por clique, por venda, por lead), taxas, janelas de atribuição.
- **Atribuição** — associar conversões às interações corretas.

## 3. Contrato

```
Entrada: ProductRef (+ marketplace/offer escolhido pela Recommendation)
Saída:   AffiliateLink { url, partner, campaign, trackingId }
         CommissionRecord { model, rate, window, status }
Evento:  affiliate.link_resolved
```

## 4. Fluxo

```
Recommendation escolhe o produto/oferta (por valor)
        → Affiliate resolve o melhor programa disponível para aquela oferta
        → gera link rastreável
        → registra atribuição potencial
        → entrega AffiliateLink para a resposta (via orquestração)
        → conversões futuras atualizam CommissionRecord (via eventos)
```

## 5. Princípio de integridade (não-viés)

> A recomendação é decidida por **valor ao usuário**. O Affiliate atua **após** essa decisão.
> Se um produto recomendado não tiver programa de afiliado, ele **continua** sendo
> recomendado — a monetização nunca sobrepõe o mérito.

Isso protege a confiança, que é o ativo central do sistema.

## 6. Integração com Connectors

Cada marketplace pode ter regras de afiliado próprias. O Affiliate consulta o conector
apropriado (via [`connectors/`](../connectors/)) para credenciais e formatos de link, mas
mantém a lógica de comissão/atribuição centralizada.

## 7. Fronteiras

- ❌ Não pesquisa. ❌ Não recomenda. ❌ Não ranqueia. ❌ Não distorce resultados por comissão.

Ver também: [RECOMMENDATION_ENGINE.md](RECOMMENDATION_ENGINE.md) · [MODULES.md](MODULES.md)
