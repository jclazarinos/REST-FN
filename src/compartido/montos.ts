import { z } from 'zod';

/**
 * RF-11 · Montos que se escriben (monto inicial, pago, recibido, descuento, división, efectivo contado).
 * Las cuentas se hacen en CÉNTIMOS enteros: en coma flotante 0.1 + 0.2 = 0.30000000000000004, y un vuelto o un cuadre
 * de caja no puede arrastrar ese error. Lo que se muestra se formatea con compartido/formato.ts (RF-06).
 */
export const MONTO_MAXIMO = 99_999_999.99;

export function aCentimos(monto: number): number {
  return Math.round(monto * 100);
}

export function deCentimos(centimos: number): number {
  return centimos / 100;
}

/** Suma exacta a céntimos. */
export function sumar(...montos: number[]): number {
  return deCentimos(montos.reduce((s, m) => s + aCentimos(m), 0));
}

/** a − b, exacto a céntimos (vuelto = recibido − monto; diferencia del cuadre = contado − esperado). */
export function restar(a: number, b: number): number {
  return deCentimos(aCentimos(a) - aCentimos(b));
}

const FORMATO = /^\d{1,8}(?:[.,]\d{1,2})?$/;

/** "12,50" o "12.5" → 12.5; si no es un monto válido, null. */
export function leerMonto(texto: string): number | null {
  const limpio = texto.trim();
  if (!FORMATO.test(limpio)) return null;
  const monto = Number(limpio.replace(',', '.'));
  return monto <= MONTO_MAXIMO ? monto : null;
}

/**
 * Esquema Zod de un campo de monto (el input es texto; la salida, un número). `minimo`: 0 para un monto inicial o un
 * descuento, 0.01 para un pago.
 */
export function esquemaMonto({ minimo = 0 }: { minimo?: number } = {}) {
  return z
    .string()
    .trim()
    .min(1, 'Escribe el monto.')
    .refine((t) => leerMonto(t) !== null, 'Escribe un monto válido, con hasta 2 decimales.')
    .transform((t) => leerMonto(t)!)
    .refine(
      (m) => m >= minimo,
      minimo > 0 ? 'El monto debe ser mayor que cero.' : 'El monto no puede ser negativo.',
    );
}
