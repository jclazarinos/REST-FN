import type { EntregaDto, EntregaResumenDto, PedidoDto } from '@/api/generado/modelos';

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

/** El delivery n.º 9 de Carla Vega: 2 × Lomo saltado (64), listo y sin despachar. */
export function delivery(
  cambios: Partial<PedidoDto> = {},
  entrega: Partial<EntregaDto> = {},
): PedidoDto {
  return {
    id: 'pedido-9',
    fecha: '2026-12-24',
    numero: 9,
    tipo: 'Delivery',
    estado: 'Abierto',
    mesaId: null,
    mesaNumero: null,
    meseroId: 'otro-cajero',
    mesero: 'Luis Rojas',
    observaciones: null,
    subtotal: 64,
    descuento: 0,
    total: 64,
    creadoEn: '2026-12-24T18:05:00Z',
    detalles: [
      {
        id: 'det-1',
        productoId: 'p-lomo',
        producto: 'Lomo saltado',
        cantidad: 2,
        precioUnitario: 32,
        importe: 64,
        nota: null,
        estadoCocina: 'Listo',
        motivoCancelacion: null,
        requiereCocina: true,
        enviadoEn: '2026-12-19T18:05:00Z',
      },
    ],
    cliente: null,
    promocion: null,
    ...cambios,
    entrega: {
      id: 'entrega-9',
      estado: 'Pendiente',
      direccion: 'Av. Larco 345',
      referencia: 'Puerta verde',
      nombreContacto: 'Carla Vega',
      telefonoContacto: '987 654 321',
      proveedor: 'InDrive',
      costoEnvio: null,
      motivoFallo: null,
      despachadoEn: null,
      entregadoEn: null,
      ...entrega,
    },
  };
}
