/**
 * Connectors · Câmbio (USD -> BRL)
 * Cotação real via API oficial do Banco Central do Brasil (PTAX/Olinda),
 * confirmada ao vivo antes da implementação. Nunca usa uma taxa fixa ou
 * inventada: se a cotação real não estiver disponível, quem chama decide o
 * fallback (normalizadores mantêm o valor original, sinalizado como não
 * convertido — nunca fabricam número).
 */
import { defaultHttp, type HttpClient } from "./http";
import { TtlCache } from "./resilience";

const BCB_BASE = "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata";
const CACHE_KEY = "usd-brl";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1h — mesma janela usada pelos demais conectores
const LOOKBACK_DAYS = 8; // cobre fins de semana/feriados sem publicação PTAX

interface PtaxEntry {
  cotacaoCompra: number;
  cotacaoVenda: number;
  dataHoraCotacao: string;
}

interface PtaxPeriodoResponse {
  value?: PtaxEntry[];
}

function bcbDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}-${dd}-${d.getFullYear()}`;
}

/**
 * Provedor de cotação USD->BRL (PTAX/BCB), com cache de 1h. Classe (não
 * módulo-singleton) para permitir instâncias isoladas em teste, como o
 * padrão já usado em AwinApiClient.
 */
export class FxRateProvider {
  private readonly cache = new TtlCache<number>(CACHE_TTL_MS);

  constructor(private readonly http: HttpClient = defaultHttp) {}

  /**
   * Cotação de venda do dólar (PTAX) mais recente disponível no período.
   * Nunca lança — retorna null se a API oficial estiver indisponível ou sem
   * dado publicado na janela consultada.
   */
  async getUsdToBrlRate(): Promise<number | null> {
    const cached = this.cache.get(CACHE_KEY);
    if (cached != null) return cached;

    try {
      const end = new Date();
      const start = new Date(end);
      start.setDate(start.getDate() - LOOKBACK_DAYS);
      const url =
        `${BCB_BASE}/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)` +
        `?@dataInicial='${bcbDate(start)}'&@dataFinalCotacao='${bcbDate(end)}'&$format=json`;

      const data = await this.http.getJson<PtaxPeriodoResponse>(url);
      const entries = data.value ?? [];
      if (entries.length === 0) return null;

      const latest = [...entries].sort((a, b) => a.dataHoraCotacao.localeCompare(b.dataHoraCotacao)).at(-1);
      const rate = latest?.cotacaoVenda;
      if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return null;

      this.cache.set(CACHE_KEY, rate);
      return rate;
    } catch {
      return null; // API oficial indisponível -> quem chama decide o fallback (nunca inventa taxa)
    }
  }
}

export interface ConvertedPrice {
  value: number;
  converted: boolean;
}

/**
 * Converte para BRL somente com taxa real (nunca fabrica cotação). BRL passa
 * direto; USD converte se houver taxa disponível; qualquer outra moeda ou
 * taxa indisponível mantém o valor original, sinalizado como não convertido.
 */
export function convertToBRL(amount: number, currency: string | null | undefined, usdBrlRate: number | null): ConvertedPrice {
  const cur = (currency ?? "BRL").toUpperCase();
  if (cur === "BRL") return { value: amount, converted: false };
  if (cur === "USD" && usdBrlRate != null) {
    return { value: Math.round(amount * usdBrlRate * 100) / 100, converted: true };
  }
  return { value: amount, converted: false };
}
