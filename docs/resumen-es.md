# Resumen en español

> Este resumen cerraba antes el `README.md` en inglés. Se movió aquí al crear la versión española completa,
> [README.es.md](../README.es.md). Los enlaces son los originales.

JP Quant es una herramienta para comprobar con honestidad si una estrategia de trading tiene una ventaja real o es
suerte. Prueba tu estrategia con un solo comando
(`npm run test-strategy -- --strategy examples/my-strategy.ts --data tus-velas.csv`). La herramienta la pasa por el
mismo proceso que usó el estudio del proyecto: walk-forward, costes, Deflated Sharpe, PBO y 1000 controles aleatorios.
El resultado es un informe con un veredicto en lenguaje llano: *parece ventaja real*, *no se distingue de la suerte* o
*datos insuficientes*. Tus pruebas se quedan en tu ordenador y no tocan el registro oficial.

¿No programas? [Comprueba tu backtest en el navegador](https://juliuspani.github.io/jp-quant/es/check/): sube un CSV con
fecha y rentabilidad (o valor de la cartera), di cuántas variantes probaste y verás tres señales y un veredicto
prudente (*no se distingue de la suerte*, *merece más estudio* o *datos insuficientes*). Todo ocurre en tu navegador: el
archivo no sale de tu ordenador.

El estudio del propio proyecto no encontró ninguna estrategia aprobada, y el backtest se reprodujo byte a byte
(EXP-0030 frente a EXP-0027). El Autopilot (DCA pasivo y rebalanceo) funciona solo en paper; su ejecución real está en
pausa y planificada, y solo llegará tras superar sus comprobaciones de seguridad.

**No es asesoramiento financiero ni promete rentabilidad.**
