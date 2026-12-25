import { useState } from 'react';

/**
 * RF-23 · Una ficha que se edita sin pisar a nadie: recuerda la ficha tal como se abrió (`base`), que es la que se
 * envía al guardar. Un 409 vuelve a pedir los datos; guardar con ESA versión nueva y lo escrito sobre la vieja pisaría el
 * cambio de la otra persona, así que `base` solo avanza con `abrir`: al cargar lo actual o tras un guardado propio.
 *
 * `versionDe` devuelve algo que cambia si cambia la ficha: su `version` (RN-150) o los valores que se veían (RN-151).
 */
export function useFichaAbierta<T>(
  actual: T,
  versionDe: (ficha: T) => string | number | undefined,
) {
  // `reemplazada`: la versión que acaba de reemplazar un guardado propio. La ficha nueva llega por la caché un instante
  // después que este estado; sin esto, el aviso parpadearía.
  const [{ base, reemplazada }, setApertura] = useState<{
    base: T;
    reemplazada?: string | number;
  }>({ base: actual });

  return {
    base,
    cambioAjeno: ![versionDe(base), reemplazada].includes(versionDe(actual)),
    // Al cargar lo actual no hay nada que esperar. Recordar ahí la anterior callaría el aviso si alguien vuelve a esos
    // mismos valores (un precio puede volver a ser el de antes; una versión, no).
    abrir: (ficha: T) =>
      setApertura({
        base: ficha,
        reemplazada: versionDe(ficha) === versionDe(actual) ? undefined : versionDe(base),
      }),
  };
}

/** La versión que manda el backend; undefined mientras la ficha es nueva. */
export const versionDe = (ficha: { version: number } | null) => ficha?.version;
