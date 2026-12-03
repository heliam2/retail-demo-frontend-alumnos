import { test, expect } from '@playwright/test';
import { PaginaLogin } from './paginas/PaginaLogin.js';
import { PaginaProducto } from './paginas/PaginaProducto.js';
import { PaginaCarro } from './paginas/PaginaCarro.js';
import { PaginaCheckout } from './paginas/PaginaCheckout.js';
import { PaginaConfirmacion } from './paginas/PaginaConfirmacion.js';
import { PaginaPedidos } from './paginas/PaginaPedidos.js';
import { API, USUARIOS, resetearSistema } from './datos/fixtures.js';
import { COMPRA_CP029, exigirAmbienteLocal } from './datos/cp-029.js';

test('CP-029: confirmar compra crea pedido pagado, descuenta stock y vacia el carro', async ({ page, request }, testInfo) => {
  exigirAmbienteLocal(testInfo.project.use.baseURL);
  const apiOrigin = new URL(API).origin;
  await page.route('**/api/**', async (route) => {
    if (new URL(route.request().url()).origin !== apiOrigin) {
      await route.abort();
      return;
    }
    await route.continue();
  });
  await resetearSistema(request);

  const { producto, cantidad } = COMPRA_CP029;
  const stockAntesResponse = await request.get(`${API}/products/${producto.id}`);
  expect(stockAntesResponse.ok()).toBeTruthy();
  const stockAntes = (await stockAntesResponse.json()).stock;
  expect(stockAntes).toBeGreaterThanOrEqual(cantidad);

  await new PaginaLogin(page).iniciarSesionComo(USUARIOS.cliente);
  await new PaginaProducto(page).agregarAlCarro(producto, cantidad);

  const carro = new PaginaCarro(page);
  await carro.abrir();
  await expect(carro.tabla).toBeVisible();
  await carro.irACheckout.click();

  const checkout = new PaginaCheckout(page);
  const cotizacion = await checkout.cotizar();
  expect(cotizacion.ok()).toBeTruthy();
  const totalCotizado = (await cotizacion.json()).total;
  await expect(checkout.total).toContainText(totalCotizado.toLocaleString('es-CL'));
  await checkout.completar(COMPRA_CP029);

  const compra = await checkout.finalizar();
  expect(compra.status()).toBe(201);
  const pedido = await compra.json();
  expect(pedido.status).toBe('pagado');
  expect(pedido.total).toBe(totalCotizado);
  expect(pedido.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ productId: producto.id, quantity: cantidad }),
  ]));

  const confirmacion = new PaginaConfirmacion(page);
  await expect(confirmacion.confirmacion).toContainText(`Pedido #${pedido.id}`);
  await expect(confirmacion.estado).toHaveText(/pagado/i);
  await expect(confirmacion.total).toContainText(totalCotizado.toLocaleString('es-CL'));

  await confirmacion.verPedidos.click();
  const pedidos = new PaginaPedidos(page);
  await expect(pedidos.pedido(pedido.id)).toBeVisible();
  await expect(pedidos.estado(pedido.id)).toHaveText(/pagado/i);

  await page.goto('/cart');
  await expect(carro.vacio).toBeVisible();
  const stockDespuesResponse = await request.get(`${API}/products/${producto.id}`);
  expect(stockDespuesResponse.ok()).toBeTruthy();
  expect((await stockDespuesResponse.json()).stock).toBe(stockAntes - cantidad);
});
