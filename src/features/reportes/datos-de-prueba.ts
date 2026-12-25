import type {
  ResumenVentasDto,
  VentaCajaDto,
  VentaMeseroDto,
  VentaProductoDto,
} from '@/api/generado/modelos';
import { config } from '@/compartido/config';

export const urlVentas = `${config.apiUrl}/api/reportes/ventas`;
export const urlProductos = `${config.apiUrl}/api/reportes/productos`;
export const urlMeseros = `${config.apiUrl}/api/reportes/meseros`;
export const urlCajas = `${config.apiUrl}/api/reportes/cajas`;

/** 24/12/2026 a las 20:00 en Lima: en UTC ya es 25. */
export const AHORA = new Date('2026-12-25T01:00:00Z');
export const HOY = '2026-12-24';

/** Tres días, el del medio sin ventas. Todas las secciones suman 300 (RN-98). */
export function ventas(cambios: Partial<ResumenVentasDto> = {}): ResumenVentasDto {
  return {
    desde: '2026-12-22',
    hasta: HOY,
    total: 300,
    pedidos: 8,
    ticketPromedio: 37.5,
    bruto: 320,
    descuentos: 20,
    cancelados: 2,
    porDia: [
      { fecha: '2026-12-22', pedidos: 5, total: 200 },
      { fecha: HOY, pedidos: 3, total: 100 },
    ],
    porTipo: [
      { tipo: 'Salon', pedidos: 6, total: 225 },
      { tipo: 'ParaLlevar', pedidos: 2, total: 75 },
    ],
    porMetodo: [
      { metodo: 'Efectivo', pagos: 7, total: 270 },
      { metodo: 'Yape', pagos: 0, total: 30 },
    ],
    ...cambios,
  };
}

export const SIN_VENTAS = ventas({
  total: 0,
  pedidos: 0,
  ticketPromedio: 0,
  bruto: 0,
  descuentos: 0,
  porDia: [],
  porTipo: [],
  porMetodo: [],
});

export const PRODUCTOS: VentaProductoDto[] = [
  { productoId: 'p-1', producto: 'Lomo saltado', cantidad: 1200, importe: 240 },
  { productoId: 'p-2', producto: 'Chicha morada', cantidad: 16, importe: 80 },
];

export const MESEROS: VentaMeseroDto[] = [
  { meseroId: 'm-1', mesero: 'Luis Rojas', pedidos: 6, total: 210, ticketPromedio: 35 },
  { meseroId: 'm-2', mesero: 'Eva Díaz', pedidos: 2, total: 90, ticketPromedio: 45 },
];

/** Las dos columnas suman 300, como el resumen. La última fila: pedidos anteriores a la caja de referencia. */
export const CAJAS: VentaCajaDto[] = [
  {
    turnoId: 't-2',
    cajero: 'Ana Torres',
    abiertoEn: '2026-12-24T13:00:00Z',
    pedidos: 5,
    atendido: 200,
    cobrado: 90,
  },
  {
    turnoId: 't-1',
    cajero: 'Eva Díaz',
    abiertoEn: '2026-12-23T13:00:00Z',
    pedidos: 0,
    atendido: 0,
    cobrado: 210,
  },
  { turnoId: null, cajero: null, abiertoEn: null, pedidos: 3, atendido: 100, cobrado: 0 },
];
