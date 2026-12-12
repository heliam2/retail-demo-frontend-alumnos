# Reporte nativo Playwright | 12 de diciembre de 2026

Evidencia de una ejecución local, no de CI. La suite ejecutó dos variantes y ambas fallaron por aserción:

| Variante | Esperado | Observado |
| --- | --- | --- |
| CP-023-01 (IVA) | El monto cotizado coincide con el 19 % visible en checkout | $2.100 sobre $10.000 (21 %) |
| CP-069-01 (despacho a Santiago) | Despacho de $5.000 | Gratis ($0) en checkout y en la cotización |

Desde la raíz del repositorio, con las dependencias instaladas:

    npx playwright show-report docs/evidence/playwright-entrega-2026-12-12

La copia conserva el visor nativo, los resultados, una captura y un video por fallo. No incluye pasos internos, rutas locales ni adjuntos de contexto del DOM. El archivo de procedencia registra la ejecución original y los hashes del HTML publicado y de los adjuntos, que no fueron modificados. La corrida se hizo antes del commit, con los cambios ya aplicados en el árbol local.
