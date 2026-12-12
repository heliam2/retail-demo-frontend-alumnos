const escape = (value) => String(value ?? '—').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const labels = { passed: 'Aprobado', failed: 'Fallido', pending: 'Pendiente' };
const names = { 'CP-023': 'Coherencia del IVA en checkout', 'CP-069': 'Costo de despacho a Santiago' };
const diagnostics = { assertion: 'Aserción no satisfecha', 'tooling-browser': 'Navegador no disponible',
  'tooling-connectivity': 'Conexión no disponible', 'test-timeout': 'Tiempo límite', 'test-error': 'Error de prueba' };
const levels = { e2e: 'E2E', 'ui-integration-mocked': 'Integración UI con doble', 'manual-capture': 'Captura para revisión manual' };

function variantState(row) {
  if (row.level === 'manual-capture' || /^(?:tooling-|test-timeout|test-error)/.test(row.diagnostic || '')) return 'pending';
  return row.status === 'passed' ? 'passed' : row.status === 'failed' ? 'failed' : 'pending';
}

function casesFor(report, metadata) {
  const groups = new Map();
  for (const cp of metadata.selectedCases || []) if (/^CP-\d{3}$/.test(cp)) groups.set(cp, []);
  for (const row of report.tests) {
    if (!/^CP-\d{3}$/.test(row.cp)) continue;
    if (!groups.has(row.cp)) groups.set(row.cp, []);
    groups.get(row.cp).push(row);
  }
  const valid = report.completeness?.valid === true && !metadata.listOnly &&
    !['blocked', 'tooling-failed', 'listed', 'interrupted'].includes(report.status) &&
    (metadata.exitCode == null || [0, 1].includes(metadata.exitCode));
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([cp, rows]) => ({ cp, rows,
    status: rows.some(row => variantState(row) === 'failed') ? 'failed' :
      valid && rows.length && rows.every(row => variantState(row) === 'passed') ? 'passed' : 'pending',
  }));
}

function mediaFor(row, evidence) {
  if (!/^CP-\d{3}-\d{2}$/.test(row.variant)) return '';
  const files = evidence.filter(item => item.variant === row.variant &&
    ['png', 'webm'].includes(item.type) && item.path === `evidence/${row.variant}.${item.type}`);
  if (!files.length) return '';
  return `<div class="media">${files.map(file => file.type === 'png'
    ? `<figure><a href="${file.path}" aria-label="Abrir captura ${row.variant}"><img src="${file.path}" alt="Captura de ${row.variant}" loading="lazy"></a><figcaption>Captura del fallo · PNG</figcaption></figure>`
    : `<figure><video controls preload="metadata" aria-label="Video de ${row.variant}"><source src="${file.path}" type="video/webm"><a href="${file.path}">Abrir video WebM</a></video><figcaption><a href="${file.path}">Video de la variante · WebM</a></figcaption></figure>`).join('')}</div>`;
}

const pesos = value => '$' + value.toLocaleString('es-CL', { useGrouping: true });
function vatFor(row) {
  if (row.variant !== 'CP-023-01' || !row.vatComparison) return '';
  const { taxableBase, shownRate, quotedTax } = row.vatComparison;
  if (![taxableBase, shownRate, quotedTax].every(Number.isSafeInteger) || taxableBase <= 0) return '';
  const expected = Math.round(taxableBase * shownRate / 100);
  const effective = (100 * quotedTax / taxableBase).toLocaleString('es-CL', { maximumFractionDigits: 2 });
  return `<p>Base imponible: ${pesos(taxableBase)} · IVA anunciado: ${shownRate} % (${pesos(expected)}) · IVA cotizado: ${effective} % (${pesos(quotedTax)})</p>`;
}

function shippingFor(row) {
  if (row.variant !== 'CP-069-01' || !row.shippingComparison) return '';
  const { destination, subtotal, expected, displayed, quoted } = row.shippingComparison;
  if (destination !== 'Santiago' || ![subtotal, expected, displayed, quoted].every(Number.isSafeInteger)) return '';
  const visible = displayed === 0 ? 'Gratis ($0)' : pesos(displayed);
  return `<p>Destino: Santiago · Subtotal: ${pesos(subtotal)} · Despacho esperado: ${pesos(expected)} · Mostrado en checkout: ${visible} · Despacho cotizado: ${pesos(quoted)}</p>`;
}

