<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/seal.svg"><img src="docs/assets/seal-light.svg" width="96" height="96" alt="Sello de JP Quant"></picture></p>

<p align="center"><a href="README.md">English</a> · <b>Español</b></p>

<h1 align="center">JP Quant</h1>

<p align="center"><a href="https://github.com/juliuspani/jp-quant/actions/workflows/ci.yml"><img src="https://github.com/juliuspani/jp-quant/actions/workflows/ci.yml/badge.svg" alt="CI"></a> <a href="https://github.com/juliuspani/jp-quant/releases/tag/v1.2.0"><img src="https://img.shields.io/badge/release-v1.2.0-blue.svg" alt="Versión v1.2.0"></a> <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="Licencia: MIT"></a></p>

<p align="center"><img src="docs/assets/cover-es.png" alt="¿Tu estrategia tiene una ventaja real o es solo suerte? Velas diarias de BTC/EUR de la demo (datos sintéticos), con sus compras y ventas marcadas." width="100%"></p>

**Una herramienta para comprobar con honestidad si una estrategia de trading tiene una ventaja real o es solo suerte.**

**Demo en vivo:** <https://juliuspani.github.io/jp-quant/es/>, en español, o [en inglés](https://juliuspani.github.io/jp-quant/). Funciona en tu navegador: sin instalar nada, sin claves y sin dinero.

![La consola de JP Quant reproduciendo una ejecución sintética: la curva de capital avanza frente a comprar y mantener BTC, las operaciones aparecen como puntos y las órdenes que frena el motor de riesgo como cruces](docs/assets/demo.gif)

No promete rentabilidad y no es asesoramiento financiero.

## En tres cifras

| **2 de 2** | **0,48** | **10 de 10** |
|---|---|---|
| estrategias probadas en el estudio del propio proyecto, las dos rechazadas ([comprobar](docs/DECISION_POINT.md)) | Deflated Sharpe de la mejor (0,44 tras la reproducción), frente al 0,95 que necesitaba (un ratio de Sharpe, rentabilidad por unidad de riesgo, rebajado por cada variante probada) ([comprobar](docs/research/experiments/EXP-0027.md)) | tramos walk-forward (ajustar con el pasado y probar en el tramo siguiente, que no ha visto) que una repetición reprodujo byte a byte ([comprobar](docs/research/experiments/EXP-0030.md)) |

## Pruébalo en 1 minuto

### ¿No programas? Comprueba tu backtest en el navegador

Un backtest es una simulación de una estrategia con precios del pasado.
**<https://juliuspani.github.io/jp-quant/es/check/>** ([in English](https://juliuspani.github.io/jp-quant/check/))

1. Guarda tu backtest como un CSV con dos columnas: `date,return` (la rentabilidad de cada periodo, como `0.012` o
   `1.2%`) o `date,value` (el valor de la cartera). La página tiene una plantilla para cada caso.
2. Di cuántas variantes probaste antes de quedarte con esta. Importa: si pruebas suficientes, alguna parecerá buena por
   casualidad.
3. Pulsa **Comprobar**. Obtienes tres señales y un veredicto prudente:
   - el Deflated Sharpe, con tu número de variantes;
   - 1000 estrategias aleatorias con la misma exposición;
   - si hay datos suficientes.

   El veredicto es uno de estos: *no se distingue de la suerte*, *merece más estudio* o *datos insuficientes*.

Todo se ejecuta en tu navegador, con el mismo código estadístico que el estudio del proyecto. Tu archivo nunca sale de
tu ordenador: sin servidor, sin peticiones de red y sin analítica, y un test lo comprueba. ¿No sabes qué esperar? Pulsa
**Probar un ejemplo sobreajustado**: la mejor de 200 variantes en un mercado donde no hay ventaja posible parece
estupenda, y la página explica por qué no se distingue de la suerte.

