// «Check your backtest» (paso 51, ADR 0050): tres señales sobre la serie de un backtest ajeno y un veredicto prudente.
// Usa el mismo código estadístico que el estudio de jp-quant, no una copia:
// 1. Deflated Sharpe con las N variantes que la persona dice haber probado: deflatedSharpeOf de report.ts, con la
//    varianza a largo plazo del Sharpe y los retardos del bootstrap (ADR 0038 y 0039). Pasa con DSR ≥ 0,95 (A.3.2).
// 2. Control aleatorio: 1000 estrategias sin ventaja con la misma exposición (los mismos periodos dentro y fuera del
//    mercado) y el mismo riesgo (sus rentabilidades dentro del mercado, sin la media, remuestreadas por bloques con el
//    bootstrap estacionario). Pasa si el Sharpe supera su percentil 95 (como A.3.12). Sin los precios del mercado no
//    puede colocar operaciones al azar como A.3.12: no descuenta la tendencia del mercado, y la página lo dice.
// 3. Muestra suficiente: al menos MIN_PERIODS periodos y el MinTRL al 95 % frente a Sharpe 0.
// Veredicto: «datos insuficientes» si la muestra no llega o no hay Sharpe; «merece más estudio» si pasan las tres; si
// no, «no se distingue de la suerte». Nunca dice que haya ventaja: pasar solo quita una razón para descartarlo.
// Puro: la semilla es fija, así que la misma serie da siempre el mismo informe, en Node y en el navegador.
import { seededRng, type Rng } from '../kernel/random.ts';
import { AnalyticsError, sharpeOf } from './performance.ts';
import { percentileOf, summarizeControl } from './random-control.ts';
import { deflatedSharpeOf } from './report.ts';
import { meanBlockLength, moments, stationaryBootstrapIndices } from './statistics.ts';
import { MAX_CSV_CHARS, parseBacktestCsv, type BacktestSeries } from './backtest-csv.ts';

/** Tamaño máximo del archivo, para que la página lo compruebe antes de leerlo. */
export const MAX_FILE_CHARS = MAX_CSV_CHARS;

/** Umbrales: los de los criterios congelados del estudio donde existen (A.3.2 y A.3.12); el de la muestra, del ADR 0050. */
export const DSR_THRESHOLD = 0.95;
export const CONTROL_PERCENTILE = 0.95;
export const CONTROL_SIMULATIONS = 1000;
export const MIN_PERIODS = 100;
export const MAX_VARIANTS = 1_000_000;
export const CHECK_SEED = 51;

const YEAR_MS = 365 * 86_400_000;

export type Verdict = 'NOT_DISTINGUISHABLE' | 'WORTH_STUDY' | 'INSUFFICIENT_DATA';
export type SignalState = 'pass' | 'fail' | 'na';

export interface DeflatedSignal {
  readonly state: SignalState;
  readonly dsr: number | null;
  readonly sr0: number | null; // Sharpe por periodo que daría la mejor de N variantes sin ventaja
  readonly lag: number;
}

export interface ControlSignal {
  readonly state: SignalState;
  readonly percentile: number | null; // fracción de las simulaciones con un Sharpe menor
  readonly p95: number | null; // Sharpe por periodo
  readonly median: number | null;
  readonly simulations: number;
  readonly meanBlock: number | null;
}

export interface SampleSignal {
  readonly state: SignalState;
  readonly periods: number;
  readonly minimum: number;
  readonly minTrackRecord: number | null; // MinTRL al 95 %, en periodos; null con Sharpe ≤ 0
}

export interface BacktestCheck {
  readonly verdict: Verdict;
  readonly variants: number;
  readonly periods: number; // T
  readonly from: number; // fin del primer periodo
  readonly to: number; // fin del último
  readonly periodsPerYear: number | null; // de las fechas: (T − 1) / años; null si no hay tiempo entre ellas
  readonly sharpe: number | null; // por periodo
  readonly sharpeAnnualized: number | null;
  readonly totalReturn: number;
  readonly exposure: number; // fracción de periodos con rentabilidad distinta de 0
  readonly deflated: DeflatedSignal;
  readonly control: ControlSignal;
  readonly sample: SampleSignal;
}

function checkVariants(variants: number): number {
  if (!Number.isSafeInteger(variants) || variants < 1 || variants > MAX_VARIANTS) {
    throw new AnalyticsError(`variantes probadas fuera de 1…${String(MAX_VARIANTS)}: ${String(variants)}`);
  }
  return variants;
}

/**
 * El generador de estrategias sin ventaja con la exposición y el riesgo de la serie: cada una está en el mercado en los
 * mismos periodos y, en ellos, gana o pierde las rentabilidades de la serie sin su media, remuestreadas por bloques.
 * null con menos de dos periodos dentro del mercado.
 */
