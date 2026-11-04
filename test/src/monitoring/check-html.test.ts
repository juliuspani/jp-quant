// Página «Check your backtest» (paso 51, ADR 0050), sin navegador: la CSP tiene la forma de la de la demo y admite solo su
// hoja y su script por hash; nada se carga de fuera; el script no tiene con qué hablar con la red ni guardar nada; los
// textos nunca dicen que haya ventaja ni recomiendan; y el ejemplo va escapado. La prueba en un navegador real, con la red
// vigilada, está en test/demo/check-page.test.ts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { checkPage } from '../../../demo/demo.ts';
import { CHECK_CSS_FULL, checkCsp, checkScript } from '../../../src/monitoring/check-html.ts';
import { CHECK_UI_SCRIPT } from '../../../src/monitoring/check-script.ts';

const en = checkPage('en');
const es = checkPage('es');
const hash = (text: string): string => createHash('sha256').update(text, 'utf8').digest('base64');

test('la CSP: nada salvo su hoja y su script por hash, sin connect-src y la misma forma que la de la demo', () => {
  const csp = checkCsp();
  assert.equal(csp, `default-src 'none'; style-src 'sha256-${hash(CHECK_CSS_FULL)}'; script-src 'sha256-${hash(checkScript())}'; img-src data:; base-uri 'none'; form-action 'none'`);
  assert.doesNotMatch(csp, /unsafe|\*|https?:|connect-src|font-src|worker-src/);
  for (const html of [en, es]) {
    assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${csp}">`));
    assert.ok(html.includes(`<style>${CHECK_CSS_FULL}</style>`));
    assert.ok(html.includes(`<script>${checkScript()}</script>`));
    assert.equal(html.match(/<script\b/g)?.length, 1, 'un solo script');
    assert.equal(html.match(/<style\b/g)?.length, 1, 'una sola hoja');
    assert.doesNotMatch(html, /\sstyle="|\son[a-z]+="/, 'sin estilos ni manejadores en línea');
    assert.doesNotMatch(html, /<form\b|<iframe\b|<object\b|<embed\b|<link\b(?![^>]*rel="icon")/);
  }
});

test('nada se carga de fuera: sin src ni href a otros sitios, salvo las etiquetas Open Graph, que no se cargan', () => {
  for (const html of [en, es]) {
    assert.doesNotMatch(html, /\ssrc="/);
    const hrefs = [...html.matchAll(/\shref="([^"]*)"/g)].map((m) => m[1] ?? '');
    for (const href of hrefs) assert.match(href, /^(\.\.?\/|data:image\/svg\+xml|data:text\/csv;charset=utf-8,)/, href);
    const absolute = [...html.matchAll(/https?:\/\/[^\s"<)]+/g)].map((m) => m[0]);
    for (const url of absolute) {
      assert.ok(url.startsWith('https://juliuspani.github.io/jp-quant/') || url === 'http://www.w3.org/2000/svg', `URL inesperada: ${url}`);
    }
  }
});

test('el script no puede hablar con la red, guardar nada ni ejecutar texto', () => {
  const script = checkScript();
  for (const banned of [
    /\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /EventSource/, /sendBeacon/, /\bimport\s*\(/, /\beval\s*\(/, /new\s+Function\b/,
    /localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /\.innerHTML\b/, /\.outerHTML\b/, /insertAdjacentHTML/, /document\.write/,
    /navigator\.(?!clipboard)/, /postMessage/, /new\s+Worker\b/, /serviceWorker/,
    // Lo que la CSP no frena: navegaciones, ventanas nuevas, WebRTC y código desde texto (SEC-02).
    /\blocation\b/, /\.open\s*\(/, /RTCPeerConnection/, /\bFunction\s*\(/, /set(Timeout|Interval)\s*\(\s*['"`]/, /\.(src|href|action)\s*=/,
    /createElement\(\s*['"](script|iframe|img|link|a|form|object|embed)['"]/,
  ]) {
    assert.doesNotMatch(script, banned, String(banned));
  }
  assert.ok(CHECK_UI_SCRIPT.includes('textContent'), 'escribe con textContent');
});

test('veredictos prudentes en los dos idiomas: nunca «tiene ventaja», «rentable» ni una recomendación', () => {
  // La única mención es la que lo niega: «None of them says a strategy has an edge.»
  const texts = `${en}\n${es}\n${CHECK_UI_SCRIPT}`.replaceAll('None of them says a strategy has an edge.', '');
  for (const banned of [/has an edge/i, /\btiene ventaja\b/i, /\bprofitable\b/i, /\brentable\b/i, /\byou should (buy|trade|invest)/i, /\bdeberías (comprar|operar|invertir)/i, /\bguarantee/i, /\bgarantiza/i]) {
    assert.doesNotMatch(texts, banned, String(banned));
  }
  for (const verdict of ['Not distinguishable from luck', 'Worth further study', 'Insufficient data', 'No se distingue de la suerte', 'Merece más estudio', 'Datos insuficientes']) {
    assert.ok(CHECK_UI_SCRIPT.includes(verdict), verdict);
  }
  assert.ok(en.includes('This is not financial advice.') && es.includes('No es asesoramiento financiero.'));
  assert.ok(en.includes('None of them says a strategy has an edge.'), 'lo único que se dice de la ventaja es que no se dice');
});

test('inglés en /check/ y español en /es/check/, con el selector entre las dos y el enlace a la demo', () => {
  assert.ok(en.includes('<html lang="en">') && en.includes('Is your backtest distinguishable from luck?'));
  assert.ok(es.includes('<html lang="es">') && es.includes('¿Tu backtest se distingue de la suerte?'));
  assert.ok(en.includes('<a href="../es/check/" hreflang="es">ES</a>') && en.includes('<a href="./" hreflang="en" aria-current="true">EN</a>'));
  assert.ok(es.includes('<a href="../../check/" hreflang="en">EN</a>') && es.includes('<a href="./" hreflang="es" aria-current="true">ES</a>'));
  assert.ok(en.includes('<a href="../">JP Quant study</a>') && es.includes('<a href="../">estudio de JP Quant</a>'));
});

test('el número de variantes es obligatorio y se explica por qué importa', () => {
  for (const html of [en, es]) assert.match(html, /<input type="number" id="variantes" min="1" max="1000000" step="1" inputmode="numeric" required aria-describedby="variantes-ayuda">/);
  assert.ok(en.includes('if you try many and keep the best, one will look good by pure luck'));
  assert.ok(es.includes('si pruebas muchas y te quedas con la mejor, alguna saldrá bien por pura suerte'));
});

test('plantillas descargables y el ejemplo de un clic, escapado como texto', () => {
  const template = /href="data:text\/csv;charset=utf-8,([^"]+)" download="template-returns\.csv"/.exec(en)?.[1] ?? '';
  assert.match(decodeURIComponent(template), /^date,return\n2024-01-01,0\.012\n/);
  assert.match(en, /download="template-values\.csv"/);
  const example = /<pre id="ejemplo-csv" hidden>([\s\S]*?)<\/pre>/.exec(en)?.[1] ?? '';
  assert.match(example, /^date,return\n2023-01-01,-?\d\.\d{6}\n/);
  assert.equal(example.split('\n').filter((l) => l !== '').length, 731);
  assert.match(en, /id="ejemplo" data-variants="200"/);
});

test('las páginas son siempre las mismas', () => {
  assert.equal(checkPage('en'), en);
  assert.equal(checkPage('es'), es);
});