function riskFor(row) {
  const trace = row.riskTrace;
  if (!Array.isArray(trace?.ids) || !trace.ids.every(id => /^R\d+$/.test(id))) return '';
  const coverage = trace.coverage === 'direct' ? 'Cobertura directa' :
    trace.coverage === 'documentary' ? 'Asociación documental; no acredita cobertura directa' : '';
  return coverage && trace.ids.length ? `<p>Riesgos: ${trace.ids.join(', ')} · ${coverage}</p>` : '';
}

const styles = `
:root{color-scheme:light;--ink:#1d2a3d;--navy:#283a55;--night:#101e31;--teal:#2bb8c8;--violet:#a43d8c;--green:#17684f;--red:#96305a;--gold:#75511a;--line:#dce4ec;--paper:#f3f6f9;--white:#fff;--muted:#516279;--body:'Segoe UI',sans-serif;--display:Georgia,serif;--mono:Consolas,monospace}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.5 var(--body)}a{color:#255779;text-underline-offset:3px}a:focus-visible,summary:focus-visible{outline:3px solid var(--violet);outline-offset:4px}.wrap{width:min(1100px,100% - 48px);margin:auto}.hero{background:linear-gradient(126deg,var(--night),var(--navy));color:white;border-bottom:5px solid var(--teal);padding:32px 0 52px;position:relative}.hero::after{content:'';pointer-events:none;position:absolute;inset:0;background:repeating-linear-gradient(120deg,transparent 0 38px,#ffffff06 39px 40px);mask-image:linear-gradient(90deg,transparent,#000)}.hero .wrap{position:relative;z-index:1}.brand,.eyebrow,.jump,.legend{font:700 12px/1.4 var(--mono);letter-spacing:.10em;text-transform:uppercase}.brand{display:flex;justify-content:space-between;color:#aee7eb;border-bottom:1px solid #ffffff36;padding-bottom:16px}.eyebrow{color:#43718c;margin:0 0 8px}.hero .eyebrow{color:#aee7eb;margin-top:28px}h1,h2{font-family:var(--display);font-weight:600;line-height:1.12;margin:0}h1{font-size:clamp(36px,7vw,76px);letter-spacing:-.035em}.lead{color:#dbe7f2;max-width:65ch;margin:16px 0 0}.main{position:relative;margin-top:-25px;z-index:2}.summary{background:white;border:1px solid var(--line);border-radius:12px;overflow:hidden;box-shadow:0 12px 35px #19304b12}.metrics{display:grid;grid-template-columns:repeat(4,1fr)}.metric{padding:21px 23px;border-right:1px solid var(--line)}.metric:last-child{border-right:0}.metric strong{font:600 45px/1.0 var(--display);display:block;color:var(--navy)}.metric span{display:block;color:var(--muted);margin-top:8px}.metric.pass strong{color:var(--green)}.metric.fail strong{color:var(--red)}.metric.pend strong{color:var(--gold)}.executed{border-top:1px solid var(--line);padding:16px 23px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;color:var(--muted);font-size:.92rem}.bar{height:7px;background:#e5ebf2;display:flex}.bar-pass{background:#259579}.bar-fail{background:#a43d70}.bar-pending{background:#c99943}.run-info{display:flex;flex-wrap:wrap;gap:10px 20px;font:13px var(--mono);color:var(--muted);margin:18px 0 0}.notice{background:#fff;border:1px solid var(--line);border-left:4px solid var(--teal);padding:12px 17px;margin:20px 0;color:var(--muted)}.jump{display:flex;flex-wrap:wrap;gap:10px;margin:26px 0}.jump a{background:white;border:1px solid var(--line);border-radius:4px;padding:7px 11px;text-decoration:none}.jump a:hover{border-color:var(--teal)}.section{margin:28px 0 38px;scroll-margin-top:16px}.section h2{font-size:32px;margin:0 0 14px}.case{border:1px solid var(--line);border-radius:8px;margin:9px 0;background:white;overflow:hidden}.case summary{padding:14px 18px;cursor:pointer;list-style-position:inside}.case summary:hover{background:#f8fbfc}.case summary strong{font:700 14px var(--mono);margin:0 9px 0 3px;color:var(--navy)}.case summary .pill{float:right}.pill{display:inline-block;border-radius:4px;font:700 12px/1.4 var(--mono);padding:4px 7px}.passed{color:#145943;background:#e5f5ee}.failed{color:#842a50;background:#fbeaf0}.pending{color:#664615;background:#fff2d7}.variant{padding:15px 18px;border-top:1px solid var(--line)}.variant p{margin:5px 0;color:var(--muted);overflow-wrap:anywhere}.variant code{font:13px var(--mono)}.media{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:14px 0 2px}.media figure{margin:0;background:#edf2f7;border:1px solid var(--line);border-radius:6px;overflow:hidden}.media img,.media video{display:block;width:100%;height:auto;max-height:400px;object-fit:contain;background:#101e31}.media figcaption{font:13px var(--mono);padding:10px}.empty{color:var(--muted)}footer{border-top:1px solid var(--line);padding:24px 0 38px;color:var(--muted);font-size:.88rem}footer p{max-width:82ch}.legend{color:var(--navy)}@media(max-width:620px){.wrap{width:calc(100% - 28px)}.hero{padding-top:20px}.metrics{grid-template-columns:repeat(2,1fr)}.metric{padding:16px}.metric:nth-child(2){border-right:0}.metric:nth-child(-n+2){border-bottom:1px solid var(--line)}.case summary .pill{float:none;margin:6px 0 0}.media{grid-template-columns:1fr}}@media print{.hero{background:white;color:var(--ink);padding-bottom:20px}.hero .lead,.hero .brand,.hero .eyebrow{color:var(--ink)}.main{margin:0}.case{break-inside:avoid}.jump{display:none}}`;

