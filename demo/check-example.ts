// El ejemplo de un clic de «Check your backtest» (paso 51, ADR 0050): un backtest «demasiado bonito» por sobreajuste.
// Un mercado sintético sin tendencia ni memoria (paseo aleatorio, sin ninguna ventaja posible) y 200 variantes de un cruce
// de medias móviles, con comisiones. Se queda la que mejor sale: su curva parece buena solo porque se eligió entre 200.
// La página lo comprueba con N = 200 y explica por qué no se distingue de la suerte. Determinista: semilla fija.
import { seededRng } from '../src/kernel/random.ts';
import { sharpeOf } from '../src/analytics/performance.ts';

// La semilla se eligió buscando, de la 1 en adelante, un mercado en que la mejor variante pareciera muy buena (Sharpe anual
// de 2 y +450 % en dos años): es justo lo que hace el sobreajuste, y el mercado sigue sin ventaja posible.
export const EXAMPLE_SEED = 60;
export const EXAMPLE_DAYS = 730;
export const EXAMPLE_START = Date.UTC(2023, 0, 1);
const DAILY_VOLATILITY = 0.03;
const COST_PER_SIDE = 0.001;
const FAST = [3, 5, 8, 10, 13, 15, 20, 25, 30, 40] as const;
const SLOW = [20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700] as const;

/** Las variantes del ejemplo: 10 medias rápidas × 20 lentas. */
export const EXAMPLE_VARIANTS = FAST.length * SLOW.length;

function prices(seed: number): number[] {
  const rng = seededRng(seed, 'check-example-market');
  const warmup = SLOW.at(-1) ?? 0;
  const path = [100];
  for (let i = 0; i < EXAMPLE_DAYS + warmup; i++) {
    // Box–Muller: una normal estándar con dos uniformes; 1 − u evita log(0).
    const z = Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
    path.push((path.at(-1) ?? 100) * Math.exp(DAILY_VOLATILITY * z - (DAILY_VOLATILITY ** 2) / 2));
  }
  return path;
}

function mean(values: readonly number[], end: number, length: number): number {
  let sum = 0;
  for (let i = end - length + 1; i <= end; i++) sum += values[i] ?? 0;
  return sum / length;
}

/** Rentabilidades diarias de un cruce de medias: dentro si la rápida está sobre la lenta al cierre anterior. */
function crossover(path: readonly number[], fast: number, slow: number): number[] {
  const warmup = path.length - 1 - EXAMPLE_DAYS;
  const returns: number[] = [];
  let inside = false;
  for (let day = 0; day < EXAMPLE_DAYS; day++) {
    const t = warmup + day; // decide con el cierre de t y gana o pierde el movimiento de t a t + 1
    const want = mean(path, t, fast) > mean(path, t, slow);
    let r = want ? (path[t + 1] ?? 0) / (path[t] ?? 1) - 1 : 0;
    if (want !== inside) r -= COST_PER_SIDE;
    inside = want;
    returns.push(r);
  }
  return returns;
}

/** El CSV del ejemplo (date,return) y la variante elegida. */
export function overfitExample(seed = EXAMPLE_SEED): { readonly csv: string; readonly fast: number; readonly slow: number; readonly variants: number } {
  const path = prices(seed);
  let best = { sharpe: Number.NEGATIVE_INFINITY, fast: 0, slow: 0, returns: [] as number[] };
  for (const fast of FAST) {
    for (const slow of SLOW) {
      const returns = crossover(path, fast, slow);
      const sharpe = sharpeOf(returns).sharpe ?? Number.NEGATIVE_INFINITY;
      if (sharpe > best.sharpe) best = { sharpe, fast, slow, returns };
    }
  }
  const rows = best.returns.map((r, day) => `${new Date(EXAMPLE_START + day * 86_400_000).toISOString().slice(0, 10)},${r.toFixed(6)}`);
  return { csv: `date,return\n${rows.join('\n')}\n`, fast: best.fast, slow: best.slow, variants: EXAMPLE_VARIANTS };
}
