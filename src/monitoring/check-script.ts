// Script de la página «Check your backtest» (paso 51, ADR 0050). Va detrás del código del estudio empaquetado
// (browser-bundle.ts), que deja en JPQuantCheck el CSV, las tres señales y el veredicto.
// - Es un texto fijo, sin datos interpolados; la CSP lo admite por su SHA-256 y no admite ningún otro script.
// - El archivo se lee en el navegador con File.text(): no sale del ordenador. Ni fetch, ni almacenamiento, ni formularios.
// - Nada del archivo se ejecuta ni se trata como HTML: lo que se muestra de él se escribe con textContent.
// - Los textos están en los dos idiomas y se eligen por <html lang>. Las cifras, con Intl en el idioma de la página.
// - #resultado lleva en data-report el informe con todas sus cifras, para quien quiera comprobarlas (lo lee la prueba e2e).

export const CHECK_UI_SCRIPT = `(() => {
  'use strict';
  const lib = globalThis.JPQuantCheck;
  const es = document.documentElement.lang === 'es';
  const L = (a, b) => (es ? a : b);
  const nf = (digits) => new Intl.NumberFormat(es ? 'es-ES' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const num = (value, digits) => nf(digits).format(value);
  const int = (value) => new Intl.NumberFormat(es ? 'es-ES' : 'en-GB', { maximumFractionDigits: 0 }).format(value);
  const pct = (fraction, digits) => num(fraction * 100, digits) + '\\u00a0%';
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const $ = (id) => document.getElementById(id);

  const ERRORS = {
    EMPTY: () => L('El archivo está vacío.', 'The file is empty.'),
    TOO_LARGE: () => L('El archivo pasa de 2 MB. Usa filas diarias o semanales.', 'The file is larger than 2 MB. Use daily or weekly rows.'),
    TOO_MANY_ROWS: (e) => L('Más de 50.000 filas (línea ' + e.line + ').', 'More than 50,000 rows (line ' + e.line + ').'),
    NO_HEADER: (e) => L('La primera línea tiene que ser una cabecera: date,return o date,value (pone «' + e.detail + '»).', 'The first line must be a header: date,return or date,value (found "' + e.detail + '").'),
    COLUMNS: (e) => L('Línea ' + e.line + ': se esperan 2 columnas (fecha y número) y hay ' + e.detail + '.', 'Line ' + e.line + ': expected 2 columns (date and number), found ' + e.detail + '.'),
    BAD_DATE: (e) => L('Línea ' + e.line + ': «' + e.detail + '» no es una fecha. Usa 2024-01-31 o 2024-01-31T00:00:00Z.', 'Line ' + e.line + ': "' + e.detail + '" is not a date. Use 2024-01-31 or 2024-01-31T00:00:00Z.'),
    NOT_INCREASING: (e) => L('Línea ' + e.line + ': las fechas van de la más antigua a la más reciente, sin repetirse («' + e.detail + '»).', 'Line ' + e.line + ': dates must go from oldest to newest, without repeats ("' + e.detail + '").'),
    BAD_NUMBER: (e) => L('Línea ' + e.line + ': «' + e.detail + '» no es un número. Sin separador de miles; decimales con punto (o con coma si separas con «;»).', 'Line ' + e.line + ': "' + e.detail + '" is not a number. Use a dot for decimals (0.012) and no thousands separator.'),
    IMPOSSIBLE_RETURN: (e) => L('Línea ' + e.line + ': una rentabilidad de ' + e.detail + ' es perder el 100 % o más, que no es posible.', 'Line ' + e.line + ': a return of ' + e.detail + ' means losing 100 % or more, which is not possible.'),
    PERCENT_WITHOUT_SIGN: (e) => L('Línea ' + e.line + ': «' + e.detail + '» parece un porcentaje. Escribe la rentabilidad como fracción (0.015) o añade % (1.5%).', 'Line ' + e.line + ': "' + e.detail + '" looks like a percentage. Write returns as fractions (0.015) or add % (1.5%).'),
    NON_POSITIVE_VALUE: (e) => L('Línea ' + e.line + ': el valor de la cartera «' + e.detail + '» tiene que ser mayor que cero.', 'Line ' + e.line + ': the portfolio value "' + e.detail + '" must be greater than zero.'),
    TOO_FEW_ROWS: (e) => L('Hay muy pocas filas: hacen falta al menos ' + e.detail + '.', 'Too few rows: at least ' + e.detail + ' are needed.'),
  };

  const VERDICTS = {
    NOT_DISTINGUISHABLE: [L('No se distingue de la suerte', 'Not distinguishable from luck'), 'bad',
      L('Al menos una señal no pasa: con estos datos y estas variantes, el resultado se puede explicar por azar.', 'At least one signal fails: with this data and this number of variants, the result can be explained by chance.')],
    WORTH_STUDY: [L('Merece más estudio', 'Worth further study'), 'ok',
      L('Pasan las tres señales. Eso no demuestra ventaja: solo quita algunas razones para descartarlo. Lo siguiente es probarlo con datos que no usaste para diseñarlo y con costes realistas.', 'The three signals pass. That does not show an edge: it only removes some reasons to discard it. Next, test it on data you did not use to design it, with realistic costs.')],
    INSUFFICIENT_DATA: [L('Datos insuficientes', 'Insufficient data'), 'warn',
      L('No hay datos suficientes para separarlo de la suerte. Hace falta una historia más larga.', 'There is not enough data to tell it apart from luck. A longer history is needed.')],
  };
  const STATES = { pass: [L('Pasa', 'Passes'), 'ok'], fail: [L('No pasa', 'Does not pass'), 'bad'], na: [L('No se puede calcular', 'Cannot be computed'), 'off'] };

  const fileInput = $('csv');
  const variantsInput = $('variantes');
  const errorBox = $('error');
  const result = $('resultado');
  const run = $('comprobar');
  const example = $('ejemplo');
  const fileName = $('archivo');

  const showError = (text) => {
    errorBox.textContent = text;
    errorBox.hidden = false;
    result.hidden = true;
  };
  const clearError = () => {
    errorBox.textContent = '';
    errorBox.hidden = true;
  };
  const setState = (id, state) => {
    const el = $(id);
    const [text, tone] = STATES[state];
    el.className = 'st ' + tone;
    el.replaceChildren(Object.assign(document.createElement('i'), { className: 'dot' }), document.createTextNode(text));
  };
  const annual = (perPeriod, perYear) => (perYear === null ? null : perPeriod * Math.sqrt(perYear));

  const render = (report) => {
    const [title, tone, sentence] = VERDICTS[report.verdict];
    const verdict = $('veredicto');
    verdict.className = 'verdict ' + tone;
    verdict.textContent = title;
    $('veredicto-porque').textContent = sentence;
    $('k-periodos').textContent = int(report.periods);
    $('k-rango').textContent = day(report.from) + ' → ' + day(report.to);
    $('k-sharpe').textContent = report.sharpeAnnualized === null ? '—' : num(report.sharpeAnnualized, 2);
    $('k-total').textContent = pct(report.totalReturn, 1);
    $('k-exposicion').textContent = pct(report.exposure, 0);

    const d = report.deflated;
    setState('s-dsr', d.state);
    $('s-dsr-valor').textContent = d.dsr === null ? '—' : 'DSR ' + num(d.dsr, 2) + L(' (hace falta 0,95 o más)', ' (needs 0.95 or more)');
    const bar = d.sr0 === null ? null : annual(d.sr0, report.periodsPerYear);
    $('s-dsr-porque').textContent = L('Si pruebas muchas variantes y te quedas con la mejor, alguna saldrá bien solo por azar. ', 'If you try many variants and keep the best, one will look good by chance alone. ') +
      (bar === null ? '' : L('Con ' + int(report.variants) + ' variantes, la mejor de ' + int(report.variants) + ' estrategias sin ninguna ventaja llegaría a un Sharpe anual de unos ' + num(bar, 2) + '. ', 'With ' + int(report.variants) + ' variants, the best of ' + int(report.variants) + ' strategies with no edge at all would reach an annual Sharpe of about ' + num(bar, 2) + '. ')) +
      L('El Deflated Sharpe es la probabilidad de que tu resultado supere ese listón, y debe ser al menos del 95 %.', 'The Deflated Sharpe is the probability that your result beats that bar, and it should be at least 95 %.');

    const c = report.control;
    setState('s-control', c.state);
    $('s-control-valor').textContent = c.percentile === null ? '—' : L('Supera al ' + pct(c.percentile, 1) + ' de ' + int(c.simulations) + ' estrategias al azar (hace falta más del 95 %)', 'Above ' + pct(c.percentile, 1) + ' of ' + int(c.simulations) + ' random strategies (needs more than 95 %)');
    $('s-control-porque').textContent = L('Se construyen ' + int(c.simulations) + ' estrategias sin ventaja que están en el mercado en los mismos periodos que la tuya y se mueven tanto como ella (tus rentabilidades sin su media, barajadas por bloques). Tu Sharpe debería superar al 95 % de ellas. No descuenta la tendencia del propio mercado: una estrategia que solo mantiene un activo que sube puede pasar. Tampoco sabe cuántas variantes probaste: eso lo mira la primera señal.', 'We build ' + int(c.simulations) + ' strategies with no edge that are in the market in the same periods as yours and move as much as yours (your returns without their average, reshuffled in blocks). Your Sharpe should beat 95 % of them. This does not remove the market\\'s own trend: a strategy that simply holds a rising asset can pass. Nor does it know how many variants you tried: that is what the first signal checks.');

    const s = report.sample;
    setState('s-muestra', s.state);
    const need = s.minTrackRecord === null ? null : Math.max(s.minimum, Math.ceil(s.minTrackRecord));
    $('s-muestra-valor').textContent = int(s.periods) + L(' periodos', ' periods') + (need === null ? '' : L(' (hacen falta ' + int(need) + ' o más)', ' (needs ' + int(need) + ' or more)'));
    $('s-muestra-porque').textContent = s.minTrackRecord === null
      ? L('Con un Sharpe de cero o menos, ninguna cantidad de datos lo separa de la suerte.', 'With a Sharpe of zero or less, no amount of data will tell it apart from luck.')
      : L('Una historia corta puede salir bien por casualidad. Con tu Sharpe y la forma de tus rentabilidades, hacen falta al menos ' + int(Math.ceil(s.minTrackRecord)) + ' periodos para separarlo de cero con un 95 % de confianza, y nunca menos de ' + int(s.minimum) + '.', 'A short history can look good by chance. With your Sharpe and the shape of your returns, you need at least ' + int(Math.ceil(s.minTrackRecord)) + ' periods to tell it from zero with 95 % confidence, and never fewer than ' + int(s.minimum) + '.');

    result.dataset.report = JSON.stringify(report);
    result.hidden = false;
    result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    $('veredicto').focus({ preventScroll: true });
  };

  const check = (text) => {
    clearError();
    const variants = Number(variantsInput.value);
    if (variantsInput.value.trim() === '' || !Number.isSafeInteger(variants) || variants < 1 || variants > lib.MAX_VARIANTS) {
      showError(L('Escribe cuántas variantes probaste: un número entero de 1 a 1.000.000. Si no lo sabes, pon una estimación alta.', 'Enter how many variants you tried: a whole number from 1 to 1,000,000. If you are not sure, estimate high.'));
      variantsInput.focus();
      return;
    }
    run.disabled = true;
    run.textContent = L('Comprobando…', 'Checking…');
    // Una pausa breve para que se vea el estado antes del cálculo, que es síncrono. No requestAnimationFrame: en una
    // pestaña en segundo plano no llega nunca.
    setTimeout(() => {
      try {
        render(lib.checkBacktestCsv(text, variants));
      } catch (error) {
        const known = error && error.name === 'BacktestCsvError' ? ERRORS[error.code] : undefined;
        showError(known ? known(error) : L('No se pudo comprobar: ', 'Could not check it: ') + String(error && error.message ? error.message : error));
      } finally {
        run.disabled = false;
        run.textContent = run.dataset.label;
      }
    }, 30);
  };

  run.dataset.label = run.textContent;
  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    fileName.textContent = file ? file.name : '';
  });
  run.addEventListener('click', () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      showError(L('Elige primero un archivo CSV.', 'Choose a CSV file first.'));
      return;
    }
    if (file.size > lib.MAX_FILE_CHARS) {
      showError(ERRORS.TOO_LARGE());
      return;
    }
    file.text().then(check, () => showError(L('No se pudo leer el archivo.', 'The file could not be read.')));
  });
  example.addEventListener('click', () => {
    variantsInput.value = example.dataset.variants;
    fileName.textContent = L('Ejemplo sobreajustado (sintético)', 'Overfitted example (synthetic)');
    check($('ejemplo-csv').textContent);
  });
  $('app').hidden = false;
  $('sin-js').hidden = true;
})();`;
