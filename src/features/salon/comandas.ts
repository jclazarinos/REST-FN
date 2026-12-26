import { useSyncExternalStore } from 'react';
import type { PedidoDetalleDto, PedidoDto } from '@/api/generado/modelos';

/** Los platos de un mismo envío: comparten enviadoEn. */
export interface Envio {
  enviadoEn: string;
  platos: PedidoDetalleDto[];
}

/** Una comanda lista para salir por la etiquetera. */
export interface ComandaImpresa extends Envio {
  pedido: PedidoDto;
  reimpresion: boolean;
}

/**
 * PA-61 · Las comandas del pedido, de la primera a la última: solo lo que cocina prepara (una gaseosa no va) y sigue vivo.
 */
export function enviosACocina(pedido: PedidoDto): Envio[] {
  const envios: Envio[] = [];
  for (const plato of pedido.detalles) {
    if (!plato.requiereCocina || plato.estadoCocina === 'Cancelado') continue;
    const envio = envios.find((e) => e.enviadoEn === plato.enviadoEn);
    if (envio) envio.platos.push(plato);
    else envios.push({ enviadoEn: plato.enviadoEn, platos: [plato] });
  }
  return envios;
}

let actual: ComandaImpresa | null = null;
const oyentes = new Set<() => void>();

function cambiar(comanda: ComandaImpresa | null) {
  actual = comanda;
  oyentes.forEach((avisar) => avisar());
}

/**
 * Imprime lo que se acaba de enviar, según la respuesta del servidor. El backend devuelve los platos en orden de envío: el
 * último es el nuestro. Que nazca Listo dice que el local no tiene pantalla de cocina (RN-162); no se mira la sesión, que
 * puede llevar 15 minutos de retraso y dejaría una comanda sin salir. Con pantalla, o si solo van bebidas, no imprime.
 */
export function imprimirLoEnviado(pedido: PedidoDto) {
  const enviadoEn = pedido.detalles.at(-1)?.enviadoEn;
  const envio = enviosACocina(pedido).find((e) => e.enviadoEn === enviadoEn);
  if (envio?.platos.every((p) => p.estadoCocina === 'Listo')) {
    cambiar({ ...envio, pedido, reimpresion: false });
  }
}

export function reimprimir(pedido: PedidoDto, envio: Envio) {
  cambiar({ ...envio, pedido, reimpresion: true });
}

/** El papel ya salió (o se canceló): deja libre la zona de impresión para el siguiente ticket. */
export function terminarImpresion() {
  cambiar(null);
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
}

export function useComandaPorImprimir(): ComandaImpresa | null {
  return useSyncExternalStore(suscribir, () => actual);
}
