import type {
  PromocionDto,
  PublicoPromocion,
  SituacionPromocion,
  TipoDescuento,
} from '@/api/generado/modelos';
import { formatearDia, formatearSoles } from '@/compartido/formato';
import { aCentimos, deCentimos } from '@/compartido/montos';

export const TEXTO_PUBLICO: Record<PublicoPromocion, string> = {
  Todos: 'Todos',
  Clientes: 'Clientes registrados',
  Colaboradores: 'Colaboradores',
};

/** RN-141: la situación la decide el backend. */
export const VARIANTE_SITUACION: Record<
  SituacionPromocion,
  'exito' | 'advertencia' | 'outline' | 'destructive'
> = {
  Vigente: 'exito',
  Programada: 'advertencia',
  Vencida: 'outline',
  Inactiva: 'destructive',
};

/** "20 %" o "S/ 10.00". */
export function textoDescuento(tipo: TipoDescuento, valor: number): string {
  return tipo === 'Porcentaje' ? `${valor}\u00a0%` : formatearSoles(valor);
}

export function textoVigencia(p: Pick<PromocionDto, 'vigenteDesde' | 'vigenteHasta'>): string {
  return p.vigenteHasta
    ? `Del ${formatearDia(p.vigenteDesde)} al ${formatearDia(p.vigenteHasta)}`
    : `Desde el ${formatearDia(p.vigenteDesde)}, sin fecha de fin`;
}

/** Solo para el ejemplo del formulario; el descuento real lo calcula el backend (RN-105), con tope en el pedido. */
export function descuentoDeEjemplo(tipo: TipoDescuento, valor: number, pedido: number): number {
  const descuento =
    tipo === 'Porcentaje' ? Math.round((aCentimos(pedido) * valor) / 100) : aCentimos(valor);
  return deCentimos(Math.min(descuento, aCentimos(pedido)));
}