export function noEdgeGenerator(returns: readonly number[], rng: Rng): { readonly next: () => number[]; readonly meanBlock: number } | null {
  const inside = returns.flatMap((r, i) => (r === 0 ? [] : [i]));
  if (inside.length < 2) return null;
  const moves = inside.map((i) => returns[i] ?? 0);
  const { mean } = moments(moves);
  const centred = moves.map((r) => r - mean);
  const meanBlock = meanBlockLength(inside.length, null);
  return {
    meanBlock,
    next: () => {
      const indices = stationaryBootstrapIndices(inside.length, meanBlock, rng);
      const series = new Array<number>(returns.length).fill(0);
      for (const [k, at] of inside.entries()) series[at] = centred[indices[k] ?? 0] ?? 0;
      return series;
    },
  };
}

/** Los Sharpe por periodo de `simulations` estrategias sin ventaja (null sin variación), con la semilla dada. */
export function noEdgeSharpes(returns: readonly number[], simulations: number, seed: number): { readonly sharpes: (number | null)[]; readonly meanBlock: number } | null {
  const generator = noEdgeGenerator(returns, seededRng(seed, 'check-control'));
  if (generator === null) return null;
  const sharpes = Array.from({ length: simulations }, () => sharpeOf(generator.next()).sharpe);
  return { sharpes, meanBlock: generator.meanBlock };
}

/** Las tres señales y el veredicto de una serie con `variants` variantes probadas. */
export function checkBacktest(series: BacktestSeries, variants: number): BacktestCheck {
  checkVariants(variants);
  const returns = series.returns;
  const periods = returns.length;
  const from = series.dates[0] ?? 0;
  const to = series.dates.at(-1) ?? from;
  const periodsPerYear = to > from && periods > 1 ? (periods - 1) / ((to - from) / YEAR_MS) : null;
  const { sharpe } = sharpeOf(returns);
  const totalReturn = returns.reduce((value, r) => value * (1 + r), 1) - 1;
  const exposure = returns.filter((r) => r !== 0).length / periods;

  const lag = meanBlockLength(periods, null);
  const { report } = sharpe === null ? { report: null } : deflatedSharpeOf(returns, variants, lag);
  const deflated: DeflatedSignal = report === null
    ? { state: 'na', dsr: null, sr0: null, lag }
    : { state: report.dsr >= DSR_THRESHOLD ? 'pass' : 'fail', dsr: report.dsr, sr0: report.sr0, lag };

  const noEdge = sharpe === null ? null : noEdgeSharpes(returns, CONTROL_SIMULATIONS, CHECK_SEED);
  const summary = noEdge === null || noEdge.sharpes.every((s) => s === null) ? null : summarizeControl(noEdge.sharpes);
  const control: ControlSignal = summary === null || sharpe === null
    ? { state: 'na', percentile: null, p95: null, median: null, simulations: CONTROL_SIMULATIONS, meanBlock: noEdge?.meanBlock ?? null }
    : {
      state: sharpe > summary.p95 ? 'pass' : 'fail',
      percentile: percentileOf(summary.sharpes, sharpe),
      p95: summary.p95,
      median: summary.median,
      simulations: summary.simulations,
      meanBlock: noEdge?.meanBlock ?? null,
    };

  const minTrackRecord = report?.minTrackRecord ?? null;
  const enough = periods >= MIN_PERIODS && sharpe !== null && (sharpe <= 0 || (minTrackRecord !== null && periods >= minTrackRecord));
  const sample: SampleSignal = {
    state: sharpe === null ? 'na' : periods >= MIN_PERIODS && minTrackRecord !== null && periods >= minTrackRecord ? 'pass' : 'fail',
    periods,
    minimum: MIN_PERIODS,
    minTrackRecord,
  };

  // Con Sharpe ≤ 0 ninguna longitud lo separa de cero: no faltan datos, no se distingue de la suerte.
  const verdict: Verdict = !enough || deflated.state === 'na' || control.state === 'na'
    ? 'INSUFFICIENT_DATA'
    : deflated.state === 'pass' && control.state === 'pass' && sample.state === 'pass' ? 'WORTH_STUDY' : 'NOT_DISTINGUISHABLE';

  return Object.freeze({
    verdict,
    variants,
    periods,
    from,
    to,
    periodsPerYear,
    sharpe,
    sharpeAnnualized: sharpe === null || periodsPerYear === null ? null : sharpe * Math.sqrt(periodsPerYear),
    totalReturn,
    exposure,
    deflated: Object.freeze(deflated),
    control: Object.freeze(control),
    sample: Object.freeze(sample),
  });
}

/** Lee el CSV y lo comprueba: lo que usa la página. Lanza BacktestCsvError si el archivo no se puede leer con seguridad. */
export function checkBacktestCsv(text: string, variants: number): BacktestCheck {
  checkVariants(variants);
  return checkBacktest(parseBacktestCsv(text), variants);
}
