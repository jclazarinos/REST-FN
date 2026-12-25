import type { Instante } from '@/compartido/formato';

/** Desde cuántos minutos un envío se marca "Demorado" en la cola. */
export const MINUTOS_DEMORADO = 15;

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
