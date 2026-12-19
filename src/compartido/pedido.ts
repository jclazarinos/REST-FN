import type { PedidoResumenDto, TipoPedido } from '@/api/generado/modelos';

const TIPO: Record<TipoPedido, string> = {
  Salon: 'Salón',
  ParaLlevar: 'Para llevar',
  Delivery: 'Delivery',
};

/** "Salón · Mesa 4", "Para llevar", "Delivery" (lo usan Salón y Caja). */
export function describirTipo(pedido: Pick<PedidoResumenDto, 'tipo' | 'mesaNumero'>): string {
  return pedido.tipo === 'Salon' && pedido.mesaNumero !== null
    ? `Salón · Mesa ${pedido.mesaNumero}`
    : TIPO[pedido.tipo];
}
