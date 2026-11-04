// «Check your backtest» en un navegador real (paso 51, ADR 0050): Chrome o Edge sin ventana, manejado por el DevTools
// Protocol con el cliente de scripts/cdp.ts, sin dependencias. Con la red vigilada desde el principio:
// - la página no hace ninguna petición aparte de cargarse a sí misma, tampoco al comprobar un archivo;
// - el informe que calcula el navegador, cifra a cifra, es el mismo que el de Node con el mismo código;
// - un archivo con errores da su mensaje, y no hay errores de consola ni violaciones de la CSP.
// Busca el navegador en JP_QUANT_BROWSER o en las rutas habituales. Sin navegador se salta, salvo en CI, donde falla.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkBacktestCsv } from '../../src/analytics/backtest-check.ts';
import { checkPages, DEMO_HOST, demoServer } from '../../demo/demo.ts';
import { overfitExample } from '../../demo/check-example.ts';
import { Cdp, delay, devToolsPort } from '../../scripts/cdp.ts';

const CANDIDATES = [
  process.env['JP_QUANT_BROWSER'] ?? '',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const BROWSER = CANDIDATES.find((path) => path !== '' && existsSync(path));

/** Mismas cifras: los números con una diferencia relativa de como mucho 1e-12 (dos versiones de V8), lo demás igual. */
function same(actual: unknown, expected: unknown, path = 'informe'): void {
  if (typeof expected === 'number' && typeof actual === 'number') {
    assert.ok(Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)), `${path}: ${String(actual)} ≠ ${String(expected)}`);
    return;
  }
  if (expected !== null && typeof expected === 'object') {
    assert.ok(actual !== null && typeof actual === 'object', path);
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), path);
    for (const key of Object.keys(expected)) same((actual as Record<string, unknown>)[key], (expected as Record<string, unknown>)[key], `${path}.${key}`);
    return;
  }
  assert.equal(actual, expected, path);
}

