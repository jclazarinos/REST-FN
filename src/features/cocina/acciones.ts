import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  getGetApiCocinaPlatosQueryKey,
  usePutApiCocinaPlatosDetalleIdEstado,
} from '@/api/generado/endpoints/cocina/cocina';
import { getGetApiMesasQueryKey } from '@/api/generado/endpoints/mesas/mesas';
import {
  getGetApiPedidosQueryKey,
  getObtenerPedidoQueryKey,
  usePostApiPedidosIdDetallesDetalleIdEntregar,
} from '@/api/generado/endpoints/pedidos/pedidos';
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

/** CU-43: entregar un plato Listo. Responde el pedido entero, que se guarda para la comanda (Salón). */
export function useEntregarPlato(pedidoId: string) {
  const queryClient = useQueryClient();
  const avisarError = useErroresDeCocina();

  return usePostApiPedidosIdDetallesDetalleIdEntregar({
    mutation: {
      ...enFilaPorPedido(pedidoId),
      onSuccess: async (pedido, { detalleId }) => {
        toast.success('Plato entregado.');
        const pase = getGetApiCocinaPlatosQueryKey({ Estado: 'Listo' });
        // Como al avanzar: una consulta que salió antes devolvería el plato al pase.
        await queryClient.cancelQueries({ queryKey: pase, exact: true });
        queryClient.setQueryData<PlatoCocinaDto[]>(pase, (platos) =>
          platos?.filter((p) => p.id !== detalleId),
        );
        // El detalle del pedido tiene su propia clave: invalidar el listado no lo alcanza.
        queryClient.setQueryData(getObtenerPedidoQueryKey(pedido.id), pedido);
        void queryClient.invalidateQueries({ queryKey: getGetApiMesasQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetApiPedidosQueryKey() });
      },
      onError: avisarError,
    },
  });
}
