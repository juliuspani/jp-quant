// Página «Check your backtest» (paso 51, ADR 0050): quien no programa sube el CSV de su backtest, dice cuántas variantes
// probó y ve tres señales y un veredicto prudente. Todo ocurre en su navegador: sin servidor, sin red y sin analítica.
// - La misma identidad que la demo: su hoja de estilos (más unas reglas propias) y una CSP de la misma forma. Nada se
//   carga de fuera; la hoja y el script van en línea y la CSP los admite por su SHA-256. Sin connect-src, el navegador
//   bloquea las peticiones de subrecursos y de conexión aunque el script las intentara; no frena una navegación (location,
//   window.open) ni WebRTC, así que el script no usa nada de eso y check-html.test.ts lo comprueba (SEC-02).
// - El script es el código estadístico del estudio empaquetado (browser-bundle.ts) más la interfaz (check-script.ts).
// - No hay <form>: los botones no envían nada (form-action 'none'). Las plantillas son enlaces data: que se descargan.
// - El ejemplo sobreajustado va en la página como texto (un <pre> oculto, escapado) y lo lee el script.
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { CHECK_SEED, CONTROL_SIMULATIONS, MAX_VARIANTS, MIN_PERIODS } from '../analytics/backtest-check.ts';
import { browserBundle } from './browser-bundle.ts';
import { CHECK_UI_SCRIPT } from './check-script.ts';
import { DASHBOARD_CSS, shareTags, type ShareMeta } from './dashboard-html.ts';
import { e, head } from './html-kit.ts';
import { lang, t } from './i18n.ts';
import { FIRST_COMMIT, PROJECT_NAME, sealFavicon, sealSvg } from './seal.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');
const ENTRY = resolve(import.meta.dirname, '..', 'analytics', 'backtest-check.ts');

const CHECK_CSS = `
.check{max-width:880px}
.check .card{margin:0 0 1.25rem}
.check .intro{margin:0 0 1.25rem}
.step{display:grid;grid-template-columns:minmax(0,1fr);gap:.5rem;margin:1.5rem 0 0}
.step label,.step .lbl{color:var(--text)}
.help{color:var(--muted);font-size:.86rem;margin:0;max-width:72ch}
.formats{font:12px/1.6 var(--mono);color:var(--muted);background:var(--raised);border:1px solid var(--border);border-radius:6px;padding:.75rem 1rem;margin:.5rem 0 0;overflow-x:auto}
.links{display:flex;flex-wrap:wrap;gap:.5rem 1.25rem;font-size:.86rem}.links a{color:var(--text)}
input[type=file]{color:var(--muted);font:inherit;width:100%;min-width:0}
input[type=file]::file-selector-button{font:500 11px/1 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--text);background:var(--raised);border:1px solid var(--border);border-radius:4px;padding:.6rem .8rem;margin-right:.75rem;cursor:pointer}
input[type=number]{font:400 1rem var(--mono);color:var(--text);background:var(--raised);border:1px solid var(--border);border-radius:4px;padding:.55rem .7rem;width:12rem;max-width:100%}
input:focus-visible,button:focus-visible,a:focus-visible{outline:1px solid var(--text);outline-offset:2px}
.actions{display:flex;flex-wrap:wrap;gap:.75rem;margin:1.75rem 0 0}
.btn{font:500 11px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;border-radius:4px;padding:.8rem 1rem;cursor:pointer;border:1px solid var(--border);background:none;color:var(--muted)}
.btn.primary{background:var(--text);color:var(--bg);border-color:var(--text)}
.btn:disabled{opacity:.6;cursor:progress}
.error{border:1px solid var(--warn);border-radius:6px;padding:.75rem 1rem;margin:1.25rem 0 0;color:var(--text);font-size:.9rem}
.verdict{font-size:clamp(1.5rem,5vw,2.1rem);font-weight:300;letter-spacing:-.015em;margin:.35rem 0 .5rem;outline:none}
.verdict::before{content:"";display:inline-block;width:.45em;height:.45em;border-radius:50%;margin-right:.45em;vertical-align:.12em;background:var(--faint)}
.verdict.ok::before{background:var(--pos)}.verdict.warn::before{background:var(--warn)}.verdict.bad::before{background:var(--neg)}
.signals{list-style:none;margin:1.5rem 0 0;padding:0}
.signals li{border-top:1px solid var(--border);padding:1rem 0}
.signals h3{margin:0 0 .35rem;display:flex;flex-wrap:wrap;gap:.25rem 1rem;align-items:baseline}
.signals .val{font:500 12px/1.5 var(--mono);color:var(--text);margin:0 0 .35rem}
.disclaimer{border-top:1px solid var(--border);margin:1.25rem 0 0;padding:1rem 0 0;color:var(--muted);font-size:.84rem}
.disclaimer strong{color:var(--text);font-weight:500}
.limits{margin:.5rem 0 0;padding-left:1.15rem;color:var(--muted);font-size:.86rem}
.limits li{margin:.3rem 0}
.help.after{margin-top:.75rem}
.check footer a{color:var(--text)}
`;

