import { expect, test as base } from '@playwright/test';
import { API, PRODUCTOS, USUARIOS, resetearSistema, validarDestinoAislado } from "./datos/fixtures.js";

export { expect, PRODUCTOS, USUARIOS };

export const DATOS = {
  registro: { name: 'Cliente QA Matriz', email: 'alta-v137@example.test', password: 'Segura2!' },
  segundoCliente: { name: 'Cliente QA Reseña', email: 'resena-v137@example.test', password: 'Segura3!' },
  direccion: {
    label: 'Casa de pruebas', street: 'Av. Sintética 125', region: 'Región de Valparaíso', city: 'Viña del Mar',
  },
  perfilActualizado: {
    name: 'Cliente QA Perfil', phone: '+56 9 0000 0000', rut: '99.999.999-9', birthDate: '1995-02-20',
  },
  nacimientoVisible: '20 de febrero de 1995',
  nombreProductoActualizado: 'Producto renombrado para QA',
  despacho: ['Providencia', 'La Florida', 'Viña del Mar'],
  busquedas: ['sandalias sPoRt', 'SANDALIAS SPORT'],
  sinCoincidencias: 'referencia-e2e-inexistente-v137',
  cantidadCarro: 2,
  agotado: { id: 4, nombre: 'Audifonos Bluetooth ANC' },
  calzado: 'Calzado',
  stock: [
    { producto: PRODUCTOS.sandalias, cantidad: 0, esperado: 'Agotado' },
    { producto: PRODUCTOS.zapatillas, cantidad: 1, esperado: 'Pocas unidades' },
    { producto: { id: 7 }, cantidad: 5, esperado: 'Pocas unidades' },
    { producto: { id: 8 }, cantidad: 6, esperado: 'Disponible' },
  ],
  precioRedondeo: 945,
  precioCheckout: 40200,
  cotizacionCheckout: { inicial: 55648, esperada: 48642, impuesto: 8442 },
  descuentoRedondeo: '$95',
  ivaRedondeo: '$162',
  descripcion: 'Sandalias deportivas con correa ajustable y plantilla anatomica de EVA.',
  resenas: [
    { rating: 2, comment: 'Opinión sintética sobre la talla' },
    { rating: 5, comment: 'Opinión sintética sobre el material' },
  ],
  comentarioInerte: 'Texto con <em>etiqueta</em> & comentario',
  errorFavorito: 'No pudimos actualizar tus favoritos.',
  fechasPedidos: { nuevo: '2035-07-14T12:00:00.000Z', antiguo: '2035-07-11T11:00:00.000Z' },
};

export const rutas = {
  inicio: '/', catalogo: '/catalogo', categoria: (categoria) => `/catalogo/${categoria}`,
  pedidos: '/orders', pedido: (id) => `/pedido/${id}`, carro: '/cart',
  favoritos: '/wishlist', direcciones: '/addresses', perfil: '/perfil', login: '/login',
};

export const paths = {
  login: '/auth/login', registro: '/auth/register', perfil: '/auth/me', carro: '/cart',
  itemCarro: '/cart/items', pedidos: '/orders', cotizacion: '/orders/quote', pago: '/orders/checkout', resenas: '/reviews',
  resenasProducto: (id) => `/reviews/product/${id}`,
  favoritos: '/wishlist', favorito: '/wishlist/items', quitarFavorito: (id) => `/wishlist/items/${id}`,
  producto: (id) => `/products/${id}`, stockTiendas: (id) => `/products/${id}/availability`,
  direcciones: '/addresses',
};

export const pesos = (value) => new Intl.NumberFormat('es-CL', {
  style: 'currency', currency: 'CLP', maximumFractionDigits: 0,
}).format(value);

export function origenLocal(value) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error(`La suite v1.37 exige HTTP en loopback: ${url.origin}`);
  }
  return url.origin;
}

export function validarEntorno(frontendUrl) {
  validarDestinoAislado();
  if (process.env.CP029_ISOLATED_BACKEND !== '1' || !process.env.API_URL || !process.env.VITE_API_URL) {
    throw new Error('Confirma primero la copia local descartable y declara CP029_ISOLATED_BACKEND=1, API_URL y VITE_API_URL.');
  }
  if (new URL(API).href !== new URL(process.env.VITE_API_URL).href) {
    throw new Error('API_URL y VITE_API_URL deben identificar exactamente la misma API aislada.');
  }
  return new Set([origenLocal(API), origenLocal(frontendUrl)]);
}

