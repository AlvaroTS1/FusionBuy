/**
 * Feed Engine · Downloader (Missão Omega — AWIN Oficial V1)
 * Baixa o CSV oficial via productdata.awin.com — NUNCA usa o OAuth Publisher
 * (AWIN_OAUTH_TOKEN). Confirmado na documentação oficial (help.awin.com):
 *
 *   https://productdata.awin.com/datafeed/download/apikey/{API_KEY}/fid/{FEED_ID}
 *     /format/csv/delimiter/%2C/compression/gzip/adultcontent/0
 *
 * STREAMING de ponta a ponta — evidência real de produção obrigou isso:
 *   1ª tentativa (buffer único + gunzipSync): "instance was killed because it
 *   ran out of available memory" no merchant Adidas BR.
 *   2ª tentativa (gunzip em stream, mas ainda juntando tudo numa string):
 *   "JavaScript heap out of memory" (heap chegou a ~1.8GB) — o feed da Adidas
 *   é grande o bastante pra isso importar de verdade (a doc da Awin documenta
 *   até 1M produtos/feed).
 *   Correção final: descompressão em stream (zlib.createGunzip) + decodificação
 *   incremental (TextDecoder com stream:true, nunca corta um caractere UTF-8
 *   multibyte ao meio) + callback por pedaço — quem chama (registry.ts) processa
 *   e descarta cada pedaço via o parser incremental (csv-parser.ts), sem NUNCA
 *   montar o CSV inteiro nem a lista inteira de linhas em memória.
 *
 * Nunca lança: falha de rede/HTTP vira resultado {ok:false, error}.
 */
import { createGunzip } from "zlib";
import { Readable } from "stream";
import { feedConfig } from "./config";

const BASE = "https://productdata.awin.com/datafeed/download";
const TIMEOUT_MS = 9 * 60 * 1000; // a Awin documenta até 10min de timeout de servidor pra gerar o arquivo

export interface FeedDownloadResult {
  ok: boolean;
  status: number | null;
  error: string | null;
}

/** Monta a URL de download — nunca loga a API key (mesma disciplina do resto do projeto). */
export function buildFeedUrl(feedId: string): string {
  const key = feedConfig.datafeedApiKey();
  return `${BASE}/apikey/${key}/fid/${feedId}/format/csv/delimiter/%2C/compression/gzip/adultcontent/0`;
}

/** Só para logs/erros — nunca inclui a API key. */
export function redactFeedUrl(feedId: string): string {
  return `${BASE}/apikey/{apikey}/fid/${feedId}/format/csv/...`;
}

/**
 * Baixa e descomprime o feed em STREAM, chamando onChunk(text) pra cada
 * pedaço decodificado — nunca acumula o corpo inteiro em memória. onChunk
 * pode ser async (o chamador tipicamente processa+grava em lote antes de
 * pedir o próximo pedaço, aplicando backpressure natural).
 */
export async function downloadFeedStream(feedId: string, onChunk: (text: string) => void | Promise<void>): Promise<FeedDownloadResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(buildFeedUrl(feedId), { signal: controller.signal });
    if (!res.ok) return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    if (!res.body) return { ok: false, status: res.status, error: "resposta sem corpo" };

    // Espia só os PRIMEIROS BYTES pra detectar gzip pelo magic number (1f 8b)
    // — pedimos compression=gzip, mas nunca confia cegamente (checagem
    // defensiva); acumula chunks até ter pelo menos 2 bytes ou o stream acabar.
    const nodeStream = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
    const iterator = nodeStream[Symbol.asyncIterator]();
    const peeked: Buffer[] = [];
    let peekedLen = 0;
    let streamDone = false;
    while (peekedLen < 2 && !streamDone) {
      const { value, done } = await iterator.next();
      if (done) {
        streamDone = true;
        break;
      }
      const chunk = Buffer.from(value as Buffer);
      peeked.push(chunk);
      peekedLen += chunk.length;
    }
    const firstChunk = Buffer.concat(peeked);
    const isGzip = firstChunk.length >= 2 && firstChunk[0] === 0x1f && firstChunk[1] === 0x8b;

    async function* rejoined() {
      yield firstChunk;
      if (streamDone) return;
      while (true) {
        const { value, done } = await iterator.next();
        if (done) return;
        yield value;
      }
    }
    const reconstructed = Readable.from(rejoined());
    const finalStream: NodeJS.ReadableStream = isGzip ? reconstructed.pipe(createGunzip()) : reconstructed;

    // stream:true garante que um caractere UTF-8 multibyte (ex.: 'ç', 'õ')
    // partido bem na fronteira de dois chunks é remontado corretamente.
    const decoder = new TextDecoder("utf-8");
    for await (const chunk of finalStream) {
      const text = decoder.decode(chunk as Buffer, { stream: true });
      if (text.length > 0) await onChunk(text);
    }
    const tail = decoder.decode(); // flush final (bytes pendentes, se houver)
    if (tail.length > 0) await onChunk(tail);

    return { ok: true, status: res.status, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: null, error: message };
  } finally {
    clearTimeout(timer);
  }
}
