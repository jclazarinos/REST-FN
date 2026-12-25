import { useEffect, useState } from 'react';

/** Cada cuánto avanza la hora en pantalla, aunque no lleguen datos nuevos. */
export const INTERVALO_RELOJ = 30_000;

/** La hora actual, que avanza sola cada 30 s. Se usa una vez por vista y se pasa a las tarjetas: un solo temporizador. */
export function useAhora(): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const reloj = setInterval(() => setAhora(new Date()), INTERVALO_RELOJ);
    return () => clearInterval(reloj);
  }, []);
  return ahora;
}