export async function bloquearSalidas(context, origins) {
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (origins.has(url.origin)) return route.fallback();
    return route.abort();
  });
}

export const test = base.extend({
  local: [async ({ context, request }, use, testInfo) => {
    const origin = new URL(API);
    await bloquearSalidas(context, validarEntorno(testInfo.project.use.baseURL));
    if (origin.pathname !== '/api' || origin.search || origin.hash) {
      throw new Error('API_URL debe apuntar a la raíz /api.');
    }
    await resetearSistema(request);
    await use();
  }, { auto: true }],
});

export async function api(request, path, { method = 'GET', token, data, status = 200 } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const response = await request.fetch(`${API}${path}`, { method, headers, data, maxRedirects: 0 });
  expect(response.status(), `${method} ${path}`).toBe(status);
  return status === 204 ? null : response.json();
}

export async function autenticar(request, cuenta = USUARIOS.cliente) {
  return api(request, paths.login, { method: 'POST', data: cuenta });
}

export async function registrar(request, cuenta) {
  return api(request, paths.registro, { method: 'POST', data: cuenta, status: 201 });
}

export async function iniciarSesionPreparada(page, sesion) {
  await page.goto(rutas.inicio);
  await page.evaluate((sesion) => {
    localStorage.setItem('qa_retail_token', sesion.token);
    localStorage.setItem('qa_retail_user', JSON.stringify(sesion.user));
  }, sesion);
  await page.reload();
}

export async function agregarAlCarro(request, token, producto, quantity = 1) {
  return api(request, paths.itemCarro, { method: 'POST', token, data: { productId: producto.id, quantity }, status: 201 });
}

export async function comprar(request, token, producto, quantity = 1) {
  await agregarAlCarro(request, token, producto, quantity);
  return api(request, paths.pago, { method: 'POST', token, data: {}, status: 201 });
}

export async function agregarFavorito(request, token, producto) {
  return api(request, paths.favorito, { method: 'POST', token, data: { productId: producto.id }, status: 201 });
}

export async function publicarResena(request, token, producto, resena) {
  return api(request, paths.resenas, {
    method: 'POST', token, data: { productId: producto.id, ...resena }, status: 201,
  });
}

async function prepararFixture(request, escenario, data) {
  if (process.env.QA_V137_LOCAL_RUNNER !== '1' || !process.env.QA_V137_FIXTURE_KEY) {
    throw new Error('La preparación de datos sintéticos requiere tests/e2e/local-v137.cjs.');
  }
  const response = await request.post(`${origenLocal(API)}/__qa_v137/${escenario}`, {
    headers: { 'x-qa-fixture': process.env.QA_V137_FIXTURE_KEY },
    data, maxRedirects: 0,
  });
  expect(response.status(), `preparar datos sintéticos: ${escenario}`).toBe(204);
}

export async function prepararProducto(request, producto, changes) {
  await prepararFixture(request, 'catalogue-product', { productId: producto.id, changes });
  return api(request, paths.producto(producto.id));
}

export async function ajustarFechasPedidos(request, fechas) {
  await prepararFixture(request, 'order-dates', fechas);
}

export async function controlarCambioFavorito(page, producto, { quitar = false, falla = false } = {}) {
  const path = quitar ? paths.quitarFavorito(producto.id) : paths.favorito;
  let liberar;
  let capturada = false;
  const barrera = new Promise((resolver) => { liberar = resolver; });
  await page.route(`${API}${path}`, async (route) => {
    const request = route.request();
    const coincide = quitar
      ? request.method() === 'DELETE'
      : request.method() === 'POST' && request.postDataJSON()?.productId === producto.id;
    if (!coincide || capturada) return route.fallback();
    capturada = true;
    await barrera;
    if (falla) return route.fulfill({
      status: 500,
      headers: { 'access-control-allow-origin': request.headers().origin ?? '*' },
      json: { error: DATOS.errorFavorito },
    });
    return route.fallback();
  });
  return { capturada: () => capturada, liberar };
}
