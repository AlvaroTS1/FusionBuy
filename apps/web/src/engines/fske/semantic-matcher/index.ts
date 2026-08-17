/**
 * FSKE · Semantic Matcher
 * Pontua um produto candidato (0-100) contra o FskeResult da consulta.
 * Determinístico — mesma entrada sempre produz a mesma pontuação, sem IA.
 * Não decide se o produto entra ou sai da busca (isso é do Search Quality
 * Engine); só produz um NÚMERO que outras camadas (Feed Store, composição
 * de relevância) podem usar pra ordenar/priorizar.
 */
import { detectCategoryFromText } from "../taxonomy";
import { detectBrand } from "../brands";
import { detectFamily, detectLine } from "../families";
import type { FskeResult, SemanticScore } from "../types";

export interface ScorableProduct {
  title: string;
  brandName: string;
  categoryName: string;
}

export function scoreProduct(fske: FskeResult, product: ScorableProduct): SemanticScore {
  const reasons: string[] = [];
  let score = 50;
  let downranked = false;

  const productText = `${product.title} ${product.categoryName}`;

  if (fske.category) {
    const productCategory = detectCategoryFromText(productText);
    if (productCategory === fske.category) {
      score += 30;
      reasons.push(`categoria compatível (${fske.category})`);
    } else if (productCategory && fske.semanticDownrank.includes(productCategory)) {
      score -= 40;
      downranked = true;
      reasons.push(`categoria "${productCategory}" nunca compete com "${fske.category}"`);
    } else if (productCategory) {
      score -= 10;
      reasons.push(`categoria diferente (${productCategory})`);
    }
  }

  if (fske.brand) {
    const productBrand = detectBrand(`${product.brandName} ${product.title}`);
    if (productBrand === fske.brand) {
      score += 15;
      reasons.push(`marca compatível (${fske.brand})`);
    } else if (productBrand) {
      score -= 15;
      reasons.push(`marca diferente (${productBrand})`);
    }
  }

  if (fske.family) {
    const productFamily = detectFamily(productText);
    if (productFamily === fske.family) {
      score += 15;
      reasons.push(`família compatível (${fske.family})`);
      if (fske.line) {
        const productLine = detectLine(productText, productFamily);
        if (productLine?.line === fske.line) {
          score += 20;
          reasons.push(`linha compatível (${fske.line})`);
        } else if (productLine) {
          score -= 15;
          reasons.push(`linha diferente (${productLine.line} != ${fske.line})`);
        }
      }
    }
  }

  score = Math.max(0, Math.min(100, score));
  return { score, downranked, reasons };
}