const title = (status) => ({ passed: 'Ejecución aprobada', failed: 'Ejecución con fallos', listed: 'Inventario de pruebas',
  incomplete: 'Ejecución incompleta', blocked: 'Ejecución bloqueada', 'tooling-failed': 'Ejecución bloqueada',
  interrupted: 'Ejecución interrumpida', timedout: 'Ejecución interrumpida' })[status] || 'Resultados de ejecución';

function renderDashboard(report, metadata = {}, evidence = []) {
  const status = metadata.exitCode === 2 ? 'blocked' : report.status === 'passed' &&
    (metadata.exitCode === 1 || report.completeness?.valid !== true || !report.selected ||
      report.executed !== report.selected || report.passed !== report.selected) ? 'incomplete' : report.status;
  const scopeLabel = metadata.scope === 'candidatos-si' ? 'Candidatos Sí' : metadata.scope === 'full' ? 'Selección oficial' : 'No registrado';
  const cases = casesFor(report, metadata);
  const groups = ['failed', 'pending', 'passed'].map(status => ({ status, cases: cases.filter(item => item.status === status) }));
  const passCount = groups[2].cases.length, failCount = groups[0].cases.length, pendingCount = groups[1].cases.length;
  const counts = { capture: evidence.filter(item => item.type === 'png').length, video: evidence.filter(item => item.type === 'webm').length };
  const elapsed = Date.parse(metadata.endedAt) - Date.parse(metadata.startedAt);
  const started = Number.isFinite(Date.parse(metadata.startedAt)) ? new Intl.DateTimeFormat('es-CL', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago',
  }).format(new Date(metadata.startedAt)) + ' · Chile' : 'Fecha no registrada';
  const section = ({ status, cases: items }) => `<section class="section" id="${status}" aria-labelledby="title-${status}"><p class="eyebrow">Resultados por caso</p><h2 id="title-${status}">${{failed:'Fallidos',pending:'Pendientes',passed:'Aprobados'}[status]} · ${items.length}</h2>${items.length ? items.map(({ cp, rows }) => `
