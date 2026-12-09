import { PaginaProducto } from "../support/paginas/PaginaProducto.js";
import { expect, PRODUCTOS, test } from "../support/fixture.js";
import { Catalogo } from "../support/paginas.js";

test.use({ viewport: { width: 320, height: 800 } });

test("CP-061: Visualizar interfaz responsive desde 320 CSS px — captura para inspección manual a 320 CSS px sin certificar usabilidad", async ({ page }, testInfo) => {
  const catalogo = new Catalogo(page);
  await catalogo.abrirCalzado();
  await expect(catalogo.tarjeta(PRODUCTOS.sandalias)).toBeVisible();
  expect(await page.evaluate(() => window.innerWidth)).toBe(320);
  await testInfo.attach('catalogo-320', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  await catalogo.detalle(PRODUCTOS.sandalias).click();
  await expect(new PaginaProducto(page).nombre).toHaveText(PRODUCTOS.sandalias.nombre);
  await testInfo.attach('detalle-320', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
});
