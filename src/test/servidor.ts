import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

/**
 * Backend falso para los tests (MSW intercepta fetch). Cada test agrega sus respuestas con
 * `servidor.use(http.get(...))`; entre tests se limpian (ver setup.ts).
 * Lo único que ya responde es "hay caja abierta" (RF-24): lo consultan todas las pantallas que abren pedidos.
 */
export const servidor = setupServer(
  http.get('*/api/caja/estado', () => HttpResponse.json({ abierta: true })),
);
