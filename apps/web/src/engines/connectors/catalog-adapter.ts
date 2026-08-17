/**
 * Connectors · Catalog Adapter (Sprint 7)
 * Adapter universal genérico, dirigido pela PlatformSpec do catálogo. Implementa a
 * interface completa (search/getProduct/normalize/health/authenticate/capabilities)
 * herdando toda a resiliência da base. Enquanto não há integração bespoke + credencial,
 * doSearch retorna [] — jamais dados inventados. O estado reflete a realidade do catálogo.
 */
import type { PlatformSpec } from "./universal-connector";
import { UniversalAdapter, type AdapterRuntime } from "./universal-adapter";

export class CatalogAdapter extends UniversalAdapter {
  constructor(spec: PlatformSpec, rt?: AdapterRuntime) {
    super(spec, rt);
  }
}
