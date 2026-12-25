import { formatearNumero } from '@/compartido/formato';

/** 1 → "1 pedido" · 1200 → "1,200 pedidos". */
export function contarPedidos(pedidos: number): string {
  return pedidos === 1 ? '1 pedido' : `${formatearNumero(pedidos)} pedidos`;
}

/** RN-132: a un método le puede llegar dinero por un ajuste, sin que se registrara ningún pago con él. */
export function contarPagos(pagos: number): string {
  if (pagos === 0) return 'por ajuste';
  return pagos === 1 ? '1 pago' : `${formatearNumero(pagos)} pagos`;
}
