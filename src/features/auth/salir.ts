import { useMutation } from '@tanstack/react-query';
import { postApiAuthLogout } from '@/api/generado/endpoints/auth/auth';
import { conCandado } from './candado';
import { cerrarSesion, refreshToken } from './sesion';

/**
 * PA-04: la persona cierra su sesión (cabecera o elegir local).
 *
 *  1. Dentro del candado del refresh (RF-02) se lee el token y se cierra la sesión local: borra los tokens y avisa a
 *     las otras pestañas. Va en el candado porque el logout también gasta el token: si otra pestaña estuviera
 *     renovando, se revocaría el viejo y el nuevo quedaría vivo. Y una renovación que llegue después ya no encuentra
 *     token y cierra también.
 *  2. Fuera del candado y en segundo plano, POST /api/auth/logout (CU-04) revoca el token en el servidor.
 *     La persona no espera a la red: sin conexión, igual sale. Si falla, solo queda un aviso en la consola: el token
 *     ya no existe en el navegador y en el servidor vence solo.
 * La caché la vacía app/ al ver la sesión en null, aquí y en las otras pestañas.
 *
 * Se resuelve al cerrarse la sesión local, sin esperar al servidor.
 */
export async function salir(): Promise<void> {
  const token = await conCandado(async () => {
    const vigente = refreshToken();
    cerrarSesion({ voluntario: true });
    return vigente;
  });
  if (token) void revocarEnElServidor(token);
}

async function revocarEnElServidor(refreshToken: string) {
  try {
    await postApiAuthLogout({ refreshToken });
  } catch (error) {
    console.warn('No se pudo revocar la sesión en el servidor; en este equipo ya se cerró.', error);
  }
}

/** Para los botones "Cerrar sesión": `isPending` mientras espera el candado (otra pestaña renovando). */
export function useSalir() {
  return useMutation({ mutationFn: salir });
}
