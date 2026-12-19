import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { getGetApiMesasQueryKey } from '@/api/generado/endpoints/mesas/mesas';
import { getGetApiPedidosQueryKey } from '@/api/generado/endpoints/pedidos/pedidos';

/**
 * RF-08 · Salón al día. El backend no avisa en tiempo real: TanStack Query vuelve a pedir el plano cada 15 s y el
 * pedido abierto cada 10 s, solo con la pestaña visible, y en el acto al volver a ella.
 * (Cocina define su propio intervalo en su módulo.)
 */
export const INTERVALO_PLANO = 15_000;
export const INTERVALO_PEDIDO = 10_000;

export function alDia(intervalo: number) {
  return {
    refetchInterval: intervalo,
    refetchIntervalInBackground: false, // pestaña oculta = nadie mira: no se gasta red ni batería
    refetchOnWindowFocus: true,
  } as const;
}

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
