import { API, PRODUCTOS } from './fixtures.js';

export const COMPRA_CP029 = {
  producto: PRODUCTOS.sandalias,
  cantidad: 1,
  destinatario: 'Cliente Demo',
  direccion: 'Av. Siempre Viva 123',
  region: 'Región Metropolitana',
  comuna: 'Providencia',
};

export function exigirAmbienteLocal(frontendUrl) {
  if (process.env.CP029_ISOLATED_BACKEND !== '1') {
    throw new Error('CP-029 requiere CP029_ISOLATED_BACKEND=1 tras verificar que el backend usa datos aislados.');
  }
  const browserApi = process.env.VITE_API_URL || 'http://localhost:4000/api';
  if (new URL(browserApi).href !== new URL(API).href) {
    throw new Error(`La API del navegador (${browserApi}) y la del test (${API}) deben coincidir.`);
  }
  for (const value of [API, frontendUrl]) {
    const url = new URL(value);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new Error(`CP-029 solo puede ejecutarse en ambiente local: ${url.origin}`);
    }
  }
}
