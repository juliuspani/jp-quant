// Empaquetado para el navegador (paso 51, ADR 0050): el mismo código TypeScript del estudio, sin copiarlo, en un solo
// script que la página lleva en línea (la CSP solo admite scripts por su hash: nada se carga de fuera).
// - Quita los tipos con stripTypeScriptTypes de node:module, la misma transformación con la que Node ejecuta este
//   repositorio sin paso de compilación. Node avisa de que es experimental; el script resultante se prueba en Node y en un
//   navegador real (test/src/monitoring/browser-bundle.test.ts y test/demo/check-page.test.ts).
// - Cada módulo va en su propia función, que devuelve lo que exporta; sus imports pasan a leer de esas funciones. Así dos
//   módulos pueden tener funciones internas con el mismo nombre sin chocar.
// - Solo admite lo que usa el código del estudio: imports con nombre de rutas relativas y exports de declaraciones. Un
//   paquete de npm, un módulo de Node o cualquier otra forma lanza: un import que no se entiende no se publica en silencio.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, relative, resolve } from 'node:path';

export class BundleError extends Error {
  override readonly name = 'BundleError';
}

const IMPORT = /^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?[ \t]*$/gm;
const ANY_IMPORT = /^\s*import\b/m;
const EXPORT_DECLARATION = /^export\s+((?:async\s+)?function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm;
const ANY_EXPORT = /^\s*export\b/m;

function bindings(list: string, where: string): string {
  return list.split(',').map((item) => item.trim()).filter((item) => item !== '').map((item) => {
    const parts = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(item);
    if (parts === null) throw new BundleError(`${where}: import no admitido «${item}»`);
    return parts[2] === undefined ? (parts[1] ?? '') : `${parts[1] ?? ''}: ${parts[2]}`;
  }).join(', ');
}

/**
 * El script de `entry` y sus dependencias: deja en `globalThis[globalName]` un objeto congelado con lo que `entry` exporta.
 * `root` solo sirve para que los errores digan rutas cortas.
 */
export function browserBundle(entry: string, globalName: string, root: string): string {
  if (!/^[A-Za-z_$][\w$]*$/.test(globalName)) throw new BundleError(`nombre global no válido: ${globalName}`);
  const chunks: string[] = [];
  const ids = new Map<string, string>(); // ruta → nombre de su módulo, cuando ya está escrito
  const visiting = new Set<string>();
  const visit = (path: string): string => {
    const known = ids.get(path);
    if (known !== undefined) return known;
    const where = relative(root, path).split('\\').join('/');
    if (visiting.has(path)) throw new BundleError(`${where}: import circular`);
    visiting.add(path);
    let code = stripTypeScriptTypes(readFileSync(path, 'utf8'));
    // Los nombres __mN son los de los módulos del paquete: uno propio los taparía (SEC-03).
    if (/\b__m\d/.test(code)) throw new BundleError(`${where}: usa un nombre reservado del empaquetado (__m…)`);
    code = code.replace(IMPORT, (_line, list: string, spec: string) => {
      if (!spec.startsWith('.')) throw new BundleError(`${where}: solo se empaquetan imports relativos, no «${spec}»`);
      return `const { ${bindings(list, where)} } = ${visit(resolve(dirname(path), spec))};`;
    });
    if (ANY_IMPORT.test(code)) throw new BundleError(`${where}: hay un import que no se puede empaquetar`);
    const exports: string[] = [];
    code = code.replace(EXPORT_DECLARATION, (_line, kind: string, name: string) => {
      exports.push(name);
      return `${kind} ${name}`;
    });
    if (ANY_EXPORT.test(code)) throw new BundleError(`${where}: hay un export que no se puede empaquetar`);
    visiting.delete(path);
    const id = `__m${String(ids.size)}`;
    ids.set(path, id);
    chunks.push(`// ${where}\nconst ${id} = (() => {\n${code.trim()}\nreturn Object.freeze({ ${exports.join(', ')} });\n})();`);
    return id;
  };
  const main = visit(resolve(entry));
  return `(() => {\n'use strict';\n${chunks.join('\n')}\nglobalThis.${globalName} = ${main};\n})();`;
}
