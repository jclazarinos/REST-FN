import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { toast } from 'sonner';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { configurarApp } from '@/app/configurar';
import { reiniciarSesionDePrueba } from '@/features/auth';
import { servidor } from './servidor';

configurarApp(); // mismas conexiones que en main.tsx

// 'error': una petición sin respuesta definida rompe el test (nunca sale a la red real).
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  servidor.resetHandlers();
  cleanup();
  // La sesión vive en un módulo (memoria) y en localStorage: se limpia para que no pase de un test a otro.
  reiniciarSesionDePrueba();
  localStorage.clear();
  sessionStorage.clear();
  Reflect.deleteProperty(navigator, 'locks'); // lo ponen los simuladores de test/candado.ts
  toast.dismiss(); // los toasts viven en un almacén global de sonner: sin esto, uno reaparece en el test siguiente
});
afterAll(() => servidor.close());
