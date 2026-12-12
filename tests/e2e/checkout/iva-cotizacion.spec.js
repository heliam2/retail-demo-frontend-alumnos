import { PaginaCarro } from "../support/paginas/PaginaCarro.js";
import { PaginaCheckout } from "../support/paginas/PaginaCheckout.js";
import {
  agregarAlCarro, autenticar, expect, iniciarSesionPreparada, pesos, prepararProducto, PRODUCTOS, test,
} from "../support/fixture.js";

test("CP-023: IVA de la cotización coincide con el porcentaje visible en checkout", async ({ page, request }, testInfo) => {
  const product = PRODUCTOS.sandalias;
  const price = 10_000;
  const session = await autenticar(request);
  expect(await prepararProducto(request, product, { price })).toMatchObject({ price });
  await agregarAlCarro(request, session.token, product);
  await iniciarSesionPreparada(page, session);

  const cart = new PaginaCarro(page);
  await cart.abrir();
  await cart.irACheckout.click();

  const checkout = new PaginaCheckout(page);
  const response = await checkout.cotizar();
  expect(response.status()).toBe(200);
  const quote = await response.json();
  expect(quote).toMatchObject({ subtotal: price, discount: 0 });
  expect(Number.isSafeInteger(quote.tax) && quote.tax >= 0).toBe(true);

  await expect(checkout.ivaLabel).toBeVisible();
  const shownRate = Number((await checkout.ivaLabel.innerText()).match(checkout.ivaPattern)?.[1]);
  expect(shownRate).toBeGreaterThanOrEqual(0);
  expect(shownRate).toBeLessThanOrEqual(100);
  await expect(checkout.ivaAmount).toHaveText(pesos(quote.tax));

  const taxableBase = quote.subtotal - quote.discount;
  testInfo.annotations.push({
    type: 'vat-comparison', description: JSON.stringify({ taxableBase, shownRate, quotedTax: quote.tax }),
  });
  expect(quote.tax, `IVA cotizado por el backend vs. porcentaje visible (${shownRate} %)`)
    .toBe(Math.round(taxableBase * shownRate / 100));
});
