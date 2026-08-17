/**
 * Kernel · Container (Dependency Injection / Composition Root)
 * Monta o grafo de dependencias uma unica vez. Seleciona implementacoes
 * conforme o ambiente (Postgres vs. memoria, LLM vs. null).
 */
import { config } from "./config";
import { logger } from "./logger";
import type { ProductRepository } from "@/engines/product-index/repository";
import { MemoryProductRepository } from "@/engines/product-index/memory-repository";
import { ConnectorRegistry } from "@/engines/connectors/registry";
import { IntentEngine } from "@/engines/intent/intent-engine";
import { SearchEngine } from "@/engines/search/search-engine";
import { CachedSearchEngine } from "@/lib/search-cache";
import type { LlmPort } from "@/engines/gpt/llm-port";
import { nullLlm } from "@/engines/gpt/null-adapter";
import { DiscoveryService } from "@/services/discovery-service";

export interface Container {
  repo: ProductRepository;
  connectors: ConnectorRegistry;
  llm: LlmPort;
  intent: IntentEngine;
  search: SearchEngine;
  discovery: DiscoveryService;
}

let instance: Container | null = null;

function buildRepository(): ProductRepository {
  if (config.database.enabled) {
    // Import dinamico: so carrega Prisma quando ha DATABASE_URL.
    try {
      const { PrismaProductRepository } = require("@/engines/product-index/prisma-repository");
      logger.info("using PrismaProductRepository (Postgres)");
      return new PrismaProductRepository();
    } catch (err) {
      logger.warn("Prisma indisponivel, caindo para memoria", { err: String(err) });
    }
  }
  logger.info("using MemoryProductRepository (modo demo)");
  return new MemoryProductRepository();
}

function buildLlm(): LlmPort {
  if (config.llm.enabled) {
    try {
      const { createOpenAiLlm } = require("@/engines/gpt/openai-adapter");
      logger.info("using OpenAI LLM", { model: config.llm.model });
      return createOpenAiLlm();
    } catch (err) {
      logger.warn("OpenAI indisponivel, LLM desligada", { err: String(err) });
    }
  }
  return nullLlm;
}

export function getContainer(): Container {
  if (instance) return instance;

  const repo = buildRepository();
  const connectors = new ConnectorRegistry(repo);
  const llm = buildLlm();
  const intent = new IntentEngine(llm);
  // Cache global de busca (Objetivo 1): extensão do Search Engine, mesma
  // interface — nenhuma linha de search-engine.ts é alterada.
  const search = new CachedSearchEngine(connectors);
  const discovery = new DiscoveryService(intent, search, llm);

  instance = { repo, connectors, llm, intent, search, discovery };
  return instance;
}
