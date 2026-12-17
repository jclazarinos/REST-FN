import { setupServer } from 'msw/node';

/**
 * Backend falso para los tests (MSW intercepta fetch). Cada test agrega sus respuestas con
 * `servidor.use(http.get(...))`; entre tests se limpian (ver setup.ts).
 */
export const servidor = setupServer();
