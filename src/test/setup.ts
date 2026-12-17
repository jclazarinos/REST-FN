import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { configurarApp } from '@/app/configurar';
import { cerrarSesion } from '@/features/auth';
import { servidor } from './servidor';

configurarApp(); // mismas conexiones que en main.tsx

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
