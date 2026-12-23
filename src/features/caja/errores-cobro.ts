import { useCallback } from 'react';
import { ErrorApi } from '@/api/error-api';
import { mensajeDeError } from '@/compartido/errores';
import { useRecargarCobro } from './consultas';

export type AccionDeCobro = 'pago' | 'anulacion' | 'ajuste' | 'otra';

/** Sin red no se sabe si llegó: se avisa así, sin ofrecer reintentar a ciegas. */
const SIN_CONFIRMAR: Partial<Record<AccionDeCobro, string>> = {
  pago: 'No se pudo confirmar el pago: se recargaron las cuentas. Revísalas antes de volver a cobrar.',
  anulacion:
    'No se pudo confirmar la anulación: se recargaron las cuentas. Revísalas antes de reintentar.',
  ajuste:
    'No se pudo confirmar el ajuste: se recargaron las cuentas. Revísalas antes de reintentar.',
};

/**
 * RF-12 · Un pago se registra una sola vez. Sobre el traductor de RF-04:
 *  - Sin red en un PAGO (o en su anulación o su ajuste, PA-15 y PA-16) no se sabe si llegó: se recarga todo y se pide
 *    revisar las cuentas; nunca "Reintentar".
 *  - 409 (RN-73) o 422 (supera el saldo, ya pagada, ya no está Por cobrar, sin turno…): se recarga todo y se muestra el
 *    motivo. Si el turno se cerró, la recarga lo descubre y la pantalla muestra el aviso de RF-10.
 * Ninguna escritura se reintenta sola (mutations retry: 0, app/query-client.ts).
 */
export function useErroresDelCobro(pedidoId: string) {
  const recargar = useRecargarCobro(pedidoId);

  return useCallback(
    (error: unknown, accion: AccionDeCobro): string | null => {
      const status = error instanceof ErrorApi ? error.status : undefined;
      if (status === 0 || status === 409 || status === 422 || status === 404) recargar();

      // Al anular o ajustar, un 409 puede ser otra cosa que una edición simultánea (RN-73): la mesa ya tiene otro
      // pedido (RN-64), el pago ya tiene un ajuste (RN-130) o el turno se estaba cerrando (RN-86). Ahí se muestra el
      // `detail` del backend, que nombra la causa; sin él, el mensaje común de RF-04.
      const conflictoPropio = accion === 'anulacion' || accion === 'ajuste';
      return mensajeDeError(error, {
        porCodigo: {
          ...(SIN_CONFIRMAR[accion] && { 0: SIN_CONFIRMAR[accion] }),
          ...(!conflictoPropio && {
            409: 'Otra persona modificó este pedido. Se recargaron los datos.',
          }),
        },
        generico: 'No se pudo guardar. Inténtalo de nuevo.',
      });
    },
    [recargar],
  );
}
