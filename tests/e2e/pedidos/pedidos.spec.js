import { PaginaConfirmacion } from "../support/paginas/PaginaConfirmacion.js";
import { PaginaPedidos } from "../support/paginas/PaginaPedidos.js";
import {
  ajustarFechasPedidos, api, autenticar, comprar, DATOS, expect,
  iniciarSesionPreparada, paths, pesos, prepararProducto, PRODUCTOS, rutas, test,
} from "../support/fixture.js";
import { Encabezado } from "../support/paginas.js";

test("CP-031: Consultar historial propio ordenado por fecha — el historial muestra fecha real y orden más reciente primero aunque no se insertó último", async ({ page, request }) => {
  const sesion = await autenticar(request);
  const insertadoPrimero = await comprar(request, sesion.token, PRODUCTOS.sandalias);
  const insertadoUltimo = await comprar(request, sesion.token, PRODUCTOS.zapatillas);
  await ajustarFechasPedidos(request, {
    [insertadoPrimero.id]: DATOS.fechasPedidos.nuevo,
    [insertadoUltimo.id]: DATOS.fechasPedidos.antiguo,
  });
  const persistidos = await api(request, paths.pedidos, { token: sesion.token });
  expect(persistidos).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: insertadoPrimero.id, createdAt: DATOS.fechasPedidos.nuevo }),
    expect.objectContaining({ id: insertadoUltimo.id, createdAt: DATOS.fechasPedidos.antiguo }),
  ]));
  await iniciarSesionPreparada(page, sesion);
  await new Encabezado(page).abrirPedidos();
  const pedidos = new PaginaPedidos(page);
  await expect.soft(pedidos.titulos()).toHaveText([`Pedido #${insertadoPrimero.id}`, `Pedido #${insertadoUltimo.id}`]);
  for (const [pedido, dia] of [[insertadoPrimero, '14-07-2035'], [insertadoUltimo, '11-07-2035']]) {
    await expect(pedidos.pedido(pedido.id)).toContainText(dia);
    await expect(pedidos.estado(pedido.id)).toHaveText('pagado');
    await expect(pedidos.pedido(pedido.id)).toContainText(`${pesos(pedido.total)} CLP`);
    await expect(pedidos.enlace(pedido.id)).toHaveAttribute('href', rutas.pedido(pedido.id));
  }
  await pedidos.enlace(insertadoPrimero.id).click();
  await expect(new PaginaConfirmacion(page).confirmacion).toContainText(`Pedido #${insertadoPrimero.id}`);
});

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
