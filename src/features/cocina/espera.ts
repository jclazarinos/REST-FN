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

const HORA = 60;
const DIA = 24 * HORA;

/** RF-20 · Una espera que se entiende de un vistazo: "8 min", "3 h" (desde 1 hora), "1 día" o "2 días" (desde 24 horas). */
export function formatearEspera(minutos: number): string {
  if (minutos < HORA) return `${minutos} min`;
  if (minutos < DIA) return `${Math.floor(minutos / HORA)} h`;
  const dias = Math.floor(minutos / DIA);
  return dias === 1 ? '1 día' : `${dias} días`;
}

/** RF-20 · En la cola los minutos van solos ("15 min", como siempre); desde 1 hora, "hace 3 h" o "hace 1 día". */
export function formatearEsperaEnCola(minutos: number): string {
  const espera = formatearEspera(minutos);
  return minutos < HORA ? espera : `hace ${espera}`;
}
