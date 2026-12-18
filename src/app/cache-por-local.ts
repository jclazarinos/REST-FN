import type { QueryClient } from '@tanstack/react-query';
import { sesionActual, suscribirSesion } from '@/features/auth';

/**
 * PA-02: los datos en caché son de UN local (las mesas, la caja y los pedidos de Miraflores no son los del Centro).
 * Cuando la sesión pasa a otro local, la caché se vacía. Está en un solo lugar, aquí, y sirve igual para el cambio
 * hecho en esta pestaña que para el que llega de otra por BroadcastChannel: los dos pasan por iniciarSesion/avisar.
 *
 * El oyente corre en el acto, antes de que React vuelva a pintar: ninguna pantalla llega a mostrar datos del local
 * anterior con los permisos del nuevo.
 *
 * Se usa `resetQueries` y no `clear`: `clear` saca las queries de la caché, pero los componentes montados (p. ej. en
 * otra pestaña) se quedan con la query vieja y siguen mostrando sus datos. `resetQueries` las deja sin datos y vuelve a
 * pedir las que están en pantalla, ya con el token del local nuevo.
 *
 * Se compara con el último local con sesión, aunque entre medio se haya cerrado: si en esta pestaña se sale de
 * Miraflores y se entra al Centro, también se vacía. Vaciar al cerrar sesión es de PA-04.
 *
 * @returns la función para dejar de vigilar.
 */
export function vaciarCacheAlCambiarLocal(queryClient: QueryClient): () => void {
  let ultimoLocal = sesionActual()?.local?.id ?? null;

  return suscribirSesion(() => {
    const local = sesionActual()?.local?.id ?? null;
    if (local === null || local === ultimoLocal) return; // sin local (cerrada o por elegir) o el mismo: nada
    const habiaOtro = ultimoLocal !== null;
    ultimoLocal = local;
    if (habiaOtro) void queryClient.resetQueries();
  });
}
