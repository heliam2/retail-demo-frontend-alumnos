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
npm.cmd run test:e2e
npm.cmd run test:e2e:oficial -- CP-029 --headed
npm.cmd run test:e2e:oficial -- --list
```

POSIX: sustituye `npm.cmd`/`npx.cmd` por `npm`/`npx`. `test:e2e` y `test:e2e:oficial` son alias del mismo runner oficial. Selección: CP existentes, `--grep CP-NNN`, `--headed` y `--list`; no regex arbitraria ni flags para aceptar cero pruebas.
No inicies servicios manualmente. El runner copia solo src del backend, crea datos sintéticos y puertos IPv4 loopback propios e inicia frontend con `envFile:false` y API explícita. La selección oficial contiene **34 variantes de 30 CP** en ocho dominios, no las demos.

## Propiedad, efectos y limpieza

Antes de cualquier reset, el helper central exige `QA_V137_LOCAL_RUNNER=1`, `CP029_ISOLATED_BACKEND=1`, clave de fixture no vacía y API_URL/VITE_API_URL idénticas con forma exacta `http://127.0.0.1:<puerto>/api`. Las marcas **no prueban propiedad**: hace GET sin redirecciones a `/__qa_v137/context`, con `x-qa-fixture`, y exige HTTP 200 con `{isolated:true}` antes del POST reset. El endpoint solo existe en el wrapper descartable, no en producción. Sin configuración válida no se hace HTTP; sin handshake válido no se hace POST.
Dominio y demos usan ese mismo reset. Algunas pruebas crean compras o alteran catálogo únicamente en la copia. Un recurso solo se declara limpio cuando su hijo terminó y el directorio temporal realmente desapareció. Arranques fallidos e interrupciones también pasan por ese cierre; una falla de limpieza es bloqueo, no éxito.

## Resultado y evidencia

Salida `0`: ejecución seleccionada completa sin fallos o listado válido; `1`: fallos de aserciones; `2`: bloqueo técnico, dependencias/navegador/conectividad no disponibles, preparación inválida, interrupción, inputs cambiados o limpieza incompleta. Los diagnósticos tipados `tooling-browser` y `tooling-connectivity` se propagan al estado agregado `tooling-failed`, no a un incumplimiento de negocio. Si falta Playwright o Vite, las versiones ausentes quedan `null` y se conservan reporte saneado, metadatos con salida `2` y resultado real de limpieza; no se instala nada automáticamente. `--list` descubre 34 y ejecuta 0: **no es un PASS de negocio**.
Cada corrida crea una carpeta nueva ignorada por Git en `playwright-report/oficial/<UTC>-<UUID>/`. Abre `index.html` localmente; es un resumen saneado, **no HTML nativo Playwright**. `results.json` conserva CP/variante/nivel/archivo/estado y diagnóstico tipado, sin cuerpos, secretos, pasos ni errores crudos. `sources.json` mantiene sus campos anteriores; `cleanup.json` informa cierre verificable.
`metadata.json.provenance` añade schemaVersion 1 con commit/dirty de ambos Git, inputs relativos (src/tests/config/index.html/lockfiles) y `inputFingerprintSha256` canónico. Conserva los campos previos para lectores existentes. No se atribuye aprobación ni publicación de los reportes.
No se conservan grabaciones oficiales ni capturas; CP-061 sigue pendiente de revisión manual, aunque su paso de captura pase. CP-037/038 usan una respuesta HTTP 500 doblada, por lo que son integración UI parcial. CP-048 prueba texto inerte, no seguridad XSS completa.

Snapshot local del 9 de diciembre: 34 variantes ejecutadas, 15 PASS/19 FAIL, salida `1`; controles del harness: 25/25, listado: 34 descubiertas y 0 ejecutadas; build correcto. Los importes con IVA 19 % se conservan frente al ejercicio backend con IVA 21 %; un fallo no se elimina ni se cambia a aprobado. Los 19 fallos tienen diagnóstico saneado `assertion`; requieren investigar criterio, aplicación y localizador. Un problema de herramientas no demuestra un defecto de negocio.

Referencia: matriz v1.37, **74 IDs**, SHA-256 `a2198300624d06f5043a0b256873cc00f0d5140a927310d00436dd607f4a84f8`. No se distribuye el Excel privado ni se requiere el repositorio del curso.

Inventario global: **63 IDs con automatización**, seis sin implementar (CP-056/057/059/062/063/071), CP-061 manual y cuatro excluidos (CP-008/009/045/074). Hay 59 implementaciones completas respecto del inventario y cuatro parciales: CP-023/037/038/048. La selección y el resultado no equivalen a aprobación.

Snapshot local del 9 de diciembre de 2026: 30 IDs automatizados sin fallos observados, 32 con al menos un fallo y 1 parcial con subprueba verde. CP-061 requiere revisión humana y no se cuenta como aprobación automatizada.

## Trazabilidad portable de frontend

Archivo relativo a `tests/e2e/`; identidades exactas congeladas en `oficial-manifest.json`. Los conteos son de variantes, no aceptación integral del CP.

