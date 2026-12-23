import { useQueryClient } from '@tanstack/react-query';
import {
  getGetApiCocinaPlatosQueryKey,
  usePutApiCocinaPlatosDetalleIdEstado,
} from '@/api/generado/endpoints/cocina/cocina';
import type { PlatoCocinaDto } from '@/api/generado/modelos';
import { useErroresDeCocina } from './errores-cocina';

/**
 * RF-18 · Avances en fila. Cambiar un plato modifica el pedido entero (RN-73): dos toques seguidos en platos del mismo
 * pedido chocarían entre sí (409) sin que nadie más haya tocado nada. Con el mismo `scope`, TanStack Query envía esas
 * mutaciones una tras otra; las de otros pedidos van en paralelo.
 *
 * networkMode 'always': por defecto, una acción sin red queda guardada y se envía sola al volver la conexión. Aquí falla
 * en el acto y avisa: un "Listo" no puede salir minutos después de tocarlo.
 */
const enFilaPorPedido = (pedidoId: string) =>
  ({
    scope: { id: `pedido-${pedidoId}` },
    networkMode: 'always',
    meta: { errorEnPantalla: true }, // el aviso lo da useErroresDeCocina
  }) as const;

/** CU-24: Empezar (EnPreparacion) o terminar (Listo) un plato. Una mutación por botón, para que cada uno muestre su espera. */
export function useAvanzarPlato(pedidoId: string) {
  const queryClient = useQueryClient();
  const avisarError = useErroresDeCocina();

  return usePutApiCocinaPlatosDetalleIdEstado({
    mutation: {
      ...enFilaPorPedido(pedidoId),
      onSuccess: async (plato) => {
        const cola = getGetApiCocinaPlatosQueryKey();
        // Una consulta periódica que salió antes de este cambio traería el estado anterior: se descarta.
        await queryClient.cancelQueries({ queryKey: cola, exact: true });
        queryClient.setQueryData<PlatoCocinaDto[]>(cola, (platos) =>
          plato.estado === 'Listo'
            ? platos?.filter((p) => p.id !== plato.id)
            : platos?.map((p) => (p.id === plato.id ? plato : p)),
        );
        if (plato.estado === 'Listo') {
          void queryClient.invalidateQueries({
            queryKey: getGetApiCocinaPlatosQueryKey({ Estado: 'Listo' }),
          });
        }
      },
      onError: avisarError,
    },
  });
}
