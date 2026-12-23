import type { PlatoCocinaDto } from '@/api/generado/modelos';

/** Datos de ejemplo de Cocina, tipados con los modelos generados (solo para los tests del módulo). */

export const ID_ANA = '0193c0de-0000-7000-8000-0000000000aa'; // la usuaria de crearAuth()

export function plato(id: string, cambios: Partial<PlatoCocinaDto> = {}): PlatoCocinaDto {
  return {
    id,
    pedidoId: 'pedido-12',
    pedidoNumero: 12,
    tipo: 'Salon',
    mesaNumero: 4,
    meseroId: ID_ANA,
    mesero: 'Ana Torres',
    productoId: 'producto-lomo',
    producto: 'Lomo saltado',
    cantidad: 1,
    nota: null,
    estado: 'Pendiente',
    creadoEn: '2026-12-22T18:00:00Z',
    iniciadoEn: null,
    listoEn: null,
    ...cambios,
  };
}
