import { PaginaProducto } from "../support/paginas/PaginaProducto.js";
import {
  autenticar, comprar, DATOS, expect, iniciarSesionPreparada, PRODUCTOS, publicarResena,
  registrar, test,
} from "../support/fixture.js";

const producto = PRODUCTOS.sandalias;

async function dosResenas(request) {
  const sesion = await autenticar(request);
  const segundo = await registrar(request, DATOS.segundoCliente);
  await comprar(request, sesion.token, producto);
  await comprar(request, segundo.token, producto);
  const propia = await publicarResena(request, sesion.token, producto, DATOS.resenas[0]);
  const otra = await publicarResena(request, segundo.token, producto, DATOS.resenas[1]);
  return { sesion, propia, otra };
}

test("CP-040: Visualizar reseñas y promedio de producto — visualiza las dos reseñas y el promedio de calificaciones del producto", async ({ page, request }) => {
  const { propia, otra } = await dosResenas(request);
  const pantalla = new PaginaProducto(page);
  await pantalla.abrir(producto.id);
  const primera = pantalla.resena(propia.id);
  const segunda = pantalla.resena(otra.id);
  await expect(primera).toBeVisible();
  await expect(primera).toContainText(DATOS.resenas[0].comment);
  await expect(primera).toContainText('2/5');
  await expect(segunda).toBeVisible();
  await expect(segunda).toContainText(DATOS.resenas[1].comment);
  await expect(segunda).toContainText('5/5');
  await expect(pantalla.promedio).toBeVisible();
  await expect(pantalla.promedio).toContainText('3.5 / 5 (2)');
});

for (const quitar of [true, false]) {
  const id = quitar ? "CP-045: Eliminar reseña propia" : "CP-046: Ocultar opción de eliminar reseña ajena";
  test(`${id} — ${quitar ? 'eliminar reseña propia actualiza lista y promedio' : 'la opción Eliminar corresponde solo a la autoría propia'}`, async ({ page, request }) => {
    const { sesion, propia, otra } = await dosResenas(request);
    await iniciarSesionPreparada(page, sesion);
    const pantalla = new PaginaProducto(page);
    await pantalla.abrir(producto.id);
    await expect(pantalla.resena(propia.id)).toBeVisible();
    await expect(pantalla.resena(otra.id)).toBeVisible();
    if (!quitar) {
      await expect(pantalla.quitarResena(otra.id)).toHaveCount(0);
      await expect(pantalla.quitarResena(propia.id)).toBeVisible();
      return;
    }
    await expect(pantalla.promedio).toContainText('3.5 / 5 (2)');
    await expect(pantalla.quitarResena(propia.id)).toBeVisible();
    await pantalla.quitarResena(propia.id).click();
    await expect(pantalla.resena(propia.id)).toHaveCount(0);
    await expect(pantalla.resena(otra.id)).toBeVisible();
    await expect(pantalla.promedio).toContainText('5.0 / 5 (1)');
  });
}

test("CP-048: Mostrar etiquetas y código de comentarios como texto — una etiqueta inerte de un comentario se muestra como texto, no como nodo", async ({ page, request }) => {
  const sesion = await autenticar(request);
  await comprar(request, sesion.token, producto);
  const resena = await publicarResena(request, sesion.token, producto, {
    ...DATOS.resenas[0], comment: DATOS.comentarioInerte,
  });
  const pantalla = new PaginaProducto(page);
  await pantalla.abrir(producto.id);
  await expect(pantalla.resena(resena.id)).toContainText(DATOS.comentarioInerte);
  await expect(pantalla.resena(resena.id).locator('em')).toHaveCount(0);
});
