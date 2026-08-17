# VISION ENGINE — Fusion Commerce OS

O Vision Engine recebe **imagens** e extrai **atributos**. Ele é um produtor de dados
estruturados, nunca um tomador de decisão comercial.

## 1. Responsabilidade única

Analisar imagens e produzir `ImageAttributes`.

**Nunca faz:** recomendar produtos, pesquisar, decidir a intenção. Ele descreve o que vê;
outros motores decidem o que fazer com isso.

## 2. O que extrai

| Sinal | Descrição |
|-------|-----------|
| Objetos | reconhecimento e classificação do(s) item(ns) |
| OCR | texto presente na imagem (modelos, especificações, etiquetas) |
| Logotipos | identificação de marca |
| Cores | paleta dominante e cores nomeadas |
| Texturas/materiais | couro, metal, tecido, madeira... |
| Formato | forma e tipo do objeto |
| Dimensões aproximadas | estimativa relativa quando possível |
| Embedding de imagem | vetor para busca multimodal (via Vector) |

## 3. Contrato

```
ImageInput { mediaRef, actor, context }
        ↓
ImageAttributes {
  objects:     DetectedObject[]
  ocrText:     string[]
  logos:       BrandGuess[]
  colors:      ColorInfo[]
  textures:    string[]
  shape:       string
  dimensions?: ApproxDimensions
  imageVector: VectorRef        // para busca "igual a essa foto"
  confidence:  float
}
```

Emite o evento `image.analyzed`, consumido principalmente pelo Intent Engine.

## 4. Papel no fluxo multimodal

```
"Encontre uma geladeira igual a essa foto"
  Vision → ImageAttributes (tipo, cor, marca provável, image-embedding)
  Intent → PurchaseIntent (categoria: geladeira, atributos derivados)
  Search → busca multimodal (imageVector + filtros)
```

## 5. Neutralidade de modelo

Os modelos de visão (detecção, OCR, embedding de imagem) ficam atrás de portas
(`VisionPort`, `EmbeddingPort`), permitindo trocar provedor ou usar **modelos locais** sem
tocar o domínio.

## 6. Escala e operação

- Processamento **assíncrono** (imagens são cargas pesadas): fila + backpressure.
- Imagens originais no object store; apenas `Ref` circula nos contratos.
- Cache de análises para imagens repetidas.

## 7. Fronteiras

- ❌ Não recomenda. ❌ Não busca. ❌ Não conclui intenção sozinho — entrega atributos ao
  Intent.

Ver também: [VECTOR_SEARCH.md](VECTOR_SEARCH.md) · [MODULES.md](MODULES.md)
