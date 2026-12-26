import { z } from 'zod';
import type { TipoMovimiento, UnidadInsumo } from '@/api/generado/modelos';
import type { Badge } from '@/components/ui/badge';
import type { ComponentProps } from 'react';
import { formatearCantidad, formatearSoles } from '@/compartido/formato';

/**
 * El backend guarda todo en la unidad del insumo (200 g, 0.5 cebolla) y el costo por ESA unidad (S/ 0.032 por gramo). Un
 * precio por gramo no le dice nada a nadie: se muestra y se escribe por kilo o por litro (`por` unidades).
 */
export const UNIDADES: Record<
  UnidadInsumo,
  { corta: string; texto: string; por: number; grande: string }
> = {
  Gramo: { corta: 'g', texto: 'Gramos (g)', por: 1000, grande: 'kg' },
  Mililitro: { corta: 'ml', texto: 'Mililitros (ml)', por: 1000, grande: 'litro' },
  Unidad: { corta: 'unid.', texto: 'Unidades', por: 1, grande: 'unidad' },
};

/** 5000 g → "5,000 g". */
export const conUnidad = (cantidad: number, unidad: UnidadInsumo) =>
  `${formatearCantidad(cantidad)} ${UNIDADES[unidad].corta}`;

/** 0.032 por gramo → "S/ 32.00 por kg". */
export const costoLegible = (costo: number, unidad: UnidadInsumo) =>
  `${formatearSoles(costo * UNIDADES[unidad].por)} por ${UNIDADES[unidad].grande}`;

/** a − b, exacto a milésimas (en coma flotante 0.3 − 0.1 = 0.19999999999999998). */
export const restarCantidad = (a: number, b: number) => Math.round((a - b) * 1000) / 1000;

/** "0,5" o "0.5" → 0.5, con hasta 3 decimales; si no es una cantidad, null. */
export function leerCantidad(texto: string): number | null {
  const limpio = texto.trim();
  return /^\d{1,7}(?:[.,]\d{1,3})?$/.test(limpio) ? Number(limpio.replace(',', '.')) : null;
}

export const CANTIDAD_INVALIDA = 'Escribe un número, con hasta 3 decimales.';

/** Un campo de cantidad: el input es texto; la salida, un número. */
export function esquemaCantidad({ admiteCero = false }: { admiteCero?: boolean } = {}) {
  return z
    .string()
    .trim()
    .min(1, 'Escribe la cantidad.')
    .refine((t) => leerCantidad(t) !== null, CANTIDAD_INVALIDA)
    .transform((t) => leerCantidad(t)!)
    .refine((n) => admiteCero || n > 0, 'La cantidad debe ser mayor que cero.');
}

/** El motivo que exige todo cambio de stock (RN-155). */
export const esquemaMotivo = (minimo: number, maximo: number, mensaje: string) =>
  z.string().trim().min(minimo, mensaje).max(maximo, `Hasta ${maximo} caracteres.`);

export const TIPOS: Record<
  TipoMovimiento,
  { texto: string; variante: ComponentProps<typeof Badge>['variant'] }
> = {
  Compra: { texto: 'Compra', variante: 'exito' },
  Venta: { texto: 'Venta', variante: 'secondary' },
  Merma: { texto: 'Merma', variante: 'destructive' },
  Ajuste: { texto: 'Ajuste', variante: 'advertencia' },
  Anulacion: { texto: 'Plato anulado', variante: 'outline' },
};
