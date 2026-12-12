/*
 * CAPA 1 de la arquitectura de automatizacion: configuracion y ambiente.
 * CAPA 6: ejecucion y reporte.
 *
 * Este archivo es el unico lugar donde aparece una URL base o una decision
 * sobre como se ejecuta la suite. Ningun test lo repite.
 */
import { defineConfig, devices } from '@playwright/test';
import localRunner from './local-v137.cjs';
import localEvidence from './local-evidence.cjs';
import localNativeHtml from './local-native-html.cjs';

const FRONTEND = process.env.BASE_URL || 'http://localhost:5173';
const OFFICIAL = process.env.QA_V137_OFFICIAL === '1';
const { OFFICIAL_FILES } = localRunner;
const MANAGED_LOCAL = process.env.QA_V137_LOCAL_RUNNER === '1';
const LOCAL_PORT = MANAGED_LOCAL && /^http:\/\/127\.0\.0\.1:(\d{1,5})$/.exec(FRONTEND)?.[1];
if (MANAGED_LOCAL && !LOCAL_PORT) throw new Error('El ejecutor local requiere BASE_URL IPv4 loopback con puerto.');
const EVIDENCE = localEvidence.evidenceEnabled(process.env);
const NATIVE_HTML = localNativeHtml.nativeHtmlReporter(process.env, EVIDENCE);

export default defineConfig({
  testDir: '.',
  testMatch: OFFICIAL_FILES,
  grep: OFFICIAL ? new RegExp(process.env.QA_V137_OFFICIAL_GREP) : undefined,
  outputDir: OFFICIAL ? process.env.QA_V137_ARTIFACT_DIR : undefined,
  timeout: 30_000,
  expect: { timeout: 5_000 },

  /*
   * workers: 1 NO es un descuido, es el techo de escalabilidad de esta
   * solucion, puesto por escrito.
   *
   * La estrategia de datos de este proyecto es "resetear el mundo": el backend
   * comparte un data.json y cada prueba llama a POST /api/test/reset. Mientras
   * el estado sea compartido, dos pruebas en paralelo se pisarian entre si.
   * Es el mismo motivo por el que el backend corre jest con --runInBand.
   *
   * El dia que la suite tarde demasiado, esto NO se arregla con una maquina
   * mas grande ni con un framework mas rapido: se arregla en la capa 2,
   * cambiando la estrategia de datos para que cada prueba cree lo suyo.
   */
  workers: 1,
  fullyParallel: false,

  // En CI, fallar si alguien dejo un test.only olvidado.
  forbidOnly: OFFICIAL || !!process.env.CI,
  retries: 0,   // a proposito: queremos VER la intermitencia, no esconderla

  reporter: OFFICIAL ? [['./oficial-reporter.cjs'], ...(NATIVE_HTML ? [NATIVE_HTML] : [])]
    : [['list'], ['html', { outputFolder: '../../playwright-report/docente', open: 'never' }]],

  use: {
    baseURL: FRONTEND,
    launchOptions: MANAGED_LOCAL ? {
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    } : undefined,
    // Evidencia automatica cuando algo falla: es lo que hace que un fallo
    // se diagnostique sin volver a reproducirlo a mano.
    trace: OFFICIAL ? 'off' : 'retain-on-failure',
    screenshot: OFFICIAL && !EVIDENCE ? 'off' : 'only-on-failure',
    video: EVIDENCE ? { mode: 'retain-on-failure', size: { width: 960, height: 540 } } : OFFICIAL ? 'off' : 'retain-on-failure',
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],

  /*
   * Levanta el frontend solo si no esta corriendo ya.
   * El BACKEND hay que levantarlo aparte (npm run dev en el otro repositorio):
   * si no esta, el beforeEach falla con un mensaje claro desde fixtures.js.
   */
  webServer: MANAGED_LOCAL ? undefined : {
    command: MANAGED_LOCAL ? `npm run dev -- --host 127.0.0.1 --port ${LOCAL_PORT} --strictPort` : 'npm run dev',
    url: FRONTEND,
    reuseExistingServer: !MANAGED_LOCAL,
    timeout: 60_000,
  },
});
