// «Check your backtest» (paso 51, ADR 0050): las tres señales usan el código del estudio (el DSR es exactamente el de
// report.ts), el control aleatorio conserva la exposición, y los veredictos son prudentes: el ejemplo sobreajustado no se
// distingue de la suerte con sus 200 variantes, una serie corta da «datos insuficientes» y nada dice que haya ventaja.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkBacktest, checkBacktestCsv, CHECK_SEED, CONTROL_SIMULATIONS, MAX_VARIANTS, MIN_PERIODS, noEdgeGenerator, noEdgeSharpes,
} from '../../../src/analytics/backtest-check.ts';
import { BacktestCsvError, parseBacktestCsv, type BacktestSeries } from '../../../src/analytics/backtest-csv.ts';
import { AnalyticsError } from '../../../src/analytics/performance.ts';
import { deflatedSharpeOf } from '../../../src/analytics/report.ts';
import { meanBlockLength } from '../../../src/analytics/statistics.ts';
import { seededRng } from '../../../src/kernel/random.ts';
import { EXAMPLE_VARIANTS, overfitExample } from '../../../demo/check-example.ts';

const DAY = 86_400_000;

/** Una serie diaria de `n` rentabilidades normales con media `mean` y desviación `vol`; `outside` de cada 3 a 0. */
function series(n: number, mean: number, vol: number, seed: number, outside = false): BacktestSeries {
  const rng = seededRng(seed, 'serie');
  const returns = Array.from({ length: n }, (_, i) => {
    if (outside && i % 3 === 0) return 0;
    const z = Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
    return mean + vol * z;
  });
  return { kind: 'return', dates: returns.map((_, i) => Date.UTC(2020, 0, 1) + i * DAY), returns, rows: n };
}

test('el Deflated Sharpe es el de report.ts, con los retardos del bootstrap y las N variantes', () => {
  const s = series(500, 0.002, 0.02, 1);
  for (const n of [1, 7, 200]) {
    const check = checkBacktest(s, n);
    const lag = meanBlockLength(s.returns.length, null);
    const { report } = deflatedSharpeOf(s.returns, n, lag);
    assert.equal(check.deflated.dsr, report?.dsr);
    assert.equal(check.deflated.sr0, report?.sr0);
    assert.equal(check.deflated.lag, lag);
    assert.equal(check.sample.minTrackRecord, report?.minTrackRecord);
  }
  assert.ok((checkBacktest(s, 1).deflated.dsr ?? 1) > (checkBacktest(s, 200).deflated.dsr ?? 0), 'más variantes, listón más alto');
});

test('el ejemplo sobreajustado: parece muy bueno, pero con sus 200 variantes no se distingue de la suerte', () => {
  const example = overfitExample();
  assert.equal(example.variants, EXAMPLE_VARIANTS);
  assert.equal(EXAMPLE_VARIANTS, 200);
  const check = checkBacktestCsv(example.csv, example.variants);
  assert.ok((check.sharpeAnnualized ?? 0) > 1.5, 'demasiado bonito');
  assert.ok(check.totalReturn > 2);
  assert.equal(check.deflated.state, 'fail', 'el DSR lo descarta por las 200 variantes');
  assert.equal(check.control.state, 'pass', 'el control aleatorio no sabe de variantes: por eso hace falta el DSR');
  assert.equal(check.sample.state, 'pass');
  assert.equal(check.verdict, 'NOT_DISTINGUISHABLE');
  // La misma serie como si fuera la única prueba pasaría: lo que cambia el veredicto es contar las variantes.
  assert.equal(checkBacktestCsv(example.csv, 1).verdict, 'WORTH_STUDY');
});

test('veredictos: sin ventaja no se distingue; con mucha ventaja y una prueba, merece más estudio; corta, insuficiente', () => {
  assert.equal(checkBacktest(series(1000, 0, 0.02, 2), 1).verdict, 'NOT_DISTINGUISHABLE');
  assert.equal(checkBacktest(series(1000, -0.001, 0.02, 3), 1).verdict, 'NOT_DISTINGUISHABLE', 'Sharpe negativo');
  const strong = checkBacktest(series(1000, 0.004, 0.02, 4), 1);
  assert.equal(strong.verdict, 'WORTH_STUDY');
  assert.deepEqual([strong.deflated.state, strong.control.state, strong.sample.state], ['pass', 'pass', 'pass']);
  const short = checkBacktest(series(MIN_PERIODS - 1, 0.01, 0.02, 5), 1);
  assert.equal(short.verdict, 'INSUFFICIENT_DATA', `menos de ${String(MIN_PERIODS)} periodos`);
  // Sharpe positivo y modesto con poca historia: el MinTRL no llega, faltan datos.
  const modest = checkBacktest(series(150, 0.0005, 0.02, 6), 1);
  assert.equal(modest.sample.state, 'fail');
  assert.ok((modest.sample.minTrackRecord ?? 0) > 150);
  assert.equal(modest.verdict, 'INSUFFICIENT_DATA');
});