<details class="case" ${status === 'failed' ? 'open' : ''}><summary><strong>${cp}</strong>${names[cp] ? escape(names[cp]) + ' · ' : ' '}${rows.length} ${rows.length === 1 ? 'variante' : 'variantes'} <span class="pill ${status}">${labels[status]}</span></summary>
${rows.map(row => `<div class="variant"><span class="pill ${variantState(row)}">${labels[variantState(row)]}</span> <code>${escape(row.variant)}</code><p>Playwright · ${escape(levels[row.level] || 'Nivel no disponible')} · ${Number.isFinite(row.durationMs) ? (row.durationMs / 1000).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + ' s' : 'Duración no disponible'}${diagnostics[row.diagnostic] ? ' · ' + escape(diagnostics[row.diagnostic]) : ''}</p><p><code>${escape(row.file)}:${escape(row.line)}</code></p>${riskFor(row)}${vatFor(row)}${shippingFor(row)}${mediaFor(row, evidence)}</div>`).join('')}</details>`).join('') : '<p class="empty">Sin casos en este estado.</p>'}</section>`;
  const pct = (number) => cases.length ? Number((100 * number / cases.length).toFixed(3)) : 0;
  return `<!doctype html><html lang="es-CL"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QA Retail · Resultados Playwright</title><style>${styles}</style></head><body>
<header class="hero"><div class="wrap"><div class="brand"><span>QA / Retail</span><span>Informe de ejecución · v1.0</span></div><p class="eyebrow">Playwright · Evidencia de ejecución</p><h1>${title(status)}</h1><p class="lead">Resultados por caso de prueba, variantes y evidencia de la ejecución automatizada local. Este reporte no acredita aprobación de negocio.</p></div></header>
<main class="wrap main"><section class="summary" aria-label="Resumen de casos"><div class="metrics"><div class="metric"><strong>${cases.length}</strong><span>CP en alcance</span></div><div class="metric pass"><strong>${passCount}</strong><span>Aprobados</span></div><div class="metric fail"><strong>${failCount}</strong><span>Fallidos</span></div><div class="metric pend"><strong>${pendingCount}</strong><span>Pendientes</span></div></div><div class="bar" aria-hidden="true"><div class="bar-pass" style="width:${pct(passCount)}%"></div><div class="bar-fail" style="width:${pct(failCount)}%"></div><div class="bar-pending" style="width:${pct(pendingCount)}%"></div></div><div class="executed"><span><b>${escape(report.executed)} / ${escape(report.selected)}</b> variantes ejecutadas · ${escape(report.passed ?? 0)} aprobadas · ${escape(report.failed ?? 0)} fallidas</span><span>${counts.capture} capturas · ${counts.video} videos</span></div></section>
<div class="run-info"><span>${escape(started)}</span><span>Alcance: ${escape(scopeLabel)}</span><span>Playwright ${escape(metadata.versions?.playwright)}</span>${Number.isFinite(elapsed) && elapsed >= 0 ? `<span>Duración: ${(elapsed / 1000).toLocaleString('es-CL',{ maximumFractionDigits: 1 })} s</span>` : ''}</div>
<aside class="notice">${evidence.length ? 'Evidencia de fallos de esta ejecución, generada con datos sintéticos en un entorno aislado. Revisar los archivos antes de compartirlos.' : 'No hay capturas ni videos conservados para esta ejecución.'}</aside>
${metadata.evidenceMissing?.length ? `<aside class="notice">Evidencia incompleta: ${metadata.evidenceMissing.map(item => `${escape(item.variant)} (${item.type === 'png' ? 'captura' : 'video'})`).join(', ')}.</aside>` : ''}
<nav class="jump" aria-label="Estado de los casos"><a href="#failed">Fallidos · ${failCount}</a><a href="#pending">Pendientes · ${pendingCount}</a><a href="#passed">Aprobados · ${passCount}</a><a href="results.json">Resultados JSON ↗</a></nav>
${groups.map(section).join('')}</main>
<footer><div class="wrap"><span class="legend">Alcance de la evidencia</span><p>Un CP se cuenta una sola vez aunque tenga varias variantes. Para aprobarlo deben aprobarse todas sus variantes ejecutables y completarse la selección. Los errores técnicos y las capturas de revisión manual no se contabilizan como aprobación. Los escenarios con dobles no representan flujos E2E completos.</p><p>Reporte saneado: no incluye trazas, datos de solicitud ni mensajes de error crudos. <!-- NOT native Playwright HTML --></p></div></footer>
</body></html>`;
}

module.exports = { casesFor, renderDashboard };
