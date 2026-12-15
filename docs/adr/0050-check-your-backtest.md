# ADR 0050: «Check your backtest» en el navegador (paso 51)

Estado: aceptado y publicado el 2026-11-04 como v1.2.0 de `juliuspani/jp-quant`, en el paso 51 (aprobado con `/relevo` el 2026-11-05)

## Contexto

El paso 49 publicó `jp-quant` con `npm run test-strategy`, que exige saber programar: una estrategia en TypeScript y velas
en CSV. El paso 51 lleva una parte de esas comprobaciones a quien no programa: en una página de GitHub Pages, sin instalar
nada y sin que sus datos salgan de su ordenador, comprueba si un backtest suyo se distingue de la suerte. El alcance lo
fija la persona y es mínimo: un formato de entrada, el número de variantes probadas como dato obligatorio, tres señales
con el mismo módulo estadístico de jp-quant (no una copia), un veredicto prudente, un ejemplo de un clic y ninguna
petición de red. Fuera de alcance: exportaciones de TradingView, subperiodos, sensibilidad a costes y PBO.

## Decisiones

1. **Páginas `/check/` (inglés) y `/es/check/` (español)**, generadas por `npm run demo -- --static`, como el resto de
   Pages. La demo las enlaza en su introducción y el README en su sección «No code?». La ruta en español sigue lo que
   pidió la persona (`/es/check/`), aunque el Autopilot usa `/autopilot/es/`.
2. **Un solo formato**, `src/analytics/backtest-csv.ts`: CSV con cabecera y dos columnas, fecha y rentabilidad del
   periodo (`date,return`, como fracción o con «%») o fecha y valor de la cartera (`date,value`), detectado por el nombre de
   la segunda columna (con alias en inglés y en español). Se acepta el separador «;» con coma decimal, que es lo que
   exporta una hoja de cálculo en español. Límites: 2 MB y 50.000 filas. Fail closed: una rentabilidad ≤ −100 % es
   imposible; una de más de ±100 % sin «%» se rechaza como probable porcentaje sin su signo; fechas inválidas, repetidas
   o desordenadas, también. Cada error tiene un código estable y su línea; la página lo traduce.
3. **Las tres señales** (`src/analytics/backtest-check.ts`) usan el código del estudio:
   - **Deflated Sharpe** con `N` = las variantes que declara la persona, con `deflatedSharpeOf` de `report.ts`: varianza a
     largo plazo del Sharpe y `V[SRₙ]` de una prueba sin habilidad (ADR 0038 y 0039), con los retardos de
     `meanBlockLength(T)`. Pasa con DSR ≥ 0,95, el umbral de A.3.2.
   - **Control aleatorio con la misma exposición.** Sin los precios del mercado no se pueden colocar operaciones al azar
     como en A.3.12. Se usa la alternativa más cercana que solo necesita la serie: 1000 estrategias sin ventaja que están
     en el mercado en los mismos periodos (los de rentabilidad distinta de 0) y que, en ellos, ganan o pierden las
     rentabilidades de la serie sin su media, remuestreadas con el bootstrap estacionario del estudio (bloques de
     `meanBlockLength`). Pasa si el Sharpe supera su percentil 95, como A.3.12. Semilla fija (51): el mismo archivo da
     siempre el mismo informe. **Límite declarado en la página:** quitar la media también quita la tendencia del mercado,
     así que una estrategia que solo mantiene un activo que sube puede pasar esta señal; tampoco cuenta las variantes (lo
     hace el DSR).
   - **Muestra suficiente:** al menos 100 periodos y el MinTRL al 95 % frente a Sharpe 0 (de `deflatedSharpeOf`). El suelo
     de 100 lo fija Claude: con menos, la asimetría y la curtosis que usan el DSR y el MinTRL no son fiables.
4. **Veredicto prudente**, solo tres posibles:
   - «datos insuficientes» si hay menos de 100 periodos, si no hay Sharpe, o si es positivo pero no llega a su MinTRL;
   - «merece más estudio» si pasan las tres señales;
   - «no se distingue de la suerte» en cualquier otro caso (incluido un Sharpe ≤ 0 con historia suficiente).

   Nunca dice que haya ventaja ni nada que suene a recomendación; una prueba lo comprueba en los dos idiomas. Cada señal
   lleva su porqué, y el informe lleva el aviso de que no es asesoramiento financiero y de lo que no puede ver
   (look-ahead, supervivencia y costes que falten).
