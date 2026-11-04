// CSV de «Check your backtest» (paso 51, ADR 0050): la serie de un backtest ajeno, para comprobar si se distingue de la
// suerte. Un solo formato, con cabecera, en dos variantes que se detectan por el nombre de la segunda columna:
//   date,return           rentabilidad del periodo que termina en esa fecha: 0.012 o 1.2%
//   date,value            valor de la cartera al cierre de esa fecha (la rentabilidad sale de dos filas seguidas)
// - Separador «,» con punto decimal, o «;» con coma o punto decimal (lo que exporta una hoja de cálculo en español).
// - Fechas 2024-01-31 o ISO 8601 con hora y zona (2024-01-31T00:00:00Z), estrictamente crecientes.
// - Solo texto: nada del archivo se interpreta como código ni como HTML. Cada error dice la línea y qué hacer, con un
//   código estable (la página lo traduce) y sus datos.
// - Fail closed: lo que no se puede leer con seguridad se rechaza. Una rentabilidad ≤ −100 % es imposible; una de más
//   de ±100 % por periodo sin «%» suele ser un porcentaje escrito sin su signo, y se pide aclararlo.
// Puro y sin E/S: lo usan Node y la página del navegador, que lo recibe empaquetado (src/monitoring/browser-bundle.ts).
import { periodReturns } from './performance.ts';

/** Tamaño máximo del archivo, en caracteres, y de la serie, en filas. */
export const MAX_CSV_CHARS = 2_000_000;
export const MAX_CSV_ROWS = 50_000;
/** Caracteres del archivo que repite un mensaje de error. */
export const MAX_DETAIL = 80;

const DATE_HEADERS = ['date', 'fecha', 'time', 'timestamp', 'datetime', 'day', 'dia', 'día'];
const RETURN_HEADERS = ['return', 'returns', 'ret', 'rentabilidad', 'retorno', 'pnl%', 'rendimiento'];
const VALUE_HEADERS = ['value', 'equity', 'portfolio', 'balance', 'nav', 'valor', 'cartera', 'patrimonio', 'capital'];

export type CsvErrorCode =
  | 'EMPTY' | 'TOO_LARGE' | 'TOO_MANY_ROWS' | 'NO_HEADER' | 'COLUMNS' | 'BAD_DATE' | 'NOT_INCREASING' | 'BAD_NUMBER'
  | 'IMPOSSIBLE_RETURN' | 'PERCENT_WITHOUT_SIGN' | 'NON_POSITIVE_VALUE' | 'TOO_FEW_ROWS';

/** Un error del archivo: código estable, línea (1 = cabecera; null si es del archivo entero) y datos para el mensaje. */
export class BacktestCsvError extends Error {
  override readonly name = 'BacktestCsvError';
  readonly code: CsvErrorCode;
  readonly line: number | null;
  readonly detail: string;

  constructor(code: CsvErrorCode, line: number | null, raw: string) {
    // El detalle repite texto del archivo: se recorta, para que una celda enorme no llene la página (SEC-04).
    const detail = raw.length > MAX_DETAIL ? `${raw.slice(0, MAX_DETAIL)}…` : raw;
    super(`${line === null ? '' : `línea ${String(line)}: `}${code} ${detail}`.trim());
    this.code = code;
    this.line = line;
    this.detail = detail;
  }
}

export type SeriesKind = 'return' | 'value';

export interface BacktestSeries {
  readonly kind: SeriesKind;
  readonly dates: readonly number[]; // instante UTC de cada rentabilidad: el final de su periodo
  readonly returns: readonly number[]; // rentabilidad simple de cada periodo
  readonly rows: number; // filas de datos leídas
}

function normalizeHeader(text: string): string {
  return text.trim().replace(/^﻿/, '').replace(/^"(.*)"$/, '$1').trim().toLowerCase();
}

function unquote(text: string): string {
  return text.trim().replace(/^"(.*)"$/, '$1').trim();
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})$/;

