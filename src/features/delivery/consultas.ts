import { keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  getGetApiDeliveryQueryKey,
  useGetApiDelivery,
  useObtenerDelivery,
} from '@/api/generado/endpoints/delivery/delivery';
import { getGetApiPedidosQueryKey } from '@/api/generado/endpoints/pedidos/pedidos';
import { alDia } from '@/compartido/al-dia';

/** RF-21 · Delivery al día, como el plano del salón. staleTime 0: al volver a la pestaña se pide en el acto. */
export const INTERVALO_DELIVERY = 15_000;
const query = { ...alDia(INTERVALO_DELIVERY), staleTime: 0 };

/** El máximo del backend: lo pendiente de un local cabe de sobra; si no, la vista lo dice. */
export const MAXIMO_EN_CURSO = 100;
export const TAMANO_PAGINA = 20;

/** CU-44: lo que está en curso, de CUALQUIER día: lo que salió a las 23:50 no desaparece a medianoche. */
export const useEnCurso = (estado: 'Pendiente' | 'EnCamino') =>
  useGetApiDelivery({ Estado: estado, Pagina: 1, Tamano: MAXIMO_EN_CURSO }, { query });

/** CU-44: todos los delivery de un día de Lima, paginados en el servidor. */
export const useDelDia = (fecha: string, pagina: number) =>
  useGetApiDelivery(
    { Fecha: fecha, Pagina: pagina, Tamano: TAMANO_PAGINA },
    { query: { ...query, placeholderData: keepPreviousData } },
  );

/** El pedido con sus platos y su entrega: lo que cocina termina o lo que otro despacha se ve sin recargar. */
export const useDetalle = (pedidoId: string) => useObtenerDelivery(pedidoId, { query });

/** Tras una acción propia, el panel y los listados de pedidos (Pedidos de hoy, Por cobrar) se piden de nuevo. */
export function useInvalidarDelivery() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: getGetApiDeliveryQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetApiPedidosQueryKey() });
  }, [queryClient]);
}
