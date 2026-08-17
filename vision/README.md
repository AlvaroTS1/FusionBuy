# Vision Engine

**Motor #9 · Bounded Context**

## Responsabilidade única
Receber **imagens** e extrair **atributos**: objetos, OCR, logotipos, cores, texturas,
formato, dimensões aproximadas e embedding de imagem para busca multimodal.

## Nunca faz
- ❌ Recomendar produtos.
- ❌ Pesquisar.
- ❌ Concluir a intenção (entrega atributos ao Intent).

## Contratos
- **Consome:** `ImageInput`.
- **Produz:** `ImageAttributes` (inclui `imageVector`); evento `image.analyzed`.

## Estrutura (Clean Architecture)
- `domain/` — modelo de atributos visuais, confiança.
- `application/` — casos de uso de análise + portas (`VisionPort`, `EmbeddingPort`).
- `infrastructure/` — adaptadores de visão/embedding (externos ou locais), object store.
- `contracts/` — DTOs/eventos públicos.

> Processamento assíncrono (carga pesada). Doc: [../docs/VISION_ENGINE.md](../docs/VISION_ENGINE.md).
