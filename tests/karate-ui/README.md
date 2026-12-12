# Montaje React para Karate

Este soporte exclusivo de pruebas permite que **Karate1.5.2 Chrome Driver**, no
Playwright, ejecute los CP de Componentes e Integración declarados en el Excel.
Importa los componentes y proveedores reales; no modifica `src` ni reimplementa
su estado. `smoke.html` comprueba ProductTile de forma técnica; `index.html`
selecciona los objetivos de los CP con transporte HTTP controlado.

## Ejecución por bloque

Desde el repositorio backend hermano, con dependencias ya disponibles:

```powershell
npm.cmd run karate:oficial -- TECH.ui-smoke
npm.cmd run karate:oficial -- CP-010
```

En POSIX utilice `npm`. No abra estos HTML directamente ni levante Vite por su
cuenta: requieren copias, transporte, proxy, secreto y perfil exclusivos del runner.
No se conservan imágenes, vídeo, trazas ni dumps de consola/DOM. Los diagnósticos
técnicos son enums, booleanos y contadores permitidos.

Desde la raíz frontend, la selección principal de E2E es:

```powershell
npm.cmd run test:e2e:oficial -- --scope candidatos-si
```

Selecciona CP001/029/031/041/055; el comando sin filtro conserva toda la regresión
anterior, incluidas las pruebas complementarias. La selección disponible no prueba
que ya se haya ejecutado. Consulte resultados nuevos en
`playwright-report/oficial/<UTC>-<id>/index.html` y `results.json`.

Los reportes Karate quedan en `target/` del backend; preserve la carpeta completa
del HTML saneado. Estado, esperados/observados, fecha y huellas deben mantenerse
juntos al integrar evidencia en el entregable. Automatizado, ejecutado y aprobado
son estados distintos; no sumar el mismo CP por cada herramienta o variante.
