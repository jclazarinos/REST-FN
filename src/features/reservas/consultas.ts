import { keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { getGetApiMesasQueryKey } from '@/api/generado/endpoints/mesas/mesas';
import { getGetApiPedidosQueryKey } from '@/api/generado/endpoints/pedidos/pedidos';
import {
  getGetApiReservasQueryKey,
  useGetApiReservas,
} from '@/api/generado/endpoints/reservas/reservas';
import type { EstadoReserva } from '@/api/generado/modelos';
import { alDia } from '@/compartido/al-dia';

/** La agenda se mira de pie y la cambian varias personas: al día sola, como el panel de delivery. */
export const INTERVALO_AGENDA = 15_000;

/** CU-41: las reservas de un día de Lima, por hora. */
export const useAgenda = (fecha: string, estado?: EstadoReserva) =>
  useGetApiReservas(
    { Fecha: fecha, ...(estado && { Estado: estado }) },
    { query: { ...alDia(INTERVALO_AGENDA), staleTime: 0, placeholderData: keepPreviousData } },
  );

/** Tras una acción propia se piden de nuevo la agenda, el plano (RN-146) y los pedidos (la llegada abre uno). */
export function useInvalidarReservas() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: getGetApiReservasQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetApiMesasQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetApiPedidosQueryKey() });
  }, [queryClient]);
}
