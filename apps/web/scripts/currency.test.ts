/**
 * Testes · Câmbio (USD -> BRL, cotação real PTAX/BCB)
 * Cobre: convertToBRL (puro), FxRateProvider (cache, fallback nunca lança,
 * seleção da cotação mais recente no período, indisponibilidade da API).
 */
import { convertToBRL, FxRateProvider } from "../src/engines/connectors/currency";
import type { HttpClient } from "../src/engines/connectors/http";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  PASS · ${name}`);
  } else {
    failed++;
    console.log(`  FAIL · ${name}`);
  }
}

const mockHttp = (impl: (url: string) => Promise<unknown>): HttpClient => ({
  getJson: (async (url: string) => impl(url)) as HttpClient["getJson"],
  postForm: (async () => ({})) as HttpClient["postForm"],
});

async function run() {
  console.log("[1] convertToBRL (função pura)");
  check("BRL passa direto, nunca converte", JSON.stringify(convertToBRL(100, "BRL", 5.2)) === JSON.stringify({ value: 100, converted: false }));
  check("BRL (case-insensitive) passa direto", convertToBRL(100, "brl", 5.2).converted === false);
  check("moeda ausente/undefined assume BRL (nunca inventa moeda estrangeira)", convertToBRL(100, undefined, 5.2).converted === false);
  check("USD com taxa real converte corretamente", convertToBRL(100, "USD", 5.2).value === 520);
  check("USD com taxa real marca converted=true", convertToBRL(100, "USD", 5.2).converted === true);
  check("USD sem taxa disponível mantém valor original (nunca inventa taxa)", JSON.stringify(convertToBRL(100, "USD", null)) === JSON.stringify({ value: 100, converted: false }));
  check("moeda não suportada (ex.: EUR) mantém valor original", JSON.stringify(convertToBRL(100, "EUR", 5.2)) === JSON.stringify({ value: 100, converted: false }));
  check("arredonda para 2 casas decimais (33.333 * 3 = 99.999 -> 100)", convertToBRL(33.333, "USD", 3).value === 100);

  console.log("\n[2] FxRateProvider — cotação real (mock da API oficial PTAX/BCB)");
  let calls = 0;
  const fx1 = new FxRateProvider(
    mockHttp(async () => {
      calls++;
      return {
        value: [
          { cotacaoCompra: 5.0, cotacaoVenda: 5.01, dataHoraCotacao: "2026-07-10 13:00:00.0" },
          { cotacaoCompra: 5.1, cotacaoVenda: 5.11, dataHoraCotacao: "2026-07-14 13:00:00.0" },
          { cotacaoCompra: 5.05, cotacaoVenda: 5.06, dataHoraCotacao: "2026-07-12 13:00:00.0" },
        ],
      };
    }),
  );
  const rate1 = await fx1.getUsdToBrlRate();
  check("retorna a cotação de venda mais recente do período (não a última do array)", rate1 === 5.11);
  const rate1Again = await fx1.getUsdToBrlRate();
  check("cacheia por 1h — não chama a API de novo", calls === 1 && rate1Again === 5.11);

  console.log("\n[3] FxRateProvider — nunca lança (API oficial indisponível)");
  const fxTimeout = new FxRateProvider(
    mockHttp(async () => {
      throw new Error("timeout");
    }),
  );
  const rateTimeout = await fxTimeout.getUsdToBrlRate();
  check("erro de rede -> null (nunca lança, nunca inventa taxa)", rateTimeout === null);

  const fxEmpty = new FxRateProvider(mockHttp(async () => ({ value: [] })));
  check("período sem cotação publicada -> null", (await fxEmpty.getUsdToBrlRate()) === null);

  const fxMalformed = new FxRateProvider(mockHttp(async () => ({})));
  check("resposta sem campo 'value' -> null", (await fxMalformed.getUsdToBrlRate()) === null);

  const fxBadRate = new FxRateProvider(
    mockHttp(async () => ({ value: [{ cotacaoCompra: 5, cotacaoVenda: -1, dataHoraCotacao: "2026-07-15 13:00:00.0" }] })),
  );
  check("cotação inválida (<=0) -> null", (await fxBadRate.getUsdToBrlRate()) === null);

  console.log("\n[4] FxRateProvider — instâncias isoladas (sem cache compartilhado)");
  let callsB = 0;
  const fx2 = new FxRateProvider(
    mockHttp(async () => {
      callsB++;
      return { value: [{ cotacaoCompra: 5, cotacaoVenda: 5.5, dataHoraCotacao: "2026-07-15 13:00:00.0" }] };
    }),
  );
  const rate2 = await fx2.getUsdToBrlRate();
  check("instância nova (cache próprio) chama a API normalmente", callsB === 1 && rate2 === 5.5);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
