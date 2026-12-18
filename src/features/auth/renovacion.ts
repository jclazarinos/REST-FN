import { ErrorApi } from '@/api/error-api';
import { postApiAuthCambiarLocal, postApiAuthRefresh } from '@/api/generado/endpoints/auth/auth';
import { accessToken, cerrarSesion, iniciarSesion, refreshToken } from './sesion';

/**
 * RF-02: un solo refresh a la vez.
 *
 * El backend ROTA el refresh token: cada uno sirve una sola vez y el segundo uso responde 401. Si dos peticiones (o
 * dos pestañas) refrescaran a la vez con el mismo token, la segunda cerraría la sesión. Por eso:
 *  1. En esta pestaña, todas las peticiones con 401 esperan UNA misma promesa de renovación (single-flight).
 *  2. Entre pestañas, la renovación se hace con un candado (Web Locks). La que espera, al entrar, mira si su
 *     access token ya cambió (otra pestaña renovó y se lo envió por BroadcastChannel, ver sesion.ts): si cambió, no
 *     gasta otro refresh. Si no, renueva con el refresh token MÁS reciente de localStorage, leído dentro del candado.
 *  3. Si la renovación falla (token vencido, revocado o sin locales), se cierra la sesión en todas las pestañas y
 *     las rutas llevan al login. Sin conexión no se cierra nada: el error sube a quien hizo la petición.
 */

export type ResultadoRenovacion = 'renovada' | 'fallida';

export const NOMBRE_CANDADO = 'restsistem.refresh';

let enCurso: Promise<ResultadoRenovacion> | null = null;

/**
 * @param tokenRechazado el access token con el que la petición recibió 401. Si el de la sesión ya es otro (otra
 * pestaña o una renovación anterior lo cambió), basta con reintentar: no se gasta un refresh.
 */
export function renovarSesion(tokenRechazado: string | null): Promise<ResultadoRenovacion> {
  const vigente = accessToken();
  if (vigente && vigente !== tokenRechazado) return Promise.resolve('renovada');

  // Single-flight: la primera petición con 401 arranca la renovación; las demás esperan la misma promesa.
  enCurso ??= conCandado(() => renovarDentroDelCandado(tokenRechazado)).finally(() => {
    enCurso = null;
  });
  return enCurso;
}

/**
 * PA-02: cambia el local de la sesión (POST /api/auth/cambiar-local, CU-03).
 *
 * cambiar-local también GASTA el refresh token (el backend lo rota), así que va en la misma fila que la renovación:
 * dentro del candado, y leyendo el token ya dentro (si otra pestaña acaba de renovar, el de antes ya no sirve).
 * El refresh token es uno por navegador: al guardarse la sesión nueva, todas las pestañas pasan a ese local.
 *  - 401 (token vencido o revocado): se cierra la sesión y el error sube; las rutas llevan al login.
 *  - 403 (sin acceso a ese local) o sin red: la sesión sigue igual (el backend valida antes de revocar el token).
 */
export function cambiarLocal(localId: string): Promise<void> {
  return conCandado(async () => {
    const token = refreshToken();
    if (!token) {
      cerrarSesion();
      throw new ErrorApi(401);
    }
    try {
      iniciarSesion(await postApiAuthCambiarLocal({ refreshToken: token, localId }));
    } catch (error) {
      if (error instanceof ErrorApi && error.status === 401) cerrarSesion();
      throw error;
    }
  });
}

function conCandado<T>(tarea: () => Promise<T>): Promise<T> {
  // navigator.locks existe en todos los navegadores actuales (contexto seguro: https o localhost).
  // Sin él (p. ej. en jsdom) queda solo la protección de esta pestaña. Un solo nivel de candado: pedirlo de nuevo
  // dentro de la tarea con el mismo nombre esperaría para siempre a sí mismo.
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? (locks.request(NOMBRE_CANDADO, tarea) as Promise<T>) : tarea();
}

async function renovarDentroDelCandado(
  tokenRechazado: string | null,
): Promise<ResultadoRenovacion> {
  // ¿Otra pestaña renovó mientras esperábamos el candado? Ya tenemos su token (BroadcastChannel): no gastamos otro.
  const vigente = accessToken();
  if (vigente && vigente !== tokenRechazado) return 'renovada';

  const token = refreshToken();
  if (!token) {
    cerrarSesion();
    return 'fallida';
  }

  try {
    iniciarSesion(await postApiAuthRefresh({ refreshToken: token }));
    return 'renovada';
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 0) throw error; // sin red: la sesión sigue, el error sube
    cerrarSesion(); // 401 (vencido/revocado), 403 (sin locales) u otro: hay que volver a entrar
    return 'fallida';
  }
}
