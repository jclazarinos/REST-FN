import type { QueryClient } from '@tanstack/react-query';
import { sesionActual, suscribirSesion } from '@/features/auth';

/**
 * Los datos en caché son de UNA sesión en UN local. Aquí, en un solo lugar, se vacían cuando eso cambia. Sirve igual
 * para lo que pasa en esta pestaña que para lo que llega de otra por BroadcastChannel: todo pasa por avisar().
 *
 *  - PA-04 · La sesión pasa a null (salió, venció o se cerró en otra pestaña): `clear()`. Sin sesión, las pantallas
 *    protegidas se desmontan y no hay nada que volver a pedir; en un equipo compartido, la siguiente persona no debe
 *    encontrar nada de la anterior. También al vencer: quien vuelva a entrar puede ser otra persona.
 *  - PA-02 · La sesión pasa a otro local: `resetQueries()` y no `clear()`. `clear` saca las queries de la caché, pero
 *    los componentes montados (p. ej. en otra pestaña) se quedarían con la vieja mostrando sus datos; `resetQueries`
 *    las deja sin datos y vuelve a pedir las que están en pantalla, ya con el token del local nuevo.
 *
 * El oyente corre en el acto, antes de que React vuelva a pintar: ninguna pantalla llega a mostrar datos de la sesión
 * o del local anterior.
 *
 * @returns la función para dejar de vigilar.
 */
export function vigilarCacheDeLaSesion(queryClient: QueryClient): () => void {
  let habiaSesion = sesionActual() !== null;
  let ultimoLocal = sesionActual()?.local?.id ?? null;

  return suscribirSesion(() => {
    const sesion = sesionActual();

    if (sesion === null) {
      // Solo si había una: recuperar la sesión al recargar y fallar no tiene nada que vaciar.
      if (habiaSesion) queryClient.clear();
      habiaSesion = false;
      ultimoLocal = null; // la caché quedó vacía: el próximo local empieza de cero
      return;
    }

    habiaSesion = true;
    const local = sesion.local?.id ?? null;
    if (local === null || local === ultimoLocal) return; // por elegir, o el mismo (una renovación): nada
    const habiaOtro = ultimoLocal !== null;
    ultimoLocal = local;
    if (habiaOtro) void queryClient.resetQueries();
  });
}
