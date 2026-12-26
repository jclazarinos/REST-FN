import type {
  AjusteDto,
  ComprobanteDto,
  CuentaDto,
  CuentasDelPedidoDto,
  PagoDto,
  PedidoDetalleDto,
  PedidoDto,
  TurnoDto,
} from '@/api/generado/modelos';

/** Datos de ejemplo de Caja, tipados con los modelos generados (solo para los tests del módulo). */
export function turno(cambios: Partial<TurnoDto> = {}): TurnoDto {
  return {
    id: 'turno-1',
    cajeroId: '0193c0de-0000-7000-8000-0000000000aa',
    cajero: 'Ana Torres',
    montoInicial: 200,
    abiertoEn: '2026-12-19T13:00:00Z',
    cerradoEn: null,
    abierto: true,
    totalCobrado: 350.5,
    efectivoEsperado: 320.5,
    montoDeclarado: null,
    diferencia: null,
    observaciones: null,
    totalesPorMetodo: [
      { metodo: 'Efectivo', pagos: 3, total: 120.5 },
      { metodo: 'Yape', pagos: 2, total: 230 },
    ],
    ajustes: [],
    ajustesPosteriores: [],
    atendido: {
      pedidos: 6,
      cancelados: 1,
      total: 400,
      cobradoAqui: 300.5,
      cobradoEnOtras: 60,
      pendiente: 39.5,
      cobradoDeOtros: 50,
    },
    ...cambios,
  };
}

export function plato(
  id: string,
  producto: string,
  cantidad: number,
  precio: number,
): PedidoDetalleDto {
  return {
    id,
    productoId: `prod-${id}`,
    producto,
    cantidad,
    precioUnitario: precio,
    importe: cantidad * precio,
    nota: null,
    estadoCocina: 'Entregado',
    motivoCancelacion: null,
    requiereCocina: true,
    enviadoEn: '2026-12-19T18:05:00Z',
  };
}

/** Pedido n.º 12 Por cobrar: 2 × Lomo saltado (64) + 1 × Ceviche (28) + 1 × Pisco sour (53.50) = 145.50. */
export function pedidoPorCobrar(cambios: Partial<PedidoDto> = {}): PedidoDto {
  return {
    id: 'pedido-12',
    fecha: '2026-12-19',
    numero: 12,
    tipo: 'Salon',
    estado: 'PorCobrar',
    mesaId: 'mesa-4',
    mesaNumero: 4,
    meseroId: 'm1',
    mesero: 'Luis Rojas',
    observaciones: null,
    subtotal: 145.5,
    descuento: 0,
    total: 145.5,
    creadoEn: '2026-12-19T18:05:00Z',
    detalles: [
      plato('det-1', 'Lomo saltado', 2, 32),
      plato('det-2', 'Ceviche', 1, 28),
      plato('det-3', 'Pisco sour', 1, 53.5),
    ],
    entrega: null,
    cliente: null,
    promocion: null,
    ...cambios,
  };
}

export function cuenta(numero: number, monto: number, cambios: Partial<CuentaDto> = {}): CuentaDto {
  // Como el backend (RN-125): un pago anulado aparece en la lista, pero no suma.
  const pagado = cambios.pagos?.filter((p) => !p.anuladoEn).reduce((s, p) => s + p.monto, 0) ?? 0;
  return {
    numero,
    etiqueta: null,
    monto,
    pagado,
    saldo: monto - pagado,
    estado: monto - pagado === 0 ? 'Pagada' : 'Pendiente',
    items: [],
    pagos: [],
    comprobantes: [],
    ...cambios,
  };
}

export function cuentas(
  lista: CuentaDto[],
  cambios: Partial<CuentasDelPedidoDto> = {},
): CuentasDelPedidoDto {
  const total = lista.length ? lista.reduce((s, c) => s + c.monto, 0) : 145.5;
  const pagado = lista.reduce((s, c) => s + c.pagado, 0);
  return {
    pedidoId: 'pedido-12',
    estado: lista.length && lista.every((c) => c.estado === 'Pagada') ? 'Pagado' : 'PorCobrar',
    modo: lista.length > 1 ? 'PartesIguales' : 'Unica',
    total,
    pagado,
    saldo: total - pagado,
    cuentas: lista,
    ...cambios,
  };
}

export function pago(
  id: string,
  metodo: PagoDto['metodo'],
  monto: number,
  cambios: Partial<PagoDto> = {},
): PagoDto {
  return {
    id,
    metodo,
    monto,
    referencia: null,
    turnoCajaId: 'turno-1',
    turnoAbierto: true,
    creadoEn: '2026-12-19T20:00:00Z',
    anuladoEn: null,
    motivoAnulacion: null,
    ajuste: null,
    ...cambios,
  };
}

/** Un ajuste de método (CU-64) para PagoDto.ajuste o TurnoDto.ajustes. */
export function ajuste(cambios: Partial<AjusteDto> = {}): AjusteDto {
  return {
    id: 'ajuste-1',
    pagoId: 'pago-1',
    turnoCajaId: 'turno-2',
    metodoOrigen: 'Efectivo',
    metodoDestino: 'Yape',
    monto: 25,
    motivo: 'Era Yape, se marcó Efectivo',
    registradoPorId: 'admin-1',
    registradoPor: 'Rosa Díaz',
    creadoEn: '2026-12-20T14:10:00Z',
    ...cambios,
  };
}

export function comprobante(cambios: Partial<ComprobanteDto> = {}): ComprobanteDto {
  return {
    id: 'comp-1',
    tipo: 'Boleta',
    serie: 'B001',
    correlativo: 123,
    numero: 'B001-123',
    pedidoId: 'pedido-12',
    cuentaNumero: 1,
    clienteTipoDoc: 'Ninguno',
    clienteNumDoc: null,
    clienteNombre: null,
    clienteDireccion: null,
    descuento: 0,
    opGravada: 123.31,
    igv: 22.19,
    total: 145.5,
    estado: 'Emitido',
    motivoAnulacion: null,
    estadoSunat: 'Aceptado',
    bajaPendiente: false,
    entornoSunat: 'Beta',
    enlacePdf: null,
    hash: 'abc123hash',
    creadoEn: '2026-12-19T20:05:00Z',
    emisor: null,
    lineas: [
      { descripcion: 'Lomo saltado', cantidad: 2, precioUnitario: 32, total: 64 },
      { descripcion: 'Ceviche', cantidad: 1, precioUnitario: 28, total: 28 },
      { descripcion: 'Pisco sour', cantidad: 1, precioUnitario: 53.5, total: 53.5 },
    ],
    envios: [],
    ...cambios,
  };
}
