import { PaginaCarro } from "../support/paginas/PaginaCarro.js";
import { PaginaCheckout } from "../support/paginas/PaginaCheckout.js";
import { agregarAlCarro, autenticar, expect, iniciarSesionPreparada, pesos, PRODUCTOS, test } from "../support/fixture.js";

test("CP-069: Checkout muestra el cargo de despacho para Santiago", async ({ page, request }, testInfo) => {
  const product = PRODUCTOS.zapatillas;
  const expected = 5_000; // CP-069: shipping outside the Valparaíso region.
  const session = await autenticar(request);
  await agregarAlCarro(request, session.token, product);
  await iniciarSesionPreparada(page, session);

  const cart = new PaginaCarro(page);
  await cart.abrir();
  await cart.irACheckout.click();

  const checkout = new PaginaCheckout(page);
  await checkout.region.selectOption('Región Metropolitana');
  await checkout.comuna.selectOption('Santiago');
  await expect(checkout.region).toHaveValue('Región Metropolitana');
  await expect(checkout.comuna).toHaveValue('Santiago');
  const response = await checkout.cotizar();
  expect(response.status()).toBe(200);
  const quote = await response.json();
  expect(quote).toMatchObject({ subtotal: product.precio, discount: 0 });
  expect(Number.isSafeInteger(quote.shipping) && quote.shipping >= 0).toBe(true);

  await expect(checkout.envio).toBeVisible();
  const label = (await checkout.envio.innerText()).trim();
  expect(label).toMatch(/^(?:Gratis|\$\s*\d+(?:\.\d{3})*)$/i);
  const displayed = /^gratis$/i.test(label) ? 0 : Number(label.replace(/[^\d]/g, ''));
  testInfo.annotations.push({ type: 'shipping-comparison', description: JSON.stringify({
    destination: 'Santiago', subtotal: quote.subtotal, expected, displayed, quoted: quote.shipping,
  }) });
  await expect(checkout.envio, 'El despacho a Santiago no debe mostrarse gratis').toHaveText(pesos(expected));
});