test('en un navegador real: sin peticiones de red, el mismo informe que Node y errores claros', { timeout: 120_000 }, async (t) => {
  if (BROWSER === undefined) {
    if (process.env['CI'] === 'true') assert.fail('en CI hace falta Chrome o Edge para la prueba e2e (JP_QUANT_BROWSER)');
    t.skip('sin Chrome ni Edge en este equipo (JP_QUANT_BROWSER): prueba e2e no ejecutada');
    return;
  }
  const work = mkdtempSync(join(tmpdir(), 'jp-quant-e2e-'));
  const server = demoServer(new Map(checkPages()));
  await new Promise<void>((resolve) => server.listen(0, DEMO_HOST, resolve));
  const base = `http://${DEMO_HOST}:${String((server.address() as AddressInfo).port)}`;
  const browser = spawn(BROWSER, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'perfil')}`, '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--window-size=1200,900',
    // En los runners de Linux el sandbox de Chrome no arranca sin espacios de nombres; la página es nuestra y local.
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    'about:blank',
  ], { stdio: 'ignore' });
  let cdp: Cdp | null = null;
  try {
    const port = await devToolsPort(join(work, 'perfil'));
    const targets = (await (await fetch(`http://127.0.0.1:${String(port)}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
    const page = targets.find((x) => x.type === 'page');
    assert.ok(page !== undefined, 'el navegador no tiene ninguna página');
    const client = await Cdp.open(page.webSocketDebuggerUrl);
    cdp = client;
    const requests: string[] = [];
    const problems: string[] = [];
    client.on('Network.requestWillBeSent', (p) => {
      const url = String((p['request'] as { url?: string } | undefined)?.url ?? '');
      if (!url.startsWith('data:')) requests.push(url);
    });
    client.on('Runtime.exceptionThrown', (p) => problems.push(`excepción: ${JSON.stringify(p['exceptionDetails'])}`));
    client.on('Runtime.consoleAPICalled', (p) => { if (p['type'] === 'error') problems.push(`console.error: ${JSON.stringify(p['args'])}`); });
    client.on('Log.entryAdded', (p) => {
      const entry = p['entry'] as { level?: string; text?: string };
      if (entry.level === 'error' || entry.level === 'warning') problems.push(`log: ${entry.text ?? ''}`);
    });
    for (const domain of ['Network', 'Page', 'Runtime', 'Log', 'DOM']) await client.send(`${domain}.enable`);

    const evaluate = async (expression: string): Promise<unknown> => {
      const r = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r['exceptionDetails'] !== undefined) throw new Error(`evaluate: ${JSON.stringify(r['exceptionDetails'])}`);
      return (r['result'] as { value?: unknown } | undefined)?.value;
    };
    const waitFor = async (expression: string, what: string): Promise<void> => {
      for (let i = 0; i < 200; i++) {
        if ((await evaluate(expression)) === true) return;
        await delay(100);
      }
      assert.fail(`no llegó: ${what}`);
    };
    const open = async (path: string): Promise<void> => {
      await client.send('Page.navigate', { url: `${base}${path}` });
      await waitFor("document.readyState === 'complete' && document.getElementById('app').hidden === false", `${path} cargada con su script`);
    };
    const report = async (previous: string | null): Promise<unknown> => {
      await waitFor(`(() => { const r = document.getElementById('resultado'); return !r.hidden && r.dataset.report !== ${JSON.stringify(previous ?? '')}; })()`, 'el informe');
      return JSON.parse(String(await evaluate("document.getElementById('resultado').dataset.report")));
    };
    const upload = async (name: string, content: string, variants: number): Promise<void> => {
      const file = join(work, name);
      writeFileSync(file, content);
      const { root } = await client.send('DOM.getDocument') as { root: { nodeId: number } };
      const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#csv' }) as { nodeId: number };
      await client.send('DOM.setFileInputFiles', { files: [file], nodeId });
      await evaluate(`document.getElementById('variantes').value = '${String(variants)}'; document.getElementById('comprobar').click(); true`);
    };

    // 1. El ejemplo de un clic, en inglés.
    await open('/check/');
    const example = overfitExample();
    await evaluate("document.getElementById('ejemplo').click(); true");
    const fromExample = await report(null);
    same(fromExample, JSON.parse(JSON.stringify(checkBacktestCsv(example.csv, example.variants))));
    assert.equal(await evaluate("document.getElementById('veredicto').textContent"), 'Not distinguishable from luck');

    // 2. Un archivo propio, con valores de cartera y separador «;» de hoja de cálculo.
    const rows = Array.from({ length: 400 }, (_, i) => `${new Date(Date.UTC(2022, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)};${(1000 * (1 + 0.0008 * i + 0.02 * Math.sin(i / 3))).toFixed(2).replace('.', ',')}`);
    const csv = `fecha;valor\n${rows.join('\n')}\n`;
    await upload('mio.csv', csv, 25);
    same(await report(JSON.stringify(fromExample)), JSON.parse(JSON.stringify(checkBacktestCsv(csv, 25))));

    // 3. Un archivo con un error: su mensaje, con la línea, y sin informe.
    await upload('mal.csv', 'date,return\n2024-01-01,1.5\n2024-01-02,0\n', 3);
    await waitFor("document.getElementById('error').hidden === false", 'el mensaje de error');
    assert.match(String(await evaluate("document.getElementById('error').textContent")), /^Line 2: "1\.5" looks like a percentage/);
    assert.equal(await evaluate("document.getElementById('resultado').hidden"), true);

    // 4. En español.
    await open('/es/check/');
    await evaluate("document.getElementById('ejemplo').click(); true");
    await report(null);
    assert.equal(await evaluate("document.getElementById('veredicto').textContent"), 'No se distingue de la suerte');

    assert.deepEqual(requests, [`${base}/check/`, `${base}/es/check/`], 'solo las dos páginas: ninguna petición más');

    // 5. A ancho de móvil (375 px), sin desplazamiento horizontal, también con el informe a la vista.
    await client.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    await open('/check/');
    await evaluate("document.getElementById('ejemplo').click(); true");
    await report(null);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true, 'sin desplazamiento horizontal en el móvil');
    assert.deepEqual(problems, [], 'sin errores de consola ni violaciones de la CSP');
  } finally {
    // Cerrar el navegador entero por el protocolo: en Windows, matar solo el proceso principal deja vivos a sus hijos, que
    // bloquean el perfil temporal (EPERM al borrarlo). Después se espera a que salga, y solo si no sale se mata.
    const exited = new Promise<void>((resolve) => browser.once('exit', () => resolve()));
    if (cdp !== null) {
      await Promise.race([cdp.send('Browser.close').then(() => undefined, (error: unknown) => t.diagnostic(`Browser.close: ${String(error)}`)), delay(3000)]);
      cdp.close();
    }
    const alive = (): boolean => browser.exitCode === null && browser.signalCode === null;
    if (alive()) await Promise.race([exited, delay(5000)]);
    if (alive()) browser.kill();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(work, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