| CP | Criterio implementado | Nivel real | Fuente | Snapshot |
|---|---|---|---|---|
| CP-001 | Registrar un cliente con datos válidos | e2e | `cuenta/cuenta.spec.js` | 1 PASS / 0 FAIL |
| CP-010 | Visualizar catálogo de productos | e2e | `catalogo/catalogo.spec.js` | 1 PASS / 0 FAIL |
| CP-011 | Buscar productos por coincidencia parcial sin distinguir mayúsculas | e2e | `catalogo/catalogo.spec.js` | 0 PASS / 2 FAIL |
| CP-012 | Mostrar mensaje cuando la búsqueda no obtiene resultados | e2e | `catalogo/catalogo.spec.js` | 0 PASS / 1 FAIL |
| CP-013 | Clasificar disponibilidad según unidades de stock | e2e | `catalogo/catalogo.spec.js` | 0 PASS / 1 FAIL |
| CP-014 | Visualizar información del detalle de producto | e2e | `catalogo/catalogo.spec.js` | 0 PASS / 1 FAIL |
| CP-015 | Agregar producto disponible al carro | e2e | `carro/carro.spec.js` | 1 PASS / 0 FAIL |
| CP-020 | Eliminar producto del carro | e2e | `carro/carro.spec.js` | 0 PASS / 1 FAIL |
| CP-021 | Conservar carro entre sesiones | e2e | `carro/carro.spec.js` | 1 PASS / 0 FAIL |
| CP-028 | Aplicar redondeo half-up en descuento e IVA | e2e | `carro/carro.spec.js` | 0 PASS / 1 FAIL |
| CP-029 | Confirmar compra correctamente | e2e | `checkout/cp-029-compra.spec.js` | 0 PASS / 2 FAIL |
| CP-031 | Consultar historial propio ordenado por fecha | e2e | `pedidos/pedidos.spec.js` | 0 PASS / 1 FAIL |
| CP-032 | Consultar detalle de pedido propio | e2e | `pedidos/pedidos.spec.js` | 1 PASS / 0 FAIL |
| CP-034 | Acceder al detalle desde confirmación de compra | e2e | `pedidos/pedidos.spec.js` | 0 PASS / 1 FAIL |
| CP-035 | Agregar producto a favoritos | e2e | `favoritos/favoritos.spec.js` | 1 PASS / 0 FAIL |
| CP-036 | Quitar producto de favoritos | e2e | `favoritos/favoritos.spec.js` | 1 PASS / 0 FAIL |
| CP-037 | Revertir indicador si falla el alta de favorito | ui-integration-mocked | `favoritos/favoritos.spec.js` | 0 PASS / 1 FAIL; parcial |
| CP-038 | Revertir indicador si falla la eliminación de favorito | ui-integration-mocked | `favoritos/favoritos.spec.js` | 0 PASS / 1 FAIL; parcial |
| CP-039 | Pasar producto favorito al carro | e2e | `favoritos/favoritos.spec.js` | 1 PASS / 0 FAIL |
| CP-040 | Visualizar reseñas y promedio de producto | e2e | `resenas/resenas.spec.js` | 1 PASS / 0 FAIL |
| CP-041 | Publicar reseña válida de producto comprado | e2e | `resenas/resenas.spec.js` | 1 PASS / 0 FAIL |
| CP-046 | Ocultar opción de eliminar reseña ajena | e2e | `resenas/resenas.spec.js` | 0 PASS / 1 FAIL |
| CP-047 | Impedir que visitante publique reseña | e2e | `resenas/resenas.spec.js` | 1 PASS / 0 FAIL |
| CP-048 | Mostrar etiquetas y código de comentarios como texto | e2e | `resenas/resenas.spec.js` | 1 PASS / 0 FAIL; parcial |
| CP-049 | Actualizar datos personales válidos | e2e | `cuenta/cuenta.spec.js` | 1 PASS / 0 FAIL |
| CP-055 | Crear dirección con calle, comuna y región obligatorias | e2e | `cuenta/cuenta.spec.js` | 1 PASS / 0 FAIL |
| CP-058 | Mostrar precios vigentes y recalcular checkout | e2e | `carro/carro.spec.js` | 0 PASS / 1 FAIL |
| CP-061 | Visualizar interfaz responsive desde 320 CSS px | manual-capture | `viewport/viewport.spec.js` | Captura técnica; revisión manual pendiente |
| CP-066 | Mostrar aviso diez segundos antes del vencimiento | e2e | `cuenta/cuenta.spec.js` | 0 PASS / 1 FAIL |
| CP-070 | Informar plazo de entrega de 15 días para Chile | e2e | `catalogo/catalogo.spec.js` | 0 PASS / 3 FAIL |

## Ejemplos docentes y depuración separada

```powershell
npm.cmd run test:e2e:demo
npm.cmd run test:e2e:ui
node tests/e2e/local-v137.cjs ../retail-demo-backend-alumnos catalogo
```

La demo usa el modo existente de ruta backend + selector, no un modo nuevo. Los ejemplos están en [demo-clase11](e2e/demo-clase11/README.md); [CP-029](e2e/CP-029.md) conserva su alcance y límites. No usar Playwright directo para resetear un servidor manual.
Los reportes docentes pueden contener autenticación: `playwright-report/docente` y `test-results` no se publican ni se comparten sin saneamiento y revisión. El wrapper oficial evita esa captura. Detener UI cierra sus servicios; nunca apuntar certificación/producción ni datos compartidos.
El push a `dev/qa-retail-team-tests` no valida automáticamente esta suite con CI; los controles se corren localmente. No se cambiaron despliegues ni se requiere PR para esta publicación acordada.
