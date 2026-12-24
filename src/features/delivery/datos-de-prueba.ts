import type { EntregaResumenDto } from '@/api/generado/modelos';

/** Datos de ejemplo de Delivery, tipados con los modelos generados (solo para los tests del módulo). */
export function resumen(
  numero: number,
  cambios: Partial<EntregaResumenDto> = {},
): EntregaResumenDto {
  return {
    pedidoId: `pedido-${numero}`,
    fecha: '2026-12-18',
    numero,
    estadoPedido: 'Abierto',
    estado: 'Pendiente',
    direccion: 'Av. Larco 345, Miraflores',
    nombreContacto: 'Carla Vega',
    telefonoContacto: '987 654 321',
    proveedor: 'InDrive',
    costoEnvio: null,
    platosEnCocina: 0,
    total: 64,
    creadoEn: '2026-12-19T01:10:00Z',
    despachadoEn: null,
    entregadoEn: null,
    ...cambios,
  };
}
