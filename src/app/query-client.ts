import { QueryClient } from '@tanstack/react-query';

/**
 * Caché de datos del servidor. Valores base; RF-04 agregará aquí el `onError` global
 * que traduce los ProblemDetails, y RF-02 el reintento tras refrescar el token.
 */
export function crearQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000, // 30 s: la carta o las mesas no cambian a cada segundo
        retry: 1,
      },
      mutations: { retry: 0 }, // una escritura nunca se repite sola (podría duplicar un pedido)
    },
  });
}
