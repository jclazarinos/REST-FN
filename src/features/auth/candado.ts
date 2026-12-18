/**
 * RF-02: el candado de las operaciones que GASTAN el refresh token.
 *
 * El backend rota o revoca el refresh token en cada uso, y el token es uno por navegador (localStorage). Por eso
 * renovar (renovacion.ts), cambiar de local (cambiarLocal, PA-02) y salir (salir.ts, PA-04) hacen la misma fila
 * entre pestañas con Web Locks, y leen el token ya DENTRO del candado: si otra pestaña acaba de rotarlo, el de antes
 * ya no sirve.
 */
export const NOMBRE_CANDADO = 'restsistem.refresh';

export function conCandado<T>(tarea: () => Promise<T>): Promise<T> {
  // navigator.locks existe en todos los navegadores actuales (contexto seguro: https o localhost).
  // Sin él (p. ej. en jsdom) queda solo la protección de esta pestaña. Un solo nivel de candado: pedirlo de nuevo
  // dentro de la tarea con el mismo nombre esperaría para siempre a sí mismo.
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? (locks.request(NOMBRE_CANDADO, tarea) as Promise<T>) : tarea();
}
