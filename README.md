# QA Retail — Frontend · entrega final

Rama docente: `dev/qa-retail-team-tests`. Esta es la interfaz de la tienda simulada ChileRetail: catálogo, carro, checkout, pedidos y reseñas. Usa el [backend hermano](https://github.com/heliam2/retail-demo-backend-alumnos/tree/dev/qa-retail-team-tests), en la misma rama y en un directorio contiguo con su nombre original.

## Ejecutar la entrega

1. Clona ambos repositorios y prepara las dependencias con la [guía del backend](https://github.com/heliam2/retail-demo-backend-alumnos/tree/dev/qa-retail-team-tests#preparación).
2. Desde el frontend, ejecuta:

   ```powershell
   npm.cmd run test:entrega
   ```

La entrega Playwright contiene **CP-023-01** (coherencia de IVA) y **CP-069-01** (despacho mostrado para Santiago). Para verificar el inventario sin abrir navegador ni ejecutar negocio: `npm.cmd run test:entrega -- --list`. Para ejecutar solo una de las dos variantes: `npm.cmd run test:entrega -- CP-069`. En POSIX usa `npm` en lugar de `npm.cmd`.

No levantes servidores manualmente. El runner usa backend y frontend locales, navegación limitada a loopback y datos sintéticos descartables. Ninguna de esas dos pruebas confirma una compra. La carpeta nueva `playwright-report/oficial/<corrida>/` contiene:

- `index.html`: reporte HTML saneado.
- `results.json`: resultados por CP y variante.
- `metadata.json` y `cleanup.json`: huella de los insumos y verificación del cierre.

Salidas: **0** PASS o listado válido, **1** fallos de aserción, **2** bloqueo técnico o ejecución no verificable. No compartas reportes en bruto, perfiles, credenciales ni datos locales.

## Evidencia y consolidado

Consulta la [evidencia pública](https://github.com/heliam2/retail-demo-backend-alumnos/blob/dev/qa-retail-team-tests/docs/evidence/entrega-final-2026-12-12.md) y [cómo generar el consolidado](https://github.com/heliam2/retail-demo-backend-alumnos/tree/dev/qa-retail-team-tests#consolidar-y-consultar-la-evidencia). En la última ejecución local documentada fallaron las dos variantes del frontend. El conteo por herramienta se hace en el backend y mantiene el resultado de cada motor por separado.

Para abrir la tienda manualmente, inicia el backend local en el puerto 4000 y ejecuta `npm.cmd run dev` en el frontend. `VITE_API_URL` usa por defecto `http://localhost:4000/api` en modo manual. La suite oficial configura su propio destino y no usa ese modo.

[Guía técnica](tests/README.md). Los ejemplos de clase y utilidades de diagnóstico se conservan fuera de `test:entrega`.
