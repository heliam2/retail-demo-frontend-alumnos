import { CUPONES } from "../support/datos/fixtures.js";
import { PaginaCarro } from "../support/paginas/PaginaCarro.js";
import { PaginaCheckout } from "../support/paginas/PaginaCheckout.js";
import { PaginaLogin } from "../support/paginas/PaginaLogin.js";
import { PaginaProducto } from "../support/paginas/PaginaProducto.js";
import {
  agregarAlCarro, autenticar, DATOS, expect, iniciarSesionPreparada, pesos, prepararProducto, PRODUCTOS, test, USUARIOS,
} from "../support/fixture.js";
import { Encabezado } from "../support/paginas.js";

test("CP-015: Agregar producto disponible al carro — agregar dos unidades actualiza la línea del carro y el contador del encabezado", async ({ page, request }) => {
  await iniciarSesionPreparada(page, await autenticar(request));
  const cabecera = new Encabezado(page);
  await expect(cabecera.contador).toHaveCount(0);
  await new PaginaProducto(page).agregarAlCarro(PRODUCTOS.sandalias, DATOS.cantidadCarro);
  await expect(cabecera.contador).toHaveText(String(DATOS.cantidadCarro));
  await cabecera.carro.click();
  const carro = new PaginaCarro(page);
  await expect(carro.fila(PRODUCTOS.sandalias)).toContainText(PRODUCTOS.sandalias.nombre);
  await expect(carro.cantidad(PRODUCTOS.sandalias)).toHaveValue(String(DATOS.cantidadCarro));
});

test("CP-020: Eliminar producto del carro — eliminar un producto retira solo su línea y actualiza el contador", async ({ page, request }) => {
  const sesion = await autenticar(request);
  await agregarAlCarro(request, sesion.token, PRODUCTOS.sandalias, DATOS.cantidadCarro);
  await agregarAlCarro(request, sesion.token, PRODUCTOS.zapatillas);
  await iniciarSesionPreparada(page, sesion);
  const carro = new PaginaCarro(page);
  const cabecera = new Encabezado(page);
  await carro.abrir();
  await expect(carro.fila(PRODUCTOS.sandalias)).toBeVisible();
  await expect(cabecera.contador).toHaveText(String(DATOS.cantidadCarro + 1));
  await carro.quitar(PRODUCTOS.sandalias).click();
  await expect(carro.fila(PRODUCTOS.sandalias)).toHaveCount(0);
  await expect(carro.cantidad(PRODUCTOS.zapatillas)).toHaveValue('1');
  await expect(cabecera.contador).toHaveText('1');
});

test("CP-021: Conservar carro entre sesiones — cerrar sesión y volver a entrar recupera las cantidades del carro", async ({ page, request }) => {
  const sesion = await autenticar(request);
  await agregarAlCarro(request, sesion.token, PRODUCTOS.sandalias, DATOS.cantidadCarro);
  await agregarAlCarro(request, sesion.token, PRODUCTOS.zapatillas);
  await iniciarSesionPreparada(page, sesion);
  const cabecera = new Encabezado(page);
  await expect(cabecera.contador).toHaveText(String(DATOS.cantidadCarro + 1));
  await cabecera.cerrarSesion();
  await expect(cabecera.contador).toHaveCount(0);
  await new PaginaLogin(page).iniciarSesionComo(USUARIOS.cliente);
  await cabecera.carro.click();
  const carro = new PaginaCarro(page);
  await expect(carro.cantidad(PRODUCTOS.sandalias)).toHaveValue(String(DATOS.cantidadCarro));
  await expect(carro.cantidad(PRODUCTOS.zapatillas)).toHaveValue('1');
});

test("CP-028: Aplicar redondeo half-up en descuento e IVA — empates de descuento e IVA redondean hacia arriba a pesos enteros", async ({ page, request }) => {
  const sesion = await autenticar(request);
  const actualizado = await prepararProducto(request, PRODUCTOS.sandalias, { price: DATOS.precioRedondeo });
  expect(actualizado.price).toBe(DATOS.precioRedondeo);
  await agregarAlCarro(request, sesion.token, PRODUCTOS.sandalias);
  await iniciarSesionPreparada(page, sesion);
  const carro = new PaginaCarro(page);
  await carro.abrir();
  await carro.aplicarCupon(CUPONES.valido);
  // 945 × 10% = 94,5 → 95; (945 − 95) × 19% = 161,5 → 162.
  await expect(carro.descuento.getByText(`-${DATOS.descuentoRedondeo}`, { exact: true })).toBeVisible();
  await expect(carro.iva.getByText(DATOS.ivaRedondeo, { exact: true })).toBeVisible();
});

test("CP-058: Mostrar precios vigentes y recalcular checkout — al volver al carro se muestra el precio vigente y el checkout cotiza el nuevo total", async ({ page, request }) => {
  const sesion = await autenticar(request);
  const producto = PRODUCTOS.zapatillas;
  await agregarAlCarro(request, sesion.token, producto);
  await iniciarSesionPreparada(page, sesion);
  const carro = new PaginaCarro(page);
  await carro.abrir();
  await expect(carro.fila(producto).getByText(pesos(producto.precio), { exact: true })).toBeVisible();
  const cambios = { price: DATOS.precioCheckout };
  expect(await prepararProducto(request, producto, cambios)).toMatchObject(cambios);

  await new Encabezado(page).inicio.click();
  await carro.abrir();
  await expect(carro.fila(producto).getByText(pesos(cambios.price), { exact: true })).toBeVisible();
  await expect(carro.fila(producto).getByText(pesos(producto.precio), { exact: true })).toHaveCount(0);
  await carro.irACheckout.click();
  const checkout = new PaginaCheckout(page);
  expect((await checkout.cotizar()).ok()).toBe(true);
  await expect(checkout.total).toHaveText(pesos(DATOS.cotizacionCheckout.esperada));
});
