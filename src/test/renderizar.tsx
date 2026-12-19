import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { crearQueryClient } from '@/app/query-client';
import { rutas as rutasDeLaApp } from '@/app/rutas';

interface Opciones {
  /** Caché propia (p. ej. con datos sembrados); si no, una nueva y sin reintentos. */
  queryClient?: QueryClient;
}

/** La caché real de la app (con el manejo global de errores de RF-04), sin reintentos. */
export function crearQueryClientDePrueba() {
  return crearQueryClient({ reintentar: false });
}

/** Monta la app real (rutas incluidas) en la ruta dada. */
export function renderizarApp(ruta: string, opciones: Opciones = {}) {
  return renderizarRutas(rutasDeLaApp, ruta, opciones);
}

/** Monta rutas propias de un test (p. ej. una sección de prueba detrás de <RutaProtegida>). */
export function renderizarRutas(
  rutas: RouteObject[],
  ruta: string,
  { queryClient = crearQueryClientDePrueba() }: Opciones = {},
) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
