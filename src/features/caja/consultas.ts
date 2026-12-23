import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { getGetApiCajaTurnosQueryKey } from '@/api/generado/endpoints/caja/caja';
import { getGetApiPedidosPedidoIdCuentasQueryKey } from '@/api/generado/endpoints/cobros/cobros';
import {
  getGetApiPedidosQueryKey,
  getObtenerPedidoQueryKey,
} from '@/api/generado/endpoints/pedidos/pedidos';
import { getGetApiPedidosPedidoIdPromocionesQueryKey } from '@/api/generado/endpoints/pedido-promociones/pedido-promociones';
import { claveTurnoActual } from './turno';

export const INTERVALO_COBRO = 15_000;

/**
 * Tras cada acción del cobro (y tras un error que deja dudas, RF-12) se vuelve a pedir todo lo que pudo cambiar: el
 * pedido (totales, descuento, promoción), sus cuentas, las promociones aplicables, el turno (lo cobrado), "Por cobrar"
 * y los turnos abiertos del local (donde se anota un ajuste, PA-16: uno pudo cerrarse mientras tanto, RN-86).
 */
export function useRecargarCobro(pedidoId: string) {
  const queryClient = useQueryClient();
  return useCallback(() => {
    for (const queryKey of [
      getObtenerPedidoQueryKey(pedidoId),
      getGetApiPedidosPedidoIdCuentasQueryKey(pedidoId),
      getGetApiPedidosPedidoIdPromocionesQueryKey(pedidoId),
      claveTurnoActual(),
      getGetApiPedidosQueryKey(),
      getGetApiCajaTurnosQueryKey(),
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }, [pedidoId, queryClient]);
}
