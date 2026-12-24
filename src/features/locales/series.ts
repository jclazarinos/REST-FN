import type { TipoComprobante } from '@/api/generado/modelos';

export interface TipoDeSerie {
  tipo: TipoComprobante;
  texto: string;
  /** Dentro de una frase: "Crear serie de boleta". */
  enFrase: string;
  ejemplo: string;
  /** RN-89: la letra con la que SUNAT exige que empiece. La nota de venta es interna: cualquiera. */
  prefijo?: string;
}

export const TIPOS_DE_SERIE: TipoDeSerie[] = [
  { tipo: 'NotaVenta', texto: 'Nota de venta', enFrase: 'nota de venta', ejemplo: 'NV01' },
  { tipo: 'Boleta', texto: 'Boleta', enFrase: 'boleta', ejemplo: 'B001', prefijo: 'B' },
  { tipo: 'Factura', texto: 'Factura', enFrase: 'factura', ejemplo: 'F001', prefijo: 'F' },
];
