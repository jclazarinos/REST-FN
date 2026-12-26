import type {
  CartaDto,
  ItemCartaDto,
  MesaDto,
  PedidoActivoMesaDto,
  PedidoDetalleDto,
  PedidoDto,
  PedidoResumenDto,
} from '@/api/generado/modelos';

/** Datos de ejemplo del Salón, tipados con los modelos generados (solo para los tests del módulo). */

export const ID_ANA = '0193c0de-0000-7000-8000-0000000000aa'; // la usuaria de crearAuth()

export function mesa(numero: number, cambios: Partial<MesaDto> = {}): MesaDto {
  return {
    id: `mesa-${numero}`,
    numero,
    capacidad: 4,
    zona: 'Salón principal',
    activa: true,
    pedidoActivoId: null,
    pedidoActivo: null,
    proximaReserva: null,
    ocupada: false,
    version: 7,
    ...cambios,
  };
}

export function resumenActivo(cambios: Partial<PedidoActivoMesaDto> = {}): PedidoActivoMesaDto {
  return {
    id: 'pedido-12',
    numero: 12,
    estado: 'Abierto',
    meseroId: ID_ANA,
    mesero: 'Ana Torres',
    total: 58.5,
    platosListos: 0,
    ...cambios,
  };
}

/** Mesa ocupada con su resumen visible (pedido propio, o sesión con pedidos.ver_todos). */
export function mesaOcupada(numero: number, resumen: Partial<PedidoActivoMesaDto> = {}): MesaDto {
  const pedidoActivo = resumenActivo(resumen);
  return mesa(numero, { pedidoActivoId: pedidoActivo.id, pedidoActivo, ocupada: true });
}

/** Mesa ocupada por otro mesero, vista sin pedidos.ver_todos: el backend no manda el resumen (RN-32). */
export function mesaAjena(numero: number): MesaDto {
  return mesa(numero, { pedidoActivoId: `pedido-de-otro-${numero}`, ocupada: true });
}

export function producto(nombre: string, precio: number, cambios: Partial<ItemCartaDto> = {}) {
  return {
    productoId: `prod-${nombre.toLowerCase().replace(/\s+/g, '-')}`,
    nombre,
    descripcion: null,
    precio,
    agotado: false,
    requiereCocina: true,
    ...cambios,
  } satisfies ItemCartaDto;
}

export const lomo = producto('Lomo saltado', 32);
export const ceviche = producto('Ceviche', 28);
export const chicha = producto('Chicha morada', 6, { requiereCocina: false });
export const causa = producto('Causa limeña', 18, { agotado: true });

export function carta(): CartaDto {
  return {
    localId: 'local-1',
    fecha: '2026-12-19',
    categorias: [
      { id: 'cat-bebidas', nombre: 'Bebidas', orden: 2, productos: [chicha] },
      { id: 'cat-fondos', nombre: 'Fondos', orden: 1, productos: [lomo, ceviche, causa] },
    ],
  };
}

export function detalle(cambios: Partial<PedidoDetalleDto> = {}): PedidoDetalleDto {
  return {
    id: 'det-1',
    productoId: lomo.productoId,
    producto: lomo.nombre,
    cantidad: 1,
    precioUnitario: 32,
    importe: 32,
    nota: null,
    estadoCocina: 'Pendiente',
    motivoCancelacion: null,
    requiereCocina: true,
    enviadoEn: '2026-12-19T18:05:00Z',
    ...cambios,
  };
}

export function pedido(cambios: Partial<PedidoDto> = {}): PedidoDto {
  const detalles = cambios.detalles ?? [detalle()];
  const subtotal = detalles
    .filter((d) => d.estadoCocina !== 'Cancelado')
    .reduce((s, d) => s + d.importe, 0);
  return {
    id: 'pedido-12',
    fecha: '2026-12-19',
    numero: 12,
    tipo: 'Salon',
    estado: 'Abierto',
    mesaId: 'mesa-4',
    mesaNumero: 4,
    meseroId: ID_ANA,
    mesero: 'Ana Torres',
    observaciones: null,
    subtotal,
    descuento: 0,
    total: subtotal,
    creadoEn: '2026-12-19T18:05:00Z',
    entrega: null,
    cliente: null,
    promocion: null,
    ...cambios,
    detalles,
  };
}

export function resumen(numero: number, cambios: Partial<PedidoResumenDto> = {}): PedidoResumenDto {
  return {
    id: `pedido-${numero}`,
    fecha: '2026-12-19',
    numero,
    tipo: 'Salon',
    estado: 'Abierto',
    mesaId: 'mesa-4',
    mesaNumero: 4,
    meseroId: ID_ANA,
    mesero: 'Ana Torres',
    cantidadPlatos: 3,
    subtotal: 70,
    descuento: 0,
    total: 70,
    creadoEn: '2026-12-19T18:05:00Z',
    ...cambios,
  };
}
