import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { esConflicto, esErrorTransitorio, mensajeDeError } from '@/compartido/errores';

interface OpcionesQueryClient {
  /** false en los tests: un error se ve al instante, sin esperar el reintento. */
  reintentar?: boolean;
}

/**
 * Caché de datos del servidor y la parte GLOBAL de RF-04 (el mensaje lo arma compartido/errores.ts):
 *  - Mutación con 409: se recargan las queries activas (invalidateQueries sin filtro: solo se vuelven a pedir las que
 *    están en pantalla). Siempre, también si la pantalla muestra el error: sus datos pueden estar viejos (RN-73).
 *  - Mutación fallida cuya pantalla no muestra el error (sin `meta.errorEnPantalla`) → toast, para que ningún botón
 *    falle en silencio.
 *  - Query: el error de la PRIMERA carga lo muestra la pantalla (estado Error + Reintentar, /diseno-ui); si falla una
 *    recarga con datos ya en pantalla, la pantalla sigue mostrando esos datos y el toast avisa.
 */
export function crearQueryClient({ reintentar = true }: OpcionesQueryClient = {}) {
  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.state.data !== undefined) avisar(error);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _contexto, mutation) => {
        if (esConflicto(error)) void queryClient.invalidateQueries();
        if (!mutation.meta?.errorEnPantalla) avisar(error);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000, // 30 s: la carta o las mesas no cambian a cada segundo
        // Un reintento, y solo si puede servir: sin red o error del servidor (un 403 o un 404 no cambia).
        retry: reintentar ? (fallos, error) => fallos < 1 && esErrorTransitorio(error) : false,
      },
      mutations: {
        retry: 0, // una escritura nunca se repite sola (podría duplicar un pedido)
        // Ni se envía sola más tarde: por defecto ('online') una escritura sin red queda en pausa, sin avisar, y sale al
        // volver la conexión, cuando el cajero quizá ya cobró de otra forma (RF-12). Así falla en el acto.
        networkMode: 'always',
      },
    },
  });
  return queryClient;
}

/** Un toast por mensaje: si fallan cinco queries sin red, se ve uno solo (el `id` los agrupa). */
function avisar(error: unknown) {
  const mensaje = mensajeDeError(error);
  if (mensaje) toast.error(mensaje, { id: mensaje });
}