test('sin variación no hay Sharpe: ninguna señal se calcula y faltan datos', () => {
  const flat: BacktestSeries = { kind: 'return', dates: Array.from({ length: 200 }, (_, i) => i * DAY), returns: new Array<number>(200).fill(0), rows: 200 };
  const check = checkBacktest(flat, 1);
  assert.equal(check.verdict, 'INSUFFICIENT_DATA');
  assert.deepEqual([check.deflated.state, check.control.state, check.sample.state], ['na', 'na', 'na']);
  assert.equal(check.exposure, 0);
});

test('control aleatorio: misma exposición (los periodos fuera siguen fuera), sin ventaja y con la semilla fija', () => {
  const s = series(600, 0.003, 0.02, 7, true);
  const { sharpes, meanBlock } = noEdgeSharpes(s.returns, 200, CHECK_SEED) ?? { sharpes: [], meanBlock: 0 };
  assert.equal(sharpes.length, 200);
  assert.equal(meanBlock, meanBlockLength(400, null), 'bloques sobre los periodos dentro del mercado');
  const values = sharpes.filter((x): x is number => x !== null);
  const average = values.reduce((a, b) => a + b, 0) / values.length;
  assert.ok(Math.abs(average) < 0.02, `sin ventaja: media de los Sharpe ${String(average)}`);
  const check = checkBacktest(s, 1);
  assert.ok(Math.abs(check.exposure - 400 / 600) < 1e-12);
  assert.equal(check.control.simulations, CONTROL_SIMULATIONS);
  assert.deepEqual(checkBacktest(s, 1), check, 'determinista');
  assert.equal(noEdgeSharpes([0, 0, 0.01], 10, CHECK_SEED), null, 'con menos de dos periodos dentro no hay control');
});

test('cada estrategia sin ventaja está en el mercado en los mismos periodos, con las rentabilidades sin su media', () => {
  const returns = [0, 0.01, 0, 0.03, -0.01, 0];
  const generator = noEdgeGenerator(returns, seededRng(CHECK_SEED, 'prueba'));
  assert.ok(generator !== null);
  const centred = [0.01 - 0.01, 0.03 - 0.01, -0.01 - 0.01];
  for (let k = 0; k < 50; k++) {
    const s: number[] = generator.next();
    assert.equal(s.length, returns.length);
    for (const i of [0, 2, 5]) assert.equal(s[i], 0, 'fuera del mercado, igual que la serie');
    for (const i of [1, 3, 4]) assert.ok(centred.some((c) => Math.abs(c - (s[i] ?? Number.NaN)) < 1e-15), 'dentro, una rentabilidad sin la media');
  }
});

test('las variantes son obligatorias: un entero de 1 a 1.000.000', () => {
  const s = series(200, 0.001, 0.02, 8);
  for (const bad of [0, -1, 1.5, Number.NaN, MAX_VARIANTS + 1]) assert.throws(() => checkBacktest(s, bad), AnalyticsError);
  assert.throws(() => checkBacktestCsv('date,return\n2024-01-01,0.01\n2024-01-02,0.02\n', 0), AnalyticsError, 'antes de leer el archivo');
  assert.throws(() => checkBacktestCsv('nada', 1), BacktestCsvError);
  assert.equal(checkBacktest(s, MAX_VARIANTS).variants, MAX_VARIANTS);
});

test('anualiza con las fechas: (T − 1) por año entre la primera y la última', () => {
  const s = parseBacktestCsv(`date,return\n${Array.from({ length: 53 }, (_, i) => `${new Date(Date.UTC(2023, 0, 1) + i * 7 * DAY).toISOString().slice(0, 10)},${(i % 2 === 0 ? 0.01 : -0.004).toString()}`).join('\n')}\n`);
  const check = checkBacktest(s, 1);
  assert.ok(Math.abs((check.periodsPerYear ?? 0) - 52 / (364 / 365)) < 1e-9, 'semanal');
  assert.ok(Math.abs((check.sharpeAnnualized ?? 0) - (check.sharpe ?? 0) * Math.sqrt(check.periodsPerYear ?? 0)) < 1e-12);
});
