import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { getGetApiMesasQueryKey } from '@/api/generado/endpoints/mesas/mesas';
import { getGetApiPedidosQueryKey } from '@/api/generado/endpoints/pedidos/pedidos';

export { alDia } from '@/compartido/al-dia';

/**
 * RF-08 · Salón al día (alDia en compartido/al-dia.ts): el plano cada 15 s y el pedido abierto cada 10 s, solo con la
 * pestaña visible, y en el acto al volver a ella.
 * (Cocina define su propio intervalo en su módulo.)
 */
export const INTERVALO_PLANO = 15_000;
export const INTERVALO_PEDIDO = 10_000;

/**
 * Tras cada acción propia (enviar, entregar, pedir la cuenta…) el plano y los listados de pedidos se piden de nuevo en
 * el acto, sin esperar al siguiente intervalo. El detalle del pedido se actualiza con la respuesta de la acción.
 */
export function useInvalidarSalon() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: getGetApiMesasQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetApiPedidosQueryKey() });
  }, [queryClient]);
}
