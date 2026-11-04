// CSV de «Check your backtest» (paso 51, ADR 0050): las dos variantes del formato, detectadas por la cabecera, y un error
// claro, con su código y su línea, para cada cosa que no se puede leer con seguridad.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BacktestCsvError, MAX_CSV_CHARS, MAX_CSV_ROWS, MAX_DETAIL, parseBacktestCsv, type CsvErrorCode } from '../../../src/analytics/backtest-csv.ts';

const day = (text: string): number => Date.parse(`${text}T00:00:00Z`);

function fails(text: string, code: CsvErrorCode, line: number | null, detail?: string): void {
  assert.throws(() => parseBacktestCsv(text), (error: unknown) => {
    assert.ok(error instanceof BacktestCsvError, String(error));
    assert.equal(error.code, code);
    assert.equal(error.line, line);
    if (detail !== undefined) assert.equal(error.detail, detail);
    return true;
  });
}

test('date,return: rentabilidades como fracción o con %, y la fecha es el final de cada periodo', () => {
  const s = parseBacktestCsv('date,return\n2024-01-01,0.012\n2024-01-02,-0.5%\n2024-01-03,0\n');
  assert.equal(s.kind, 'return');
  assert.deepEqual(s.returns, [0.012, -0.005, 0]);
  assert.deepEqual(s.dates, [day('2024-01-01'), day('2024-01-02'), day('2024-01-03')]);
  assert.equal(s.rows, 3);
});

test('date,value: la rentabilidad sale de dos filas seguidas y la serie empieza en la segunda', () => {
  const s = parseBacktestCsv('Date,Equity\n2024-01-01,100\n2024-01-02,110\n2024-01-03,99\n');
  assert.equal(s.kind, 'value');
  assert.equal(s.returns.length, 2);
  assert.ok(Math.abs((s.returns[0] ?? 0) - 0.1) < 1e-15);
  assert.ok(Math.abs((s.returns[1] ?? 0) + 0.1) < 1e-15);
  assert.deepEqual(s.dates, [day('2024-01-02'), day('2024-01-03')]);
});

test('lo que exporta una hoja de cálculo: BOM, comillas, CRLF, cabeceras en español y «;» con coma decimal', () => {
  const s = parseBacktestCsv('﻿"fecha";"rentabilidad"\r\n2024-01-01;0,5\r\n"2024-01-02";-1,25%\r\n\r\n');
  assert.deepEqual(s.returns, [0.5, -0.0125]);
  const v = parseBacktestCsv('fecha;valor\n2024-01-01T00:00:00Z;1000,5\n2024-01-01T12:00:00+00:00;1001\n2024-01-02 00:00Z;1002\n');
  assert.equal(v.kind, 'value');
  assert.equal(v.returns.length, 2);
});

test('cabecera y columnas: se rechaza lo que no dice qué es cada columna', () => {
  fails('', 'EMPTY', null);
  fails('  \n', 'EMPTY', null);
  fails('date,price\n2024-01-01,1\n', 'NO_HEADER', 1, 'price');
  fails('when,return\n2024-01-01,1\n', 'NO_HEADER', 1, 'when');
  fails('2024-01-01,0.01\n2024-01-02,0.02\n', 'NO_HEADER', 1);
  fails('date,return,extra\n', 'COLUMNS', 1, '3');
  fails('date,return\n2024-01-01,0.01,5\n', 'COLUMNS', 2, '3');
});

test('fechas: válidas, en UTC y estrictamente crecientes', () => {
  fails('date,return\n31/01/2024,0.01\n', 'BAD_DATE', 2, '31/01/2024');
  fails('date,return\n2024-02-31,0.01\n', 'BAD_DATE', 2, '2024-02-31');
  fails('date,return\n2024-01-01T10:00:00,0.01\n', 'BAD_DATE', 2);
  fails('date,return\n2024-01-02,0.01\n2024-01-01,0.01\n', 'NOT_INCREASING', 3, '2024-01-01');
  fails('date,return\n2024-01-01,0.01\n2024-01-01,0.01\n', 'NOT_INCREASING', 3);
});

test('números: sin separador de miles, sin texto y sin porcentajes ambiguos', () => {
  fails('date,return\n2024-01-01,abc\n2024-01-02,0\n', 'BAD_NUMBER', 2, 'abc');
  fails('date,value\n2024-01-01,"1,000"\n2024-01-02,1\n2024-01-03,1\n', 'COLUMNS', 2);
  fails('fecha;valor\n2024-01-01;1.000,5\n', 'BAD_NUMBER', 2, '1.000,5');
  fails('date,return\n2024-01-01,Infinity\n2024-01-02,0\n', 'BAD_NUMBER', 2);
  fails('date,return\n2024-01-01,0x10\n2024-01-02,0\n', 'BAD_NUMBER', 2);
  fails('date,return\n2024-01-01,-1\n2024-01-02,0\n', 'IMPOSSIBLE_RETURN', 2, '-1');
  fails('date,return\n2024-01-01,-100%\n2024-01-02,0\n', 'IMPOSSIBLE_RETURN', 2);
  fails('date,return\n2024-01-01,1.5\n2024-01-02,0\n', 'PERCENT_WITHOUT_SIGN', 2, '1.5');
  assert.deepEqual(parseBacktestCsv('date,return\n2024-01-01,150%\n2024-01-02,0\n').returns, [1.5, 0], 'con % sí vale');
  fails('date,value\n2024-01-01,100\n2024-01-02,0\n2024-01-03,1\n', 'NON_POSITIVE_VALUE', 3, '0');
});

test('tamaño: muy pocas filas, demasiadas o un archivo demasiado grande', () => {
  fails('date,return\n2024-01-01,0.01\n', 'TOO_FEW_ROWS', null, '2');
  fails('date,value\n2024-01-01,1\n2024-01-02,2\n', 'TOO_FEW_ROWS', null, '3');
  fails(`date,return\n${'x'.repeat(MAX_CSV_CHARS)}`, 'TOO_LARGE', null);
  const start = Date.UTC(2000, 0, 1);
  const rows = Array.from({ length: MAX_CSV_ROWS + 1 }, (_, i) => `${new Date(start + i * 3_600_000).toISOString()},0`);
  fails(`date,return\n${rows.join('\n')}`, 'TOO_MANY_ROWS', MAX_CSV_ROWS + 2);
});

test('el detalle de un error repite como mucho 80 caracteres del archivo (SEC-04)', () => {
  const cell = '9'.repeat(10_000);
  fails(`date,return\n2024-01-01,${cell}x\n`, 'BAD_NUMBER', 2, `${'9'.repeat(MAX_DETAIL)}…`);
  fails(`date,${'y'.repeat(5000)}\n`, 'NO_HEADER', 1, `${'y'.repeat(MAX_DETAIL)}…`);
});

test('el contenido del archivo es solo texto: lo raro sale como dato del error, nunca se interpreta', () => {
  const payload = '<img src=x onerror=alert(1)>';
  fails(`date,return\n${payload},0.01\n`, 'BAD_DATE', 2, payload);
  fails(`date,return\n2024-01-01,=HYPERLINK("x")\n`, 'BAD_NUMBER', 2);
});
