import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ErrorApi } from '@/api/error-api';
import { getObtenerDeliveryQueryKey } from '@/api/generado/endpoints/delivery/delivery';
import { mensajeDeError } from '@/compartido/errores';
import { useInvalidarDelivery } from './consultas';

/** Lo que había en pantalla ya cambió o ya no existe: no sirve repetir, hay que mirar los datos nuevos. */
export function esDatoViejo(error: unknown): boolean {
  return error instanceof ErrorApi && [404, 409, 422].includes(error.status);
}

/**
 * RF-21 · Una acción sobre un delivery que falla. 409 (RN-73) y 422 (la entrega o el pedido ya cambiaron) recargan el
 * detalle, el panel y los pedidos; un 404, también: si el delivery ya no existe, su recarga lo descubre. El 422 muestra el
 * motivo del backend. Nada se reintenta ni se envía solo (RF-12).
 */
export function useErroresDelivery(pedidoId: string) {
  const queryClient = useQueryClient();
  const invalidar = useInvalidarDelivery();
  return useCallback(
    (error: unknown): string | null => {
      if (esDatoViejo(error)) {
        void queryClient.invalidateQueries({ queryKey: getObtenerDeliveryQueryKey(pedidoId) });
        invalidar();
      }
      return mensajeDeError(error, {
        porCodigo: { 409: 'Otra persona modificó este pedido. Se recargaron los datos.' },
        generico: 'No se pudo guardar. Inténtalo de nuevo.',
      });
    },
    [invalidar, pedidoId, queryClient],
  );
}
