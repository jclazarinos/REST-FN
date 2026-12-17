import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { rutas as rutasDeLaApp } from '@/app/rutas';

/** Monta la app real (rutas incluidas) en la ruta dada, con una caché nueva y sin reintentos. */
export function renderizarApp(ruta: string) {
  return renderizarRutas(rutasDeLaApp, ruta);
}

/** Monta rutas propias de un test (p. ej. una sección de prueba detrás de <RutaProtegida>). */
export function renderizarRutas(rutas: RouteObject[], ruta: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