No puede ver en tu backtest el uso de datos del futuro, el sesgo de supervivencia (probar solo monedas que siguen
existiendo hoy) ni los costes que falten, y no es
asesoramiento financiero. Los límites de cada señal están en la página.

### En tu ordenador: prueba una estrategia en 5 pasos

Estos comandos funcionan igual en Windows, macOS y Linux.

**1.** Instala [Node.js 24 o posterior](https://nodejs.org/) y [Git](https://git-scm.com/).

**2.** Descarga el proyecto:

```bash
git clone https://github.com/juliuspani/jp-quant.git
```

```bash
cd jp-quant
```

**3.** Instálalo (no se ejecuta ningún script de instalación):

```bash
npm ci --ignore-scripts
```

**4.** Pruébalo con los datos de ejemplo, que vienen incluidos, y una estrategia que opera al azar a propósito:

```bash
npm run test-strategy -- --strategy examples/coin-flip.ts --data examples/candles/synthetic-daily.csv
```

Tarda menos de un minuto (ejecuta 1000 controles aleatorios). La última línea te dice dónde está el informe HTML:
ábrelo en el navegador. El veredicto debería ser *no se distingue de la suerte* (la terminal está en inglés):

```text
Verdict: indistinguishable from luck. Report: …\sandbox-runs\run-<date>-coin-flip.html (open it in your browser). …
```

Si lanzar una moneda pasara alguna vez, el propio test estaría roto.

**5.** Prueba tu propia idea. Copia [`examples/my-strategy.ts`](examples/my-strategy.ts), cambia sus reglas y
parámetros (los comentarios explican cada parte) y ejecútala con tus propias velas:

```bash
npm run test-strategy -- --strategy examples/my-strategy.ts --data my-candles.csv
```

Tu CSV necesita las columnas `time,open,high,low,close,volume`, una vela cerrada por fila. Si algo está mal, el mensaje
de error da el número de línea y qué corregir. ¿No tienes datos propios? Descarga velas públicas de Kraken, sin cuenta
y sin clave de API:

```bash
npm run fetch-candles -- --pair XBTEUR --interval 1d --out my-candles.csv
```

Eso te da las últimas 720 velas. Son para tu uso propio (Git ignora los archivos CSV de la carpeta del proyecto, para
que no se suban por error). 720 velas diarias son un historial corto: una estrategia lenta como la plantilla necesita
más, así que espera *datos insuficientes* hasta que la pruebes con un CSV propio más largo. Tus ejecuciones se quedan
en tu ordenador (`sandbox-runs/`). Nunca tocan el registro oficial de investigación del proyecto.

### Qué obtienes

![Un informe de prueba de estrategia: veredicto «Indistinguishable from luck», los motivos, las cifras clave y la curva de capital fuera de muestra](docs/assets/sandbox-report.png)

- **El veredicto y por qué**, en lenguaje llano.
- **Cifras clave:** Sharpe neto, Deflated Sharpe con *tu* número de pruebas, operaciones, drawdown (la mayor caída
  desde un máximo), crecimiento y dónde quedas frente a 1000 simulaciones de operaciones aleatorias.
- **La curva de capital fuera de muestra:** solo periodos que la estrategia no vio cuando se eligió.
- **Los 15 criterios congelados** que el proyecto usa en su propia investigación, con PASS, FAIL o INCONCLUSIVE.

## Cómo funciona

### Por qué

- **La mayoría de los backtests mienten sin querer.** Miran el futuro, olvidan los costes o se quedan con el único
  ajuste que funcionó entre cientos probados.
- **La suerte parece talento.** Prueba suficientes ideas y alguna parecerá estupenda por casualidad. JP Quant cuenta
  cada prueba que haces y sube el listón cada vez.
- **Una respuesta clara.** En vez de un montón de métricas, obtienes un veredicto en lenguaje llano: *parece ventaja
  real*, *no se distingue de la suerte* o *datos insuficientes*, y por qué.

### El proceso

```mermaid
flowchart LR
  D[Tus velas<br/>CSV] --> W[Walk-forward<br/>ajustar y probar en datos no vistos]
  S[Tu estrategia<br/>reglas + parámetros] --> W
  W --> R[Motor de riesgo<br/>dimensiona cada operación]
  R --> X[Exchange simulado<br/>comisiones, spread, deslizamiento]
  X --> M[Estadística<br/>Deflated Sharpe, PBO,<br/>control aleatorio]
  M --> V{Veredicto}
```

En cada periodo, la estrategia se ajusta solo con datos pasados y se juzga en el tramo siguiente, que no ha visto. Los
costes se cobran siempre, y la estrategia solo ve velas cerradas. Después, los resultados pasan tres pruebas contra la
suerte:
- el **Deflated Sharpe**, que sube el listón con cada prueba que has hecho;
- la **probabilidad de sobreajuste (PBO)**, cuando pruebas varios conjuntos de parámetros;
- **1000 estrategias aleatorias** con las mismas operaciones y costes.

Es el mismo proceso que usó el proyecto en su propio estudio.

## Resultados: el estudio del propio proyecto

El proyecto probó dos estrategias clásicas en pares en EUR de Kraken, con velas diarias de 2017 a 2026 en diez tramos
walk-forward.

*El Sharpe neto por sí solo engaña: mira el Deflated Sharpe y el veredicto. No se aprobó ninguna estrategia.*

| Veredicto | Estrategia | Experimento | Deflated Sharpe (familia · global; necesita ≥ 0,95) | Drawdown máximo (necesita ≤ 10 %) | Operaciones (necesita ≥ 100) | Sharpe neto (no decide) |
|---|---|---|---|---|---|---|
| **RECHAZADA** | Seguimiento de tendencia Donchian | [EXP-0027](docs/research/experiments/EXP-0027.md) | 0,48 · 0,39 | 20,5 % | 79 | 1,47 |
| **RECHAZADA** | Reversión a la media RSI(2) | [EXP-0028](docs/research/experiments/EXP-0028.md) | 0,14 · 0,07 | 1,4 % | 38 | 0,41 |
| **RECHAZADA** (reproducción) | Seguimiento de tendencia Donchian | [EXP-0030](docs/research/experiments/EXP-0030.md) | 0,44 (familia *N* = 183) | 20,5 % | 79 | 1,47 |

*Familia:* las pruebas de esta idea de estrategia; *global:* todas las pruebas del registro; *N:* cuántas pruebas se
contaron.

- **La estrategia de tendencia parecía buena:** tuvo más Sharpe que comprar y mantener BTC (con mucha menos
  rentabilidad total, +526 % frente a +6957 %) y batió al 99,9 % de sus controles aleatorios.
  Aun así, falló cinco criterios. Su ventaja no sobrevive al número de pruebas que hay detrás, su drawdown dobló el
  tope y tuvo muy pocas operaciones. La mayor parte de su beneficio vino de un año (2017) y una moneda (ETH).
- **La reversión a la media falló siete criterios.** Su resultado no se pudo distinguir de cero.
- **El backtest es reproducible:** repetirlo (EXP-0030) dio diarios (el registro de cada orden simulada) idénticos byte a byte.
- **Cambié los criterios una vez, después de ver resultados** ([ADR 0030](docs/adr/0030-criterios-congelados.md),
  decisión 9). Las dos estrategias fallan con cualquiera de las dos versiones.

**Conclusión:** no se encontró ninguna ventaja, y se paró el desarrollo de trading activo. Los detalles están en
[docs/DECISION_POINT.md](docs/DECISION_POINT.md).

## Límites, fallos conocidos y seguridad

- No promete rentabilidad y no es asesoramiento financiero.
- **Fallo conocido:** una orden de salida que no se llega a ejecutar deja la posición sin stop de protección hasta la
  siguiente vela ([#1](https://github.com/juliuspani/jp-quant/issues/1)). Hoy solo afecta a backtests y a paper (órdenes simuladas, sin dinero real).
- **Dos comandos no funcionan en esta copia pública, y es lo esperado:**
  - `npm run reproduce` recupera el commit registrado de cada experimento, y esos commits están en el historial
    privado;
  - `npm run pbo-ronda` necesita las salidas completas de los experimentos, y las publicadas están reducidas para que
    no se puedan deducir precios de Kraken a partir de ellas.

### Seguridad

La lista completa, cada punto con un test o un procedimiento escrito, está en
[SECURITY_AND_TRADING_INVARIANTS.md](SECURITY_AND_TRADING_INVARIANTS.md).

- **El riesgo no se puede saltar.** Cada orden va Estrategia → Riesgo → Ejecución, con una aprobación firmada por el
  motor de riesgo que caduca en segundos. Ningún modelo de lenguaje puede colocar órdenes.
- **Paper por defecto.** El dinero real necesita un entorno de producción,
  una frase de confirmación exacta escrita por una persona y claves del exchange. Este repositorio público no tiene
  ninguna configuración real.
- **Solo spot, sin apalancamiento y sin retiradas.** Un mercado que no sea spot o el apalancamiento detienen el proceso
  al arrancar, y la guarda de arranque rechaza una clave con permiso de margen o de retirada (leer esos permisos del
  exchange aún está por conectar).
- **Falla cerrado.** Si faltan datos, un precio está desfasado o el estado de una orden no tiene explicación, deja de
  operar en vez de adivinar.
- **Interruptor de emergencia:** salta si falla el registro o llega una aprobación incorrecta, y bloquea el trading el
  resto de la ejecución.
- **Aún por construir:** la guarda de capital (un proceso aparte que guardaría la clave de trading) y los cortes por
  drawdown. Es uno de los motivos por los que el trading real sigue bloqueado.

## Reproducir

```bash
git clone https://github.com/juliuspani/jp-quant.git && cd jp-quant
npm ci --ignore-scripts
npm run check:all                                  # build, typecheck, lint, límites entre módulos y tests
# el estudio necesita los datos de Kraken, que descargas tú antes (DATA.md §4–5; no hay script de descarga):
npm run backtest -- --spec docs/research/experiments/specs/<spec>.json
```

- **Comprobaciones de ingeniería:** `npm run check:all` ejecuta el build, la comprobación de tipos, el lint, los
  límites entre módulos y unos 800 tests.
- **Para repetir el estudio:** descarga tú mismo los datos de Kraken, como se describe en [DATA.md](DATA.md) §4 y §5 y
  en el [ADR 0022](docs/adr/0022-primera-descarga-de-kraken.md) (no hay script de descarga), y ejecuta `npm run backtest -- --spec <spec.json>` con una especificación de `docs/research/experiments/specs/`.

## Estado

- **v1.1:** prueba tu propia estrategia (`npm run test-strategy`); la consola de investigación y el estudio; el
  Autopilot (DCA pasivo y rebalanceo) **solo en paper**.
- **v1.2 (esta versión):** comprueba tu backtest en el navegador, sin código
  ([/check/](https://juliuspani.github.io/jp-quant/es/check/)).
- **El Autopilot con dinero real: en pausa, planificado.** No intenta batir al mercado, y solo se encenderá después de
  superar sus propias comprobaciones de seguridad: la guarda de capital, la puerta previa a real y los procedimientos
  manuales de [SECURITY_AND_TRADING_INVARIANTS.md](SECURITY_AND_TRADING_INVARIANTS.md).

## Licencia y contacto

[MIT](LICENSE), © Julián Paniagua Sánchez-Brunete. Preguntas, errores y comentarios: abre una
[issue](https://github.com/juliuspani/jp-quant/issues/new/choose).

## Demo y Autopilot

```bash
npm run demo
```

Abre la consola de investigación en `http://127.0.0.1:8790/`: una reproducción determinista con precios sintéticos a
través del proceso real (Estrategia → Riesgo → Ejecución contra un exchange simulado), más el registro real de
experimentos del estudio.

```bash
npm run demo:autopilot
```

El **Autopilot** es DCA pasivo y rebalanceo (DCA: comprar una cantidad fija a intervalos regulares), solo en paper.
Compra una cantidad fija cada semana hacia una asignación objetivo y rebalancea cuando un activo se desvía. No intenta
batir al mercado. Cada orden la dimensiona y la firma el motor de riesgo, y cada posición mantiene un stop de
protección. La asignación de la demo es un ejemplo, no una recomendación.

## La historia del proyecto

Soy estudiante, y así fue, en corto. La versión larga está en [STORY.md](STORY.md).

1. **Septiembre de 2026, la idea.** Quería un bot pequeño que operara cripto por mí. Tenía una primera versión, pero
   una auditoría mostró que no era lo bastante segura ni se podía probar, así que la aparté y empecé de nuevo.
2. **Reglas antes que estrategias.** Antes de escribir una sola estrategia, escribí lo que el sistema no podría hacer
   nunca: operar sin pasar los controles de riesgo, usar apalancamiento, retirar dinero o mirar datos del futuro.
   Perder menos importaba más que ganar.
3. **Construir con agentes de IA, bajo control.** Lo construí con agentes de programación con IA. Trabajaban dentro de
   reglas escritas, con comprobaciones automáticas que bloquean cualquier cosa peligrosa, revisores de solo lectura y
   una parada en cada paso hasta que yo lo aprobaba.
4. **Un backtester del que fiarme.** Después llegaron los datos históricos sin mirar el futuro, los costes reales y
   una reproducción que da el mismo resultado cada vez, más un registro donde cada prueba se apunta antes de
   ejecutarse, incluidas las que fallan.
5. **Los primeros resultados, y un error.** Se probaron dos estrategias clásicas contra criterios congelados de
   antemano. Una auditoría interna encontró un error en la primera ronda; lo corregí y repetí todo, y las ejecuciones
   fallidas siguieron contando.
6. **22 de octubre: el «no» honesto.** La mejor estrategia tenía un Sharpe de 1,47 y aun así falló: su ventaja no
   sobrevivió al número de pruebas que había detrás. Dejé de construir la parte de trading.
7. **28 de octubre: convertirlo en una herramienta.** Las comprobaciones que me impidieron engañarme son la parte
   útil. Así que las publiqué como una herramienta que cualquiera puede usar con su propia estrategia, con una demo,
   el estudio completo y este repositorio.

## Contribuir

Prueba tus propias estrategias y cuéntame qué dice la herramienta, o dónde te confundió: abre una
[issue](https://github.com/juliuspani/jp-quant/issues/new/choose). No adjuntes datos de mercado: su licencia no lo
permite. Para ayudar con el código, busca las issues con la etiqueta
[good first issue](https://github.com/juliuspani/jp-quant/labels/good%20first%20issue) y lee
[CONTRIBUTING.md](CONTRIBUTING.md). Algunas buenas primeras ideas:
- más estrategias de ejemplo;
- una traducción al inglés de un documento;
- una característica más para las estrategias, como las bandas de Bollinger.

## Documentación

- La documentación está en español; [docs/README.md](docs/README.md) es una guía de ella en inglés.
- [ARCHITECTURE.md](ARCHITECTURE.md), [docs/adr](docs/adr) (decisiones de arquitectura) y [CLAUDE.md](CLAUDE.md) (las
  reglas con las que trabajaron los agentes de IA) describen cómo está construido el sistema.
- El resumen corto en español que cerraba el README en inglés está ahora en [docs/resumen-es.md](docs/resumen-es.md).
