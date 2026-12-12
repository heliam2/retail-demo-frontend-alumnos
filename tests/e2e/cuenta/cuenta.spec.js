import { PaginaLogin } from "../support/paginas/PaginaLogin.js";
import { autenticar, DATOS, expect, iniciarSesionPreparada, paths, test, USUARIOS } from "../support/fixture.js";
import { Perfil } from "../support/paginas.js";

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
