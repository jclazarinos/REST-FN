import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PagoDto } from '@/api/generado/modelos';
import { formatearFechaHora, formatearHora, formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { Badge } from '@/components/ui/badge';
import { TEXTO_METODO } from '../estados';

/**
 * RF-14 · Los pagos de una cuenta, en un solo lugar para toda pantalla que muestre pagos.
 *
 * - Anulado (RN-125): sigue en la lista como rastro, pero nunca parece cobrado: monto tachado y atenuado, insignia
 *   "Anulado" con texto (el tachado solo no lo lee un lector de pantalla) y su motivo. No ofrece acciones.
 * - Ajustado (CU-64): sigue contando; debajo, de qué método a cuál se movió el monto, quién y cuándo.
 *
 * Lo pagado y el saldo de la cuenta NO se calculan aquí: vienen del backend, que ya descuenta los anulados.
 * `acciones` pinta lo que cada pantalla permita hacer con un pago vigente (anular, ajustar: PA-15, PA-16).
 */
export function ListaPagos({
  pagos,
  etiqueta,
  acciones,
}: {
  pagos: PagoDto[];
  etiqueta: string;
  acciones?: (pago: PagoDto) => ReactNode;
}) {
  if (pagos.length === 0) return null;
  return (
    <ul className="space-y-2 text-sm" aria-label={etiqueta}>
      {pagos.map((pago) => {
        const anulado = pago.anuladoEn !== null;
        return (
          <li key={pago.id} className="space-y-1">
            <div className="flex items-start justify-between gap-3">
              <span
                className={cn(
                  'flex flex-wrap items-center gap-x-1',
                  anulado && 'text-muted-foreground',
                )}
              >
                {TEXTO_METODO[pago.metodo]}
                {pago.referencia && ` · ${pago.referencia}`}
                <span className="text-muted-foreground">{` · ${formatearHora(pago.creadoEn)}`}</span>{' '}
                {anulado && (
                  <Badge variant="destructive" className="ml-1">
                    Anulado
                  </Badge>
                )}
              </span>
              <span className={cn('tabular-nums', anulado && 'text-muted-foreground line-through')}>
                {formatearSoles(pago.monto)}
              </span>
            </div>
            {anulado && (
              <p className="text-xs text-muted-foreground">
                Motivo: {pago.motivoAnulacion} · {formatearHora(pago.anuladoEn!)}
              </p>
            )}
            {pago.ajuste && (
              <p className="text-xs text-muted-foreground">
                <Badge variant="secondary" className="mr-1">
                  Ajustado
                </Badge>{' '}
                {TEXTO_METODO[pago.ajuste.metodoOrigen]}{' '}
                <ArrowRight aria-hidden className="inline size-3" />
                <span className="sr-only"> a </span> {TEXTO_METODO[pago.ajuste.metodoDestino]}{' '}
                {formatearSoles(pago.ajuste.monto)} · por {pago.ajuste.registradoPor} ·{' '}
                {formatearFechaHora(pago.ajuste.creadoEn)}
              </p>
            )}
            {!anulado && acciones?.(pago)}
          </li>
        );
      })}
    </ul>
  );
}
