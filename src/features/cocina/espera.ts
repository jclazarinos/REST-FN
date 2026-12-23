import { useEffect, useState } from 'react';
import type { Instante } from '@/compartido/formato';

/** Desde cuántos minutos un envío se marca "Demorado" en la cola. */
export const MINUTOS_DEMORADO = 15;

/** Cada cuánto avanzan los minutos en pantalla, aunque no lleguen datos nuevos. */
export const INTERVALO_RELOJ = 30_000;

/**
 * RF-17 · Minutos completos desde `instante`. Compara con el reloj del equipo: si está atrasado respecto del servidor,
 * la diferencia sale negativa y se muestra 0.
 */
export function minutosDesde(instante: Instante, ahora: Date): number {
  const milisegundos = ahora.getTime() - new Date(instante).getTime();
  return Math.max(0, Math.floor(milisegundos / 60_000));
}

export function estaDemorado(minutos: number): boolean {
  return minutos >= MINUTOS_DEMORADO;
}

/** La hora actual, que avanza sola cada 30 s. Se usa una vez por vista y se pasa a las tarjetas: un solo temporizador. */
export function useAhora(): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const reloj = setInterval(() => setAhora(new Date()), INTERVALO_RELOJ);
    return () => clearInterval(reloj);
  }, []);
  return ahora;
}