5. **El mismo código en el navegador, sin dependencias.** `src/monitoring/browser-bundle.ts` empaqueta el módulo y sus
   dependencias: quita los tipos con `stripTypeScriptTypes` de `node:module` (la transformación con la que Node ejecuta el
   repositorio) y envuelve cada módulo en su función. Solo admite imports con nombre de rutas relativas y exports de
   declaraciones; cualquier otra forma, un paquete de npm o un módulo de Node lanza. Node avisa de que esa función es
   experimental: si cambia, fallan las pruebas del paquete, que lo ejecutan en un contexto vacío y comparan cifra a cifra
   con Node. El paquete arrastra módulos que la página no usa (`report.ts` importa los desgloses); pesa unos 105 KB y se
   acepta antes que copiar `deflatedSharpeOf`.
6. **Sin servidor, sin red y sin analítica.** La página lleva en línea su hoja (la de la demo más unas reglas) y su script
   (el paquete más la interfaz, `check-script.ts`), y una CSP de la misma forma que la de la demo: `default-src 'none'`,
   hoja y script por hash, sin `connect-src`. El archivo se lee con `File.text()` y lo que se muestra de él se escribe con
   `textContent`. No hay `<form>`; las plantillas son enlaces `data:`. El servidor local de la demo repite en la cabecera
   la CSP de cada página (la lee de su `<meta>`).
7. **El ejemplo de un clic** (`demo/check-example.ts`): un mercado sintético sin tendencia ni memoria y 200 variantes de
   un cruce de medias con comisiones, del que se queda la mejor (Sharpe anual 2,0 y +450 % en dos años). Con N = 200 el
   DSR la descarta («no se distingue de la suerte»), aunque el control aleatorio y la muestra pasen; con N = 1 pasaría. La
   semilla (60) se eligió buscando un mercado en que la mejor variante pareciera muy buena: es lo que hace el sobreajuste.
8. **Pruebas:** parseo y errores; señales y veredictos (el DSR es exactamente el de `report.ts`); el paquete en un contexto
   vacío frente a Node; la página sin navegador (CSP, hashes, sin URLs externas ni APIs de red en el script, textos
   prudentes); y una prueba e2e en Chrome o Edge sin ventana por el DevTools Protocol, que vigila todas las peticiones,
   sube archivos y compara el informe del navegador con el de Node. El cliente del protocolo pasa de
   `scripts/record-demo.ts` a `scripts/cdp.ts` para compartirlo. Sin navegador la prueba e2e se salta, salvo en CI, donde
   falla.

## Alternativas descartadas

- **Copiar las fórmulas a un script de la página:** lo prohíbe el alcance y dos copias acaban divergiendo.
- **Un empaquetador de npm (esbuild, rollup):** una dependencia para unas decenas de líneas; el código del estudio solo
  usa sintaxis que Node ya sabe quitar.
- **Controles con colocaciones al azar sobre los precios del mercado (A.3.12):** exigen una segunda serie con los precios,
  fuera del formato único.
- **Un Worker para no bloquear la página:** la CSP de la demo no admite `worker-src`, y el cálculo tarda menos de un
  segundo con el máximo de filas habitual.

## Consecuencias

- Quien no programa tiene un primer filtro honesto. Pasarlo solo quita razones para descartar una estrategia.
- El control aleatorio de la página es más débil que el del estudio (no descuenta la tendencia del mercado); la página lo
  dice al lado de la señal y en «Qué mira y qué no».
- Cambiar `src/analytics/statistics.ts`, `report.ts`, `random-control.ts` o `performance.ts` cambia la página publicada en
  la siguiente exportación: las pruebas del paquete y la e2e lo vigilan.
- Si Node retira o cambia `stripTypeScriptTypes`, el empaquetado falla en las pruebas antes de publicar.

## Revisión de CONSULTOR SECURITY (paso 51)

Sin hallazgos Critical ni High. Corregidos, cada uno con una prueba que fallaba antes:
- **SEC-01 (Medium):** Pages publicaba sin esperar a las pruebas. `pages.yml` ejecuta ahora `check:all`, con la prueba e2e,
  antes de generar las páginas.
- **SEC-02 (Low):** la CSP no frena navegaciones (`location`, `window.open`) ni WebRTC. El comentario lo dice y la prueba
  estática rechaza esas vías en el script.
- **SEC-03 (Low):** el empaquetador reescribe con expresiones regulares. Rechaza los nombres reservados `__m…`, y una prueba
  comprueba que cada módulo empaquetado exporta exactamente lo que Node ve al importarlo.
- **SEC-04 (Low):** el detalle de un error repite como mucho 80 caracteres del archivo.

Aceptados:
- **SEC-05:** el cálculo es síncrono; con el máximo de 50.000 filas la pestaña puede tardar unos segundos. Un Worker
  exigiría abrir la CSP.
- **SEC-06:** en Pages la CSP solo va en `<meta>`, donde `frame-ancestors` no cuenta, así que otra web puede enmarcar la
  página. No hay acciones que cambien estado y el otro origen no puede leer el archivo ni la página.