/** Plantillas descargables: las dos variantes del único formato. */
const TEMPLATE_RETURNS = 'date,return\n2024-01-01,0.012\n2024-01-02,-0.004\n2024-01-03,0\n2024-01-04,1.5%\n';
const TEMPLATE_VALUES = 'date,value\n2024-01-01,10000\n2024-01-02,10120\n2024-01-03,10079.5\n2024-01-04,10079.5\n';

function dataCsv(text: string): string {
  return `data:text/csv;charset=utf-8,${encodeURIComponent(text)}`;
}

let script: string | null = null;

/** El script de la página: el código del estudio empaquetado y la interfaz. Se empaqueta una vez por proceso. */
export function checkScript(): string {
  script ??= `${browserBundle(ENTRY, 'JPQuantCheck', ROOT)}\n${CHECK_UI_SCRIPT}`;
  // Va dentro de <script>: un «</script» o un «<!--» en el código cortaría la página.
  if (/<\/script|<!--/i.test(script)) throw new Error('el script de la página contiene </script o <!--');
  return script;
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('base64');
}

export const CHECK_CSS_FULL = `${DASHBOARD_CSS}${CHECK_CSS}`;

/** La CSP de la página: la misma forma que la de la demo, con el hash de su hoja y de su script. */
export function checkCsp(): string {
  return `default-src 'none'; style-src 'sha256-${sha256(CHECK_CSS_FULL)}'; script-src 'sha256-${sha256(checkScript())}'; img-src data:; base-uri 'none'; form-action 'none'`;
}

export interface CheckPage {
  readonly example: { readonly csv: string; readonly variants: number };
  readonly languages: { readonly es: string; readonly en: string };
  readonly demoLink: string;
  readonly share?: ShareMeta;
}

function languageSwitch(links: CheckPage['languages']): string {
  const link = (code: 'es' | 'en', href: string): string => `<a href="${e(href)}" hreflang="${code}"${lang() === code ? ' aria-current="true"' : ''}>${code.toUpperCase()}</a>`;
  return `<nav class="langs" aria-label="${t('Idioma', 'Language')}">${link('en', links.en)}${link('es', links.es)}</nav>`;
}

function signal(id: string, title: string): string {
  return `<li><h3>${e(title)} <span id="${id}" class="st off"><i class="dot"></i></span></h3><p class="val" id="${id}-valor"></p><p class="help" id="${id}-porque"></p></li>`;
}

function kpi(id: string, label: string): string {
  return `<div class="kpi"><p class="lbl">${e(label)}</p><p class="fig" id="${id}">—</p></div>`;
}

