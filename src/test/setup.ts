import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { cerrarSesion } from '@/auth/sesion';
import { servidor } from './servidor';

// 'error': una petición sin respuesta definida rompe el test (nunca sale a la red real).
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  servidor.resetHandlers();
  cleanup();
  // La sesión vive en un módulo (memoria) y en localStorage: se limpia para que no pase de un test a otro.
  cerrarSesion();
  localStorage.clear();
  sessionStorage.clear();
});
afterAll(() => servidor.close());
