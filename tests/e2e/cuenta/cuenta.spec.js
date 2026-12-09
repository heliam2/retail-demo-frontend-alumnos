import { PaginaLogin } from "../support/paginas/PaginaLogin.js";
import { api, autenticar, DATOS, expect, iniciarSesionPreparada, paths, test, USUARIOS } from "../support/fixture.js";
import { Direcciones, Encabezado, Perfil } from "../support/paginas.js";

test("CP-001: Registrar un cliente con datos válidos — un visitante registra una cuenta cliente y puede iniciar otra sesión", async ({ page, request }) => {
  const login = new PaginaLogin(page);
  const cabecera = new Encabezado(page);
  await login.registrar(DATOS.registro);
  await expect(cabecera.usuario).toHaveText(`Hola, ${DATOS.registro.name}`);
  await cabecera.cerrarSesion();
  await login.iniciarSesionComo(DATOS.registro);
  await expect(cabecera.usuario).toHaveText(`Hola, ${DATOS.registro.name}`);

  const sesion = await autenticar(request, DATOS.registro);
  const perfil = await api(request, paths.perfil, { token: sesion.token });
  expect(perfil).toMatchObject({ email: DATOS.registro.email, name: DATOS.registro.name, role: 'customer' });
});

test("CP-055: Crear dirección con calle, comuna y región obligatorias — guardar calle, comuna y región registra una dirección que sigue visible tras recargar", async ({ page, request }) => {
  const sesion = await autenticar(request);
  await iniciarSesionPreparada(page, sesion);
  const pantalla = new Direcciones(page);
  await pantalla.abrir();
  await expect(pantalla.vacia).toBeVisible();
  await pantalla.agregar.click();
  await expect(pantalla.calle).toHaveJSProperty('required', true);
  await expect(pantalla.comuna).toHaveJSProperty('required', true);
  await expect(pantalla.region).toHaveJSProperty('required', true);
  await pantalla.completar(DATOS.direccion);
  await pantalla.guardar.click();
  await expect(pantalla.lista).toContainText(DATOS.direccion.street);
  await page.reload();
  await expect(pantalla.lista).toContainText(DATOS.direccion.street);
  await expect(pantalla.lista).toContainText(DATOS.direccion.city);
  await expect(pantalla.lista).toContainText(DATOS.direccion.region);
  const persistidas = await api(request, paths.direcciones, { token: sesion.token });
  expect(persistidas).toEqual([expect.objectContaining({
    street: DATOS.direccion.street, city: DATOS.direccion.city, region: DATOS.direccion.region,
  })]);
});

test("CP-049: Actualizar datos personales válidos — los datos personales guardados se muestran y persisten al recargar el perfil", async ({ page, request }) => {
  const sesion = await autenticar(request);
  await iniciarSesionPreparada(page, sesion);
  const perfil = new Perfil(page);
  await perfil.abrir();
  await expect(perfil.valor('name')).toHaveText(sesion.user.name);
  await perfil.editar.click();
  await perfil.completar(DATOS.perfilActualizado);
  await perfil.guardar.click();
  await expect(perfil.guardado).toBeVisible();

  const visibles = { ...DATOS.perfilActualizado, birthDate: DATOS.nacimientoVisible };
  for (const [campo, valor] of Object.entries(visibles)) {
    await expect(perfil.valor(campo)).toHaveText(valor);
  }
  await page.reload();
  for (const [campo, valor] of Object.entries(visibles)) {
    await expect(perfil.valor(campo)).toHaveText(valor);
  }
});

test("CP-066: Mostrar aviso diez segundos antes del vencimiento — avisa al entrar a los diez segundos finales de una sesión emitida por la API real", async ({ page }) => {
  await page.clock.install();
  const respuestaLogin = page.waitForResponse((response) => {
    return new URL(response.url()).pathname.endsWith(paths.login) && response.request().method() === 'POST';
  });
  const login = new PaginaLogin(page);
  await login.iniciarSesionComo(USUARIOS.cliente);
  const autenticacion = await respuestaLogin;
  expect(autenticacion.ok()).toBe(true);
  const { token } = await autenticacion.json();
  const { exp, iat } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  expect(exp - iat).toBe(2 * 60 * 60);
  let mensajeDialogo = '';
  page.on('dialog', async (dialogo) => {
    mensajeDialogo = dialogo.message();
    await dialogo.dismiss();
  });
  const textoAdvertencia = /sesi[oó]n.{0,30}(vencer|expir)|(?:vencer|expir).{0,30}sesi[oó]n/i;
  const aviso = page.getByText(textoAdvertencia);
  await page.clock.pauseAt(new Date((exp - 11) * 1000));
  await expect(aviso).toHaveCount(0);
  expect(mensajeDialogo).toBe('');
  await page.clock.runFor(1000);
  await expect.poll(async () => mensajeDialogo || (await aviso.allTextContents()).join(' '))
    .toMatch(/(?=.*sesi[oó]n)(?=.*(?:vencer|expir))(?=.*continuar)/i);
});
