import { PaginaCarro } from "../support/paginas/PaginaCarro.js";
import { PaginaProducto } from "../support/paginas/PaginaProducto.js";
import {
  agregarFavorito, autenticar, controlarCambioFavorito, DATOS,
  expect, iniciarSesionPreparada, paths, prepararProducto, PRODUCTOS, test,
} from "../support/fixture.js";
import { Catalogo, Favoritos } from "../support/paginas.js";

const producto = PRODUCTOS.sandalias;
const testigo = PRODUCTOS.zapatillas;
const presionado = 'aria-pressed';

for (const quitar of [false, true]) {
  const id = quitar ? "CP-036: Quitar producto de favoritos" : "CP-035: Agregar producto a favoritos";
  test(`${id} — el corazón cambia antes de la respuesta real y coincide con la lista`, async ({ page, request }) => {
    const sesion = await autenticar(request);
    if (quitar) await agregarFavorito(request, sesion.token, producto);
    await iniciarSesionPreparada(page, sesion);
    const catalogo = new Catalogo(page);
    const favoritos = new Favoritos(page);
    await catalogo.abrirCalzado();
    const corazon = catalogo.corazon(producto);
    await expect(corazon).toHaveAttribute(presionado, String(quitar));

    // Solo retiene momentáneamente la petición, no reemplaza ni su respuesta ni la API.
    const control = await controlarCambioFavorito(page, producto, { quitar });
    try {
      await corazon.click();
      await expect.poll(control.capturada).toBe(true);
      await expect(corazon).toHaveAttribute(presionado, String(!quitar));
      await expect(corazon).toBeDisabled();
    } finally {
      control.liberar();
    }
    await expect(corazon).toBeEnabled();
    await expect(corazon).toHaveAttribute(presionado, String(!quitar));
    await favoritos.abrir();
    if (quitar) {
      await expect(favoritos.vacio).toBeVisible();
      await expect(favoritos.item(producto)).toHaveCount(0);
    } else {
      await expect(favoritos.item(producto)).toContainText(producto.nombre);
    }
  });
}

for (const quitar of [false, true]) {
  const id = quitar ? "CP-038: Revertir indicador si falla la eliminación de favorito" : "CP-037: Revertir indicador si falla el alta de favorito";
  test(`${id} — [integración UI con doble] revierte, informa y permite reintentar tras un 500`, async ({ page, request }) => {
    const sesion = await autenticar(request);
    if (quitar) await agregarFavorito(request, sesion.token, producto);
    await agregarFavorito(request, sesion.token, testigo);
    await iniciarSesionPreparada(page, sesion);
    const catalogo = new Catalogo(page);
    await catalogo.abrirCalzado();
    const corazon = catalogo.corazon(producto);
    const corazonTestigo = catalogo.corazon(testigo);
    await expect(corazon).toHaveAttribute(presionado, String(quitar));
    await expect(corazonTestigo).toHaveAttribute(presionado, 'true');
    const control = await controlarCambioFavorito(page, producto, { quitar, falla: true });
    const cambioFallido = page.waitForResponse((response) => {
      const path = quitar ? paths.quitarFavorito(producto.id) : paths.favorito;
      return new URL(response.url()).pathname.endsWith(path) &&
        response.request().method() === (quitar ? 'DELETE' : 'POST');
    });
    try {
      await corazon.click();
      await expect.poll(control.capturada).toBe(true);
      await expect(corazon).toHaveAttribute(presionado, String(!quitar));
      await expect(corazonTestigo).toHaveAttribute(presionado, 'true');
    } finally {
      control.liberar();
    }
    expect((await cambioFallido).status()).toBe(500);
    await expect(corazon).toHaveAttribute(presionado, String(quitar));
    await expect(corazonTestigo).toHaveAttribute(presionado, 'true');
    const aviso = page.getByRole('alert').or(page.getByText(/no (se pudo|pudimos).{0,40}favorito|error.{0,40}favorito/i));
    await expect.soft(aviso.first()).toBeVisible();

    // El reintento pasa por el backend real; la lista y la otra tarjeta conservan estado.
    await corazon.click();
    await expect(corazon).toBeEnabled();
    await expect(corazon).toHaveAttribute(presionado, String(!quitar));
    await expect(corazonTestigo).toHaveAttribute(presionado, 'true');
    const favoritos = new Favoritos(page);
    await favoritos.abrir();
    await expect(favoritos.item(testigo)).toContainText(testigo.nombre);
    if (quitar) await expect(favoritos.item(producto)).toHaveCount(0);
    else await expect(favoritos.item(producto)).toBeVisible();

    await catalogo.abrirCalzado();
    await catalogo.detalle(producto).click();
    await expect(new PaginaProducto(page).nombre).toHaveText(producto.nombre);
  });
}

test("CP-039: Pasar producto favorito al carro — desde favoritos agrega una unidad en stock sin exceder disponibilidad", async ({ page, request }) => {
  const sesion = await autenticar(request);
  const actualizado = await prepararProducto(request, producto, { stock: 1 });
  expect(actualizado.stock).toBe(1);
  await agregarFavorito(request, sesion.token, producto);
  await agregarFavorito(request, sesion.token, DATOS.agotado);
  await iniciarSesionPreparada(page, sesion);

  const pantalla = new Favoritos(page);
  await pantalla.abrir();
  await expect(pantalla.agregarAlCarro(DATOS.agotado)).toBeDisabled();
  await pantalla.agregarAlCarro(producto).click();
  await expect(pantalla.aviso).toContainText(producto.nombre);
  const carro = new PaginaCarro(page);
  await carro.abrir();
  await expect(carro.cantidad(producto)).toHaveValue('1');

  await pantalla.abrir();
  const resultado = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith(paths.itemCarro) && response.request().method() === 'POST');
  await pantalla.agregarAlCarro(producto).click();
  expect((await resultado).status()).toBe(409);
  await carro.abrir();
  await expect(carro.cantidad(producto)).toHaveValue('1');
  await expect(carro.fila(DATOS.agotado)).toHaveCount(0);
});
