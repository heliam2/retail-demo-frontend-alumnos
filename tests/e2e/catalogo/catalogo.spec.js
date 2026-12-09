import { PaginaProducto } from "../support/paginas/PaginaProducto.js";
import {
  api, autenticar, comprar, DATOS, expect, paths, prepararProducto, PRODUCTOS, publicarResena, rutas, test,
} from "../support/fixture.js";
import { Catalogo, Encabezado } from "../support/paginas.js";

const producto = PRODUCTOS.sandalias;

test("CP-010: Visualizar catálogo de productos — la página principal muestra productos, precios CLP y disponibilidad", async ({ page }) => {
  const catalogo = new Catalogo(page);
  await page.goto(rutas.inicio);
  await expect(catalogo.destacados.getByText(PRODUCTOS.zapatillas.nombre)).toBeVisible();
  await expect(catalogo.precio(PRODUCTOS.zapatillas)).toHaveText('$45.990');
  await expect(catalogo.stock(PRODUCTOS.zapatillas)).toHaveText('Disponible');
  await expect(catalogo.tarjeta(producto)).toContainText(producto.nombre);
  await expect(catalogo.precio(producto)).toHaveText('$18.990');
  await expect(catalogo.stock(producto)).toHaveText('Disponible');
});

for (const consulta of DATOS.busquedas) {
  test(`CP-011: Buscar productos por coincidencia parcial sin distinguir mayúsculas — encuentra coincidencias parciales sin importar mayúsculas (${consulta})`, async ({ page }) => {
    const catalogo = new Catalogo(page);
    await catalogo.abrirCalzado();
    await expect(catalogo.tarjeta(PRODUCTOS.zapatillas)).toBeVisible();
    await new Encabezado(page).buscar(consulta);
    await expect(catalogo.resultados).toBeVisible();
    await expect(catalogo.tarjeta(producto)).toContainText(producto.nombre);
    await expect(catalogo.tarjeta(PRODUCTOS.zapatillas)).toHaveCount(0);
  });
}

test("CP-012: Mostrar mensaje cuando la búsqueda no obtiene resultados — muestra que la búsqueda no tiene resultados y deja seguir navegando", async ({ page }) => {
  const catalogo = new Catalogo(page);
  await catalogo.abrirCalzado();
  await expect(catalogo.tarjeta(producto)).toBeVisible();
  await new Encabezado(page).buscar(DATOS.sinCoincidencias);
  await expect.soft(catalogo.sinResultados).toBeVisible();
  await expect.soft(catalogo.sinResultados).toContainText(/no (se encontraron|hay).{0,20}productos|sin resultados/i);
  await expect.soft(catalogo.tarjeta(producto)).toHaveCount(0);
  await catalogo.recuperarNavegacion.click();
  await expect(catalogo.destacados).toBeVisible();
  await expect(catalogo.tarjeta(producto)).toBeVisible();
});

test("CP-013: Clasificar disponibilidad según unidades de stock — distingue stock online 0, 1, 5 y 6 de la disponibilidad física", async ({ page, request }) => {
  for (const { producto, cantidad } of DATOS.stock) {
    const actualizado = await prepararProducto(request, producto, { stock: cantidad });
    expect(actualizado.stock).toBe(cantidad);
  }
  const tiendaConStock = await api(request, paths.stockTiendas(producto.id));
  expect(tiendaConStock.some((tienda) => tienda.qty > 0)).toBe(true);

  const catalogo = new Catalogo(page);
  await catalogo.abrirCalzado();
  for (const { producto, cantidad, esperado } of DATOS.stock) {
    await expect.soft(catalogo.stock(producto), `stock online = ${cantidad}`).toHaveText(esperado);
  }
});

test("CP-014: Visualizar información del detalle de producto — el detalle muestra datos, stock online, reseñas y despacho sin disponibilidad física", async ({ page, request }) => {
  const { token } = await autenticar(request);
  await comprar(request, token, producto);
  const resena = await publicarResena(request, token, producto, DATOS.resenas[1]);
  const detalle = new PaginaProducto(page);
  await detalle.abrir(producto.id);
  await expect(detalle.nombre).toHaveText(producto.nombre);
  await expect(detalle.detalle.getByText(DATOS.descripcion)).toBeVisible();
  await expect(detalle.precio).toHaveText('$18.990');
  await expect(detalle.stock).toHaveText('19 disponibles');
  await expect(detalle.resena(resena.id)).toContainText(DATOS.resenas[1].comment);
  await expect(detalle.promedio).toContainText('5.0 / 5 (1)');
  await detalle.cotizarEnvioA(DATOS.despacho[0]);
  await expect(detalle.resultadoDeEnvio()).toBeVisible();
  await expect(detalle.stockEnTienda).toHaveCount(0);
});

for (const comuna of DATOS.despacho) {
  test(`CP-070: Informar plazo de entrega de 15 días para Chile — informa quince días para un despacho dentro de Chile (${comuna})`, async ({ page }) => {
    const pantalla = new PaginaProducto(page);
    await pantalla.abrir(producto.id);
    await pantalla.cotizarEnvioA(comuna);
    await expect(pantalla.resultadoDeEnvio()).toContainText(/\b15\s+d[ií]as\b/i);
  });
}
