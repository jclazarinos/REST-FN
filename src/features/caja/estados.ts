import type { CuentaDto, EstadoSunat, MetodoPago, TipoComprobante } from '@/api/generado/modelos';
import type { badgeVariants } from '@/components/ui/badge';
import type { VariantProps } from 'class-variance-authority';
import { formatearSoles } from '@/compartido/formato';
import { aCentimos } from '@/compartido/montos';

type VarianteEtiqueta = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

/** Los métodos de pago, en el orden en que se ofrecen (el efectivo primero: es el que da vuelto). */
export const METODOS: { metodo: MetodoPago; texto: string }[] = [
  { metodo: 'Efectivo', texto: 'Efectivo' },
  { metodo: 'Tarjeta', texto: 'Tarjeta' },
  { metodo: 'Yape', texto: 'Yape' },
  { metodo: 'Plin', texto: 'Plin' },
  { metodo: 'Transferencia', texto: 'Transferencia' },
];

export const TEXTO_METODO = Object.fromEntries(METODOS.map((m) => [m.metodo, m.texto])) as Record<
  MetodoPago,
  string
>;

/** Cuadre de caja: contado − esperado. Siempre con texto (el color no es la única señal). */
export function describirDiferencia(diferencia: number): {
  texto: string;
  variante: VarianteEtiqueta;
} {
  const centimos = aCentimos(diferencia);
  if (centimos === 0) return { texto: 'Cuadra', variante: 'exito' };
  return centimos > 0
    ? { texto: `Sobrante ${formatearSoles(diferencia)}`, variante: 'advertencia' }
    : { texto: `Faltante ${formatearSoles(-diferencia)}`, variante: 'destructive' };
}

export const TITULO_COMPROBANTE: Record<TipoComprobante, string> = {
  Boleta: 'BOLETA DE VENTA ELECTRÓNICA',
  Factura: 'FACTURA ELECTRÓNICA',
  NotaVenta: 'NOTA DE VENTA',
};

export const TEXTO_SUNAT: Record<EstadoSunat, string> = {
  Aceptado: 'Aceptado por SUNAT',
  Pendiente: 'Pendiente de envío a SUNAT',
  Rechazado: 'Rechazado por SUNAT',
};

/** "cuenta 2" o "cuenta 2 (Juan)". */
export function nombreDeCuenta(cuenta: Pick<CuentaDto, 'numero' | 'etiqueta'>): string {
  return cuenta.etiqueta
    ? `cuenta ${cuenta.numero} (${cuenta.etiqueta})`
    : `cuenta ${cuenta.numero}`;
}

/** "Boleta", "Factura", "Nota de venta" (en botones y títulos). */
export const TEXTO_TIPO_COMPROBANTE: Record<TipoComprobante, string> = {
  Boleta: 'Boleta',
  Factura: 'Factura',
  NotaVenta: 'Nota de venta',
};
