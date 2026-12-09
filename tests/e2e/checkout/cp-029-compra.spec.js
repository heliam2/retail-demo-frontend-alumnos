import { PaginaLogin } from "../support/paginas/PaginaLogin.js";
import { PaginaProducto } from "../support/paginas/PaginaProducto.js";
import { PaginaCarro } from "../support/paginas/PaginaCarro.js";
import { PaginaCheckout } from "../support/paginas/PaginaCheckout.js";
import { PaginaConfirmacion } from "../support/paginas/PaginaConfirmacion.js";
import { PaginaPedidos } from "../support/paginas/PaginaPedidos.js";
import { COMPRA_CP029 } from "../support/datos/cp-029.js";
import { agregarAlCarro, api, autenticar, DATOS, expect, iniciarSesionPreparada, paths, pesos, prepararProducto, rutas, test, USUARIOS } from "../support/fixture.js";

test("CP-029: Confirmar compra correctamente — recalcula tras cotizar, crea pedido pagado, descuenta stock actual y vacía el carro", async ({ page, request }) => {
  const { producto, cantidad } = COMPRA_CP029;

  await new PaginaLogin(page).iniciarSesionComo(USUARIOS.cliente);
  await new PaginaProducto(page).agregarAlCarro(producto, cantidad);

  const carro = new PaginaCarro(page);
  await carro.abrir();
  await expect(carro.tabla).toBeVisible();
  await carro.irACheckout.click();

  const checkout = new PaginaCheckout(page);
  const cotizacion = await checkout.cotizar();
  expect(cotizacion.ok()).toBe(true);
  const totalCotizado = (await cotizacion.json()).total;
  expect(totalCotizado).toBe(DATOS.cotizacionCheckout.inicial);
  await expect(checkout.total).toHaveText(pesos(totalCotizado));
  await checkout.completar(COMPRA_CP029);

  const nuevoStock = cantidad + 1;
  const actualizado = await prepararProducto(request, producto, { price: DATOS.precioCheckout, stock: nuevoStock });
  expect(actualizado).toMatchObject({ price: DATOS.precioCheckout, stock: nuevoStock });
  await expect(checkout.total).toHaveText(pesos(totalCotizado));
  const compra = await checkout.finalizar();
  expect(compra.status()).toBe(201);
  const pedido = await compra.json();
  expect(pedido.status).toBe('pagado');
  expect(pedido).toMatchObject({
    total: DATOS.cotizacionCheckout.esperada,
    tax: DATOS.cotizacionCheckout.impuesto,
    items: [expect.objectContaining({ productId: producto.id, quantity: cantidad, unitPrice: DATOS.precioCheckout })],
  });

  const confirmacion = new PaginaConfirmacion(page);
  await expect(confirmacion.confirmacion).toContainText(`Pedido #${pedido.id}`);
  await expect(confirmacion.estado).toHaveText(/pagado/i);
  await expect(confirmacion.total).toHaveText(pesos(DATOS.cotizacionCheckout.esperada));

  await confirmacion.verPedidos.click();
  const pedidos = new PaginaPedidos(page);
  await expect(pedidos.pedido(pedido.id)).toBeVisible();
  await expect(pedidos.estado(pedido.id)).toHaveText(/pagado/i);

  await page.goto(rutas.carro);
  await expect(carro.vacio).toBeVisible();
  expect((await api(request, paths.producto(producto.id))).stock).toBe(nuevoStock - cantidad);
});

test("CP-029: Confirmar compra correctamente — avisa si el stock baja después de cotizar y conserva el carro sin confirmar la compra", async ({ page, request }) => {
  const { producto, cantidad } = COMPRA_CP029;
  const sesion = await autenticar(request);
  const { token } = sesion;
  await agregarAlCarro(request, token, producto, cantidad);
  await iniciarSesionPreparada(page, sesion);

  const carro = new PaginaCarro(page);
  await carro.abrir();
  await expect(carro.cantidad(producto)).toHaveValue(String(cantidad));
  await carro.irACheckout.click();

  const checkout = new PaginaCheckout(page);
  const cotizacion = await checkout.cotizar();
  expect(cotizacion.ok()).toBe(true);
  await expect(checkout.total).toHaveText(pesos(DATOS.cotizacionCheckout.inicial));
  await checkout.completar(COMPRA_CP029);
  const pedidosAntes = await api(request, paths.pedidos, { token });
  expect(pedidosAntes).toEqual([]);

  const stock = cantidad - 1;
  expect(await prepararProducto(request, producto, { stock })).toMatchObject({ stock });
  const compra = await checkout.finalizar();

  expect(compra.status()).toBe(409);
  await expect(checkout.error).toHaveText(/stock insuficiente/i);
  await expect(new PaginaConfirmacion(page).confirmacion).toHaveCount(0);
  expect(await api(request, paths.pedidos, { token })).toEqual(pedidosAntes);

  await carro.abrir();
  await expect(carro.fila(producto)).toContainText(producto.nombre);
  await expect(carro.cantidad(producto)).toHaveValue(String(cantidad));
});
