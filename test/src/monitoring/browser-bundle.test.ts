// Empaquetado para el navegador (paso 51, ADR 0050): el código del estudio, empaquetado, corre en un contexto vacío (sin
// nada de Node, solo TextEncoder, que todo navegador tiene) y da exactamente el mismo informe que en Node. Lo que no sabe
// empaquetar lo rechaza en lugar de publicarlo roto.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { overfitExample } from '../../../demo/check-example.ts';
import { checkBacktestCsv } from '../../../src/analytics/backtest-check.ts';
import { browserBundle, BundleError } from '../../../src/monitoring/browser-bundle.ts';
import { checkScript } from '../../../src/monitoring/check-html.ts';
import { ROOT } from '../../invariants/repo.ts';

interface Lib {
  readonly checkBacktestCsv: typeof checkBacktestCsv;
  readonly MAX_VARIANTS: number;
}

function load(script: string): Lib {
  const context: Record<string, unknown> = { TextEncoder };
  runInNewContext(script, context);
  return context['JPQuantCheck'] as Lib;
}

const bundle = browserBundle(join(ROOT, 'src', 'analytics', 'backtest-check.ts'), 'JPQuantCheck', ROOT);
const lib = load(bundle);

test('el informe empaquetado es idéntico al de Node, cifra a cifra', () => {
  const example = overfitExample();
  const csvs = [
    [example.csv, 200], [example.csv, 1],
    [`date,value\n${Array.from({ length: 300 }, (_, i) => `${new Date(Date.UTC(2021, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)},${String(100 + i + 5 * Math.sin(i))}`).join('\n')}\n`, 12],
  ] as const;
  for (const [csv, variants] of csvs) assert.deepEqual(JSON.parse(JSON.stringify(lib.checkBacktestCsv(csv, variants))), JSON.parse(JSON.stringify(checkBacktestCsv(csv, variants))));
});

test('los errores del archivo llegan con su nombre, código y línea, como en Node', () => {
  assert.throws(() => lib.checkBacktestCsv('date,return\n2024-13-01,0.01\n', 1), (error: unknown) => {
    const e = error as { name: string; code: string; line: number; detail: string };
    return e.name === 'BacktestCsvError' && e.code === 'BAD_DATE' && e.line === 2 && e.detail === '2024-13-01';
  });
});

test('lo que se exporta queda congelado y no hay nada más en el ámbito global', () => {
  const context: Record<string, unknown> = { TextEncoder };
  runInNewContext(bundle, context);
  assert.deepEqual(Object.keys(context).sort(), ['JPQuantCheck', 'TextEncoder']);
  assert.ok(Object.isFrozen(context['JPQuantCheck']));
  assert.equal(lib.MAX_VARIANTS, 1_000_000);
  assert.ok(checkScript().startsWith(bundle), 'la página lleva este mismo paquete');
});

test('cada módulo empaquetado exporta exactamente lo que Node ve al importarlo (ninguna reescritura de más ni de menos)', async () => {
  const chunks = [...bundle.matchAll(/^\/\/ (src\/[\w/.-]+\.ts)\nconst __m\d+ = [\s\S]*?^return Object\.freeze\(\{ ([^}]*) \}\);$/gm)];
  assert.ok(chunks.length >= 5, 'los módulos del paquete');
  for (const [, path = '', names = ''] of chunks) {
    const runtime = Object.keys(await import(pathToFileURL(join(ROOT, path)).href) as Record<string, unknown>).sort();
    assert.deepEqual(names.split(',').map((n) => n.trim()).filter((n) => n !== '').sort(), runtime, path);
  }
});

test('rechaza lo que no sabe empaquetar: paquetes, módulos de Node y exports que no son declaraciones', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jp-quant-bundle-'));
  try {
    const cases: Record<string, string> = {
      'npm.ts': "import { Big } from 'big.js';\nexport const x = Big;\n",
      'node.ts': "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;\n",
      'default.ts': "import x from './other.ts';\nexport const y = x;\n",
      'reexport.ts': "export { y } from './other.ts';\n",
      'star.ts': "import * as all from './other.ts';\nexport const y = all;\n",
      'cycle-a.ts': "import { b } from './cycle-b.ts';\nexport const a = b;\n",
      'cycle-b.ts': "import { a } from './cycle-a.ts';\nexport const b = a;\n",
      'reserved.ts': 'const __m0 = 1;\nexport const x = __m0;\n',
    };
    for (const [name, code] of Object.entries(cases)) writeFileSync(join(dir, name), code);
    for (const name of ['npm.ts', 'node.ts', 'default.ts', 'reexport.ts', 'star.ts', 'cycle-a.ts', 'reserved.ts']) {
      assert.throws(() => browserBundle(join(dir, name), 'X', dir), BundleError, name);
    }
    assert.throws(() => browserBundle(join(dir, 'npm.ts'), 'no válido', dir), BundleError);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
