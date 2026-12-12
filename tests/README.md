# Pruebas de frontend · ejecución local aislada

## Ejecución oficial desde VS Code

Clona frontend y backend en carpetas **hermanas**, con los nombres `retail-demo-frontend-alumnos` y `retail-demo-backend-alumnos`. No se requiere el repositorio del curso. Desde cada checkout, con permiso para instalar únicamente el lockfile:

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
```

Se validó con Node 22.20.0, npm 10.9.3, Playwright 1.65.1, Chromium compatible en caché y Vite 5.4.21. El paquete opcional esbuild 0.21.5 aporta el binario Win64 sin habilitar scripts de instalación. Si falta un binario o navegador, detenerse y autorizar la preparación exacta por separado; el runner no instala ni actualiza herramientas.

Desde el frontend:

```powershell
node --version
npm.cmd --version
npx.cmd --no-install playwright --version
npm.cmd run test:harness
npm.cmd run test:entrega
npm.cmd run test:entrega -- --evidence --native-html
npm.cmd run test:entrega -- CP-069 --headed
npm.cmd run test:entrega -- --list
```

POSIX: sustituye `npm.cmd`/`npx.cmd` por `npm`/`npx`. `test:e2e` y `test:e2e:oficial` seleccionan los mismos dos casos que `test:entrega`. Se puede seleccionar uno por ID o mediante `--grep CP-NNN`; no se aceptan expresiones regulares arbitrarias.

El alcance de Playwright para la entrega contiene únicamente **CP-023-01** y **CP-069-01**. No hay demos ni una suite ampliada. Este recorte no cambia la suite de Karate ni sus resultados.

| Variante | Verificación | Riesgo |
|---|---|---|
| CP-023-01 | El IVA visible en checkout coincide con el impuesto cotizado sobre $10.000 sin cupón. | R5/R7/R8: asociación documental; no es cobertura directa. |
| CP-069-01 | El checkout muestra $5.000 de despacho a Santiago sobre un carro de $45.990 sin cupón. | R2: cobertura directa del importe mostrado. |

Ninguna variante confirma la compra. El manifiesto `oficial-manifest.json` identifica los dos escenarios; los reportes y los IDs históricos se conservan sin cambios.

## Propiedad, efectos y limpieza

Antes de cualquier reset, el helper central exige `QA_V137_LOCAL_RUNNER=1`, `CP029_ISOLATED_BACKEND=1`, clave de fixture no vacía y API_URL/VITE_API_URL idénticas con forma exacta `http://127.0.0.1:<puerto>/api`. Las marcas **no prueban propiedad**: hace GET sin redirecciones a `/__qa_v137/context`, con `x-qa-fixture`, y exige HTTP 200 con `{isolated:true}` antes del POST reset. El endpoint solo existe en el wrapper descartable, no en producción. Sin configuración válida no se hace HTTP; sin handshake válido no se hace POST.
Las variantes preparan sus datos únicamente en la copia aislada. Un recurso solo se declara limpio cuando su hijo terminó y el directorio temporal realmente desapareció. Arranques fallidos e interrupciones también pasan por ese cierre; una falla de limpieza es bloqueo, no éxito.

## Resultado y evidencia

Salida `0`: ejecución seleccionada completa sin fallos o listado válido; `1`: fallos de aserciones; `2`: bloqueo técnico, dependencias/navegador/conectividad no disponibles, preparación inválida, interrupción, inputs cambiados o limpieza incompleta. Los diagnósticos tipados `tooling-browser` y `tooling-connectivity` se propagan al estado agregado `tooling-failed`, no a un incumplimiento de negocio. Si falta Playwright o Vite, las versiones ausentes quedan `null` y se conservan reporte saneado, metadatos con salida `2` y resultado real de limpieza; no se instala nada automáticamente. `--list` descubre las dos variantes de entrega y ejecuta 0: **no es un PASS de negocio**.
Cada corrida crea una carpeta nueva ignorada por Git en `playwright-report/oficial/<UTC>-<UUID>/`. Abre `index.html` localmente; es un resumen saneado, **no HTML nativo Playwright**. `results.json` conserva CP/variante/nivel/archivo/estado y diagnóstico tipado, sin cuerpos, secretos, pasos ni errores crudos. `sources.json` mantiene sus campos anteriores; `cleanup.json` informa cierre verificable.
`metadata.json.provenance` añade schemaVersion 1 con commit/dirty de ambos Git, inputs relativos (src/tests/config/index.html/lockfiles) y `inputFingerprintSha256` canónico. Conserva los campos previos para lectores existentes. No se atribuye aprobación ni publicación de los reportes.
La ejecución por defecto no guarda grabaciones ni capturas. En la campaña local completa, `--evidence` conserva un PNG y un WebM por fallo de aserción válido y los enlaza en el HTML saneado. Si falta un adjunto, el reporte indica cuál sin alterar el resultado de la prueba.

`--native-html` solo se acepta junto con `--evidence`. Genera también el HTML nativo de Playwright en la misma ejecución, con trazas desactivadas. Solo se conserva tras verificar ejecución, integridad de insumos y limpieza. Abre el directorio `playwright-report/nativo-local/<corrida>/` con `npx.cmd --no-install playwright show-report <directorio>`. Es **solo para revisión local**: puede incluir detalles técnicos de los pasos. No lo subas ni lo copies al paquete compartido; para entregar, conserva el HTML saneado y su carpeta `evidence/`.

Referencia: matriz v1.37, SHA-256 `a2198300624d06f5043a0b256873cc00f0d5140a927310d00436dd607f4a84f8`. No se distribuye ni se modifica el Excel privado. Los reportes de corridas anteriores no representan el alcance ejecutable actual.
