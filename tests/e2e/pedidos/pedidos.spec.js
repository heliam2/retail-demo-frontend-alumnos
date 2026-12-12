import { PaginaConfirmacion } from "../support/paginas/PaginaConfirmacion.js";
import { PaginaPedidos } from "../support/paginas/PaginaPedidos.js";
import {
  autenticar, comprar, DATOS, expect, iniciarSesionPreparada, pesos, prepararProducto, PRODUCTOS, rutas, test,
} from "../support/fixture.js";
import { Encabezado } from "../support/paginas.js";

test("CP-034: Acceder al detalle desde confirmación de compra — la confirmación ofrece enlace directo al detalle del pedido comprado", async ({ page, request }) => {
  const sesion = await autenticar(request);
  const pedido = await comprar(request, sesion.token, PRODUCTOS.sandalias);
  await iniciarSesionPreparada(page, sesion);
  await page.goto(rutas.pedido(pedido.id));
  const confirmacion = new PaginaConfirmacion(page);
  await expect(confirmacion.confirmacion).toContainText(`Pedido #${pedido.id}`);
  await expect(confirmacion.enlaceDetalle(pedido.id)).toBeVisible();
  await confirmacion.enlaceDetalle(pedido.id).click();
  await expect(page).toHaveURL((url) => url.pathname === rutas.pedido(pedido.id));
});

test("CP-032: Consultar detalle de pedido propio — el detalle desde Mis pedidos conserva nombre y precio unitario de la compra", async ({ page, request }) => {
  const sesion = await autenticar(request);
  const producto = PRODUCTOS.sandalias;
  const pedido = await comprar(request, sesion.token, producto);
  const cambios = { name: DATOS.nombreProductoActualizado, price: DATOS.precioCheckout };
  expect(await prepararProducto(request, producto, cambios)).toMatchObject(cambios);

  await iniciarSesionPreparada(page, sesion);
  await new Encabezado(page).abrirPedidos();
  await new PaginaPedidos(page).enlace(pedido.id).click();
  const detalle = new PaginaConfirmacion(page);
  await expect(detalle.confirmacion).toContainText(`Pedido #${pedido.id}`);
  const item = detalle.item(producto);
  await expect(item.getByRole('heading', { name: `1 x ${producto.nombre}`, exact: true })).toBeVisible();
  await expect(item.getByText(`Unitario: ${pesos(producto.precio)}`, { exact: true })).toBeVisible();
});
