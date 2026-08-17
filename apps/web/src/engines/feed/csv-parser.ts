/**
 * Feed Engine · CSV Parser (Missão Omega — AWIN Oficial V1)
 * Parser puro e determinístico do CSV oficial da Awin — confirmado na doc:
 * "UTF-8, aspas duplas usadas quando o campo contém o delimitador ou espaço".
 * Aspas-conscientes: respeita vírgulas e quebras de linha DENTRO de campos
 * entre aspas, e aspas escapadas (""). Zero dependências novas.
 *
 * INCREMENTAL por padrão (CsvRecordParser.push/flush): evidência real de
 * produção — o merchant Adidas BR sozinho estourou ~1.8GB de heap V8 com o
 * parser antigo (string completa + array de todas as linhas de uma vez). A
 * mesma máquina de estados agora processa PEDAÇOS de texto (chunks do
 * download em stream, ver downloader.ts), nunca o documento inteiro — só o
 * registro em andamento fica em memória entre chamadas. `parseCsvRecords`
 * (função sobre string completa) continua existindo como um wrapper fino,
 * usado pelos testes e por feeds pequenos onde não há necessidade real de
 * streaming.
 */
import type { FeedRow } from "./types";

/** Máquina de estados de CSV — aceita pedaços de texto em qualquer tamanho. */
export class CsvRecordParser {
  private field = "";
  private record: string[] = [];
  private inQuotes = false;
  private pendingQuoteAtEnd = false; // último char do chunk anterior era '"' dentro de aspas (pode ser escape "" partido no meio)

  constructor(private readonly delimiter = ",") {}

  /** Processa um pedaço de texto; devolve os registros COMPLETOS encontrados nele. */
  push(text: string): string[][] {
    const records: string[][] = [];
    const len = text.length;

    for (let i = 0; i < len; i++) {
      const c = text[i];

      // PRIMEIRO resolve qualquer aspas pendente do chunk anterior — antes de
      // qualquer outra checagem, senão o ramo `inQuotes` abaixo reprocessa
      // esse `"` como se fosse novo (bug real: aspas escapadas quebradas
      // exatamente na fronteira do chunk saíam corrompidas).
      if (this.pendingQuoteAtEnd) {
        this.pendingQuoteAtEnd = false;
        if (c === '"') {
          this.field += '"';
          continue; // esse '"' já foi consumido como parte do escape
        }
        this.inQuotes = false;
        // cai para o processamento normal de `c` abaixo (já fora de aspas)
      } else if (this.inQuotes) {
        if (c === '"') {
          // Pode ser aspas de fechamento OU início de escape (""). Se for o
          // último char do chunk, não sabemos ainda — sinaliza e resolve no
          // próximo push()/flush().
          if (i + 1 < len) {
            if (text[i + 1] === '"') {
              this.field += '"';
              i++;
            } else {
              this.inQuotes = false;
            }
          } else {
            this.pendingQuoteAtEnd = true;
          }
        } else {
          this.field += c;
        }
        continue;
      }

      if (c === '"') {
        this.inQuotes = true;
        continue;
      }
      if (c === this.delimiter) {
        this.record.push(this.field);
        this.field = "";
        continue;
      }
      if (c === "\r") {
        continue; // normaliza CRLF -> LF, ignora \r isolado
      }
      if (c === "\n") {
        this.record.push(this.field);
        this.field = "";
        if (!(this.record.length === 1 && this.record[0] === "")) records.push(this.record);
        this.record = [];
        continue;
      }
      this.field += c;
    }

    return records;
  }

  /** Finaliza — devolve o último registro pendente (sem newline final), se houver. */
  flush(): string[][] {
    // pendingQuoteAtEnd no fim do arquivo: as aspas eram mesmo de fechamento.
    this.pendingQuoteAtEnd = false;
    if (this.field.length > 0 || this.record.length > 0) {
      this.record.push(this.field);
      this.field = "";
      const finalRecord = this.record;
      this.record = [];
      if (!(finalRecord.length === 1 && finalRecord[0] === "")) return [finalRecord];
    }
    return [];
  }
}

/** Faz o parsing de um CSV completo em registros de linha (array de campos). */
export function parseCsvRecords(text: string, delimiter = ","): string[][] {
  const parser = new CsvRecordParser(delimiter);
  return [...parser.push(text), ...parser.flush()];
}

/**
 * Parser incremental do feed da Awin: recebe pedaços de texto (chunks do
 * download em stream) e devolve objetos FeedRow já mapeados pelo cabeçalho —
 * nunca guarda o CSV inteiro nem a lista inteira de linhas em memória.
 */
export class IncrementalAwinFeedParser {
  private readonly csv: CsvRecordParser;
  private header: string[] | null = null;

  constructor(delimiter = ",") {
    this.csv = new CsvRecordParser(delimiter);
  }

  private toRows(records: string[][]): FeedRow[] {
    const rows: FeedRow[] = [];
    for (const values of records) {
      if (this.header === null) {
        this.header = values.map((h) => h.trim());
        continue;
      }
      if (values.length === 1 && values[0] === "") continue;
      const row: FeedRow = {};
      for (let j = 0; j < this.header.length; j++) row[this.header[j]] = values[j] ?? "";
      rows.push(row);
    }
    return rows;
  }

  push(text: string): FeedRow[] {
    return this.toRows(this.csv.push(text));
  }

  flush(): FeedRow[] {
    return this.toRows(this.csv.flush());
  }
}

/** Converte os registros (com cabeçalho na primeira linha) em objetos tipados — feeds pequenos/testes. */
export function parseAwinCsvFeed(text: string, delimiter = ","): FeedRow[] {
  const parser = new IncrementalAwinFeedParser(delimiter);
  return [...parser.push(text), ...parser.flush()];
}