/** La página completa. Pura salvo el empaquetado del script, que lee el código del estudio del disco. */
export function renderCheckPage(page: CheckPage): string {
  const title = t('Comprueba tu backtest', 'Check your backtest');
  return `<!doctype html>
<html lang="${lang()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${checkCsp()}">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="dark">
<title>${e(`${PROJECT_NAME} · ${title}`)}</title>
${shareTags(page.share)}
<link rel="icon" type="image/svg+xml" href="${sealFavicon()}">
<style>${CHECK_CSS_FULL}</style>
</head>
<body class="mode-REPLAY">
<header class="topbar">
<div class="bar">
<div class="brand">${sealSvg({ className: 'seal-top' })}<span>${e(PROJECT_NAME)}</span></div>
<strong class="modetag">${e(t('COMPROBAR', 'CHECK'))}</strong>
<div class="stats"><span>${t('Sin servidor · sin red', 'No server · no network')}</span></div>${languageSwitch(page.languages)}
</div>
</header>
<main class="check">
<header class="viewhead"><p class="lbl">${e(title)}</p><h1>${e(t('¿Tu backtest se distingue de la suerte?', 'Is your backtest distinguishable from luck?'))}</h1></header>
<section class="intro"><p>${t(
    `Sube los resultados de un backtest y di cuántas variantes probaste antes de quedarte con esta. La página aplica tres comprobaciones del <a href="${e(page.demoLink)}">estudio de JP Quant</a>, con su mismo código, y da un veredicto prudente. <strong>Todo ocurre en tu navegador:</strong> el archivo no sale de tu ordenador, no hay servidor ni analítica, y la página no hace ninguna petición a la red.`,
    `Upload the results of a backtest and say how many variants you tried before keeping this one. The page runs three checks from the <a href="${e(page.demoLink)}">JP Quant study</a>, with the same code, and gives a cautious verdict. <strong>Everything happens in your browser:</strong> the file never leaves your computer, there is no server and no analytics, and the page makes no network requests.`,
  )}</p></section>
<p id="sin-js" class="error">${t('Esta página necesita JavaScript para hacer los cálculos en tu navegador.', 'This page needs JavaScript to run the calculations in your browser.')}</p>
<section class="card" id="app" hidden>
${head(t('Tus datos', 'Your data'), t('Un CSV con cabecera y dos columnas. La página detecta cuál de los dos es por la cabecera.', 'A CSV with a header and two columns. The page detects which of the two it is from the header.'))}
<pre class="formats">date,return      ${e(t('rentabilidad de cada periodo: 0.012 o 1.2%', 'return of each period: 0.012 or 1.2%'))}
date,value       ${e(t('valor de la cartera al cierre de cada periodo', 'portfolio value at the close of each period'))}</pre>
<p class="help">${t(
    `Fechas como 2024-01-31, de la más antigua a la más reciente. Rentabilidades netas de costes. Hasta 2 MB y 50.000 filas; con menos de ${String(MIN_PERIODS)} periodos el veredicto será «datos insuficientes». El archivo solo se lee como texto: nada de él se ejecuta.`,
    `Dates like 2024-01-31, from oldest to newest. Returns net of costs. Up to 2 MB and 50,000 rows; with fewer than ${String(MIN_PERIODS)} periods the verdict will be "insufficient data". The file is only read as text: nothing in it is executed.`,
  )}</p>
<p class="links"><a href="${dataCsv(TEMPLATE_RETURNS)}" download="template-returns.csv">${t('Plantilla con rentabilidades', 'Template with returns')}</a><a href="${dataCsv(TEMPLATE_VALUES)}" download="template-values.csv">${t('Plantilla con valor de la cartera', 'Template with portfolio value')}</a></p>
<div class="step"><label class="lbl" for="csv">${t('1 · Archivo CSV', '1 · CSV file')}</label><input type="file" id="csv" accept=".csv,text/csv,text/plain"><p class="help" id="archivo" aria-live="polite"></p></div>
<div class="step"><label class="lbl" for="variantes">${t('2 · ¿Cuántas variantes probaste antes de quedarte con esta? (obligatorio)', '2 · How many variants did you try before keeping this one? (required)')}</label>
<input type="number" id="variantes" min="1" max="${String(MAX_VARIANTS)}" step="1" inputmode="numeric" required aria-describedby="variantes-ayuda">
<p class="help" id="variantes-ayuda">${t(
    'Cuenta cada versión que probaste: cada valor de un parámetro, indicador, temporalidad, activo o cambio de regla. Si probaste 10 longitudes de media móvil en 3 monedas, son 30. Importa porque, si pruebas muchas y te quedas con la mejor, alguna saldrá bien por pura suerte, y la primera señal sube el listón con ese número. Si no lo sabes seguro, pon una estimación alta: un número honesto importa más que un resultado bonito.',
    'Count every version you tested: each parameter value, indicator, timeframe, asset or rule change. If you tried 10 moving-average lengths on 3 coins, that is 30. It matters because if you try many and keep the best, one will look good by pure luck, and the first signal raises the bar with that number. If you are not sure, estimate high: an honest number matters more than a pretty result.',
  )}</p></div>
<div class="actions"><button type="button" class="btn primary" id="comprobar">${t('Comprobar', 'Check')}</button><button type="button" class="btn" id="ejemplo" data-variants="${String(page.example.variants)}">${t(`Probar un ejemplo sobreajustado (${String(page.example.variants)} variantes)`, `Try an overfitted example (${String(page.example.variants)} variants)`)}</button></div>
<p class="help after">${t(
    `El ejemplo es sintético: un mercado sin ninguna ventaja posible y ${String(page.example.variants)} variantes de un cruce de medias, con comisiones. Se quedó la mejor, que parece muy buena solo porque se eligió entre ${String(page.example.variants)}.`,
    `The example is synthetic: a market with no possible edge and ${String(page.example.variants)} variants of a moving-average crossover, with fees. The best one was kept, and it looks great only because it was picked out of ${String(page.example.variants)}.`,
  )}</p>
<p class="error" id="error" role="alert" hidden></p>
</section>
<section class="card" id="resultado" hidden aria-live="polite">
<p class="lbl">${t('Veredicto', 'Verdict')}</p>
<h2 class="verdict" id="veredicto" tabindex="-1"></h2>
<p class="lede" id="veredicto-porque"></p>
<div class="kpis">${kpi('k-periodos', t('Periodos', 'Periods'))}${kpi('k-sharpe', t('Sharpe anual', 'Annual Sharpe'))}${kpi('k-total', t('Rentabilidad total', 'Total return'))}${kpi('k-exposicion', t('En el mercado', 'In the market'))}</div>
<p class="note" id="k-rango"></p>
<ul class="signals">
${signal('s-dsr', t('1 · Suerte por probar muchas variantes (Deflated Sharpe)', '1 · Luck from trying many variants (Deflated Sharpe)'))}
${signal('s-control', t('2 · Frente a estrategias al azar con la misma exposición', '2 · Against random strategies with the same exposure'))}
${signal('s-muestra', t('3 · Datos suficientes', '3 · Enough data'))}
</ul>
<p class="disclaimer"><strong>${t('No es asesoramiento financiero.', 'This is not financial advice.')}</strong> ${t(
    'La comprobación solo mira los números que subes: no puede ver si tu backtest usó datos del futuro, si dejó fuera activos que desaparecieron o si le faltan costes. Pasar no es una recomendación para operar.',
    'The check only looks at the numbers you upload: it cannot see whether your backtest used future data, left out assets that disappeared or is missing costs. A pass is not a recommendation to trade.',
  )}</p>
</section>
<section class="card">
${head(t('Qué mira y qué no', 'What it checks and what it does not'), t(`Las tres señales son las del estudio, con el mismo código: el Deflated Sharpe con tus variantes, ${String(CONTROL_SIMULATIONS)} estrategias al azar (semilla ${String(CHECK_SEED)}, así que el mismo archivo da siempre el mismo informe) y la longitud mínima de historia.`, `The three signals come from the study, with the same code: the Deflated Sharpe with your variants, ${String(CONTROL_SIMULATIONS)} random strategies (seed ${String(CHECK_SEED)}, so the same file always gives the same report) and the minimum track record length.`))}
<ul class="limits">
<li>${t('Los veredictos posibles son tres: «no se distingue de la suerte», «merece más estudio» y «datos insuficientes». Ninguno dice que una estrategia tenga ventaja.', 'There are three possible verdicts: "not distinguishable from luck", "worth further study" and "insufficient data". None of them says a strategy has an edge.')}</li>
<li>${t('No mira subperiodos, sensibilidad a costes ni sobreajuste entre configuraciones (PBO): para eso hacen falta más datos que una sola serie.', 'It does not look at subperiods, cost sensitivity or overfitting across configurations (PBO): those need more than a single series.')}</li>
<li>${t('No compara con mantener el activo (buy-and-hold): para eso hacen falta los precios del mercado.', 'It does not compare with holding the asset (buy-and-hold): that needs the market prices.')}</li>
</ul>
</section>
<pre id="ejemplo-csv" hidden>${e(page.example.csv)}</pre>
<footer>
${sealSvg({ className: 'seal-foot' })}
<p class="seal-line">${e(`${PROJECT_NAME} · ${t('sello generado del primer commit', 'seal generated from the first commit')} ${FIRST_COMMIT.slice(0, 7)}`)}</p>
<p>${t('Sin servidor, sin red y sin analítica: la página y sus cálculos están enteros en este archivo. No es asesoramiento financiero.', 'No server, no network and no analytics: the page and its calculations are entirely in this file. Not financial advice.')} <a href="${e(page.demoLink)}">${t('Volver a la demo', 'Back to the demo')}</a></p>
</footer>
</main>
<script>${checkScript()}</script>
</body>
</html>
`;
}