function parseDate(text: string, line: number): number {
  const day = DAY.exec(text);
  if (day !== null) {
    const at = Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
    // Date.UTC acepta 2024-02-31 y lo pasa a marzo: se comprueba que la fecha existe.
    if (new Date(at).toISOString().slice(0, 10) === text) return at;
  } else if (INSTANT.test(text)) {
    const at = Date.parse(text.replace(' ', 'T'));
    if (Number.isFinite(at)) return at;
  }
  throw new BacktestCsvError('BAD_DATE', line, text);
}

const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

/** Un número con punto decimal (o coma, si el separador es «;»), sin separador de miles; `percent` si lleva «%». */
function parseNumber(raw: string, decimalComma: boolean, line: number): { readonly value: number; readonly percent: boolean } {
  let text = raw.replace(/\s/g, '');
  const percent = text.endsWith('%');
  if (percent) text = text.slice(0, -1);
  if (decimalComma) {
    if (text.includes(',') && text.includes('.')) throw new BacktestCsvError('BAD_NUMBER', line, raw);
    text = text.replace(',', '.');
  }
  if (!NUMBER.test(text)) throw new BacktestCsvError('BAD_NUMBER', line, raw);
  const value = Number(text);
  if (!Number.isFinite(value)) throw new BacktestCsvError('BAD_NUMBER', line, raw);
  return { value: percent ? value / 100 : value, percent };
}

/** Lee el CSV; lanza BacktestCsvError con la primera fila que no se puede leer con seguridad. */
export function parseBacktestCsv(text: string): BacktestSeries {
  if (text.length > MAX_CSV_CHARS) throw new BacktestCsvError('TOO_LARGE', null, String(MAX_CSV_CHARS));
  const lines = text.split(/\r\n|\n|\r/);
  const header = lines[0] ?? '';
  if (text.trim() === '') throw new BacktestCsvError('EMPTY', null, '');
  const separator = header.includes(';') ? ';' : ',';
  const names = header.split(separator).map(normalizeHeader);
  if (names.length !== 2) throw new BacktestCsvError('COLUMNS', 1, String(names.length));
  const [first = '', second = ''] = names;
  if (!DATE_HEADERS.includes(first)) throw new BacktestCsvError('NO_HEADER', 1, first);
  const kind: SeriesKind | null = RETURN_HEADERS.includes(second) ? 'return' : VALUE_HEADERS.includes(second) ? 'value' : null;
  if (kind === null) throw new BacktestCsvError('NO_HEADER', 1, second);

  const dates: number[] = [];
  const values: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = lines[i] ?? '';
    if (row.trim() === '') continue;
    const line = i + 1;
    if (dates.length >= MAX_CSV_ROWS) throw new BacktestCsvError('TOO_MANY_ROWS', line, String(MAX_CSV_ROWS));
    const cells = row.split(separator);
    if (cells.length !== 2) throw new BacktestCsvError('COLUMNS', line, String(cells.length));
    const at = parseDate(unquote(cells[0] ?? ''), line);
    const previous = dates.at(-1);
    if (previous !== undefined && at <= previous) throw new BacktestCsvError('NOT_INCREASING', line, unquote(cells[0] ?? ''));
    const raw = unquote(cells[1] ?? '');
    const { value, percent } = parseNumber(raw, separator === ';', line);
    if (kind === 'return') {
      if (value <= -1) throw new BacktestCsvError('IMPOSSIBLE_RETURN', line, raw);
      if (!percent && Math.abs(value) >= 1) throw new BacktestCsvError('PERCENT_WITHOUT_SIGN', line, raw);
    } else if (!(value > 0)) {
      throw new BacktestCsvError('NON_POSITIVE_VALUE', line, raw);
    }
    dates.push(at);
    values.push(value);
  }
  const minimum = kind === 'return' ? 2 : 3;
  if (values.length < minimum) throw new BacktestCsvError('TOO_FEW_ROWS', null, String(minimum));
  if (kind === 'return') return Object.freeze({ kind, dates, returns: values, rows: values.length });
  return Object.freeze({ kind, dates: dates.slice(1), returns: periodReturns(values), rows: values.length });
}
