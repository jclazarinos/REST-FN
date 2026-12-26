import { HttpResponse } from 'msw';
import type { InsumoDto, MovimientoInventarioDto, RecetaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';

export const urlInventario = `${config.apiUrl}/api/inventario`;
export const urlInsumos = `${urlInventario}/insumos`;
export const urlReceta = `${config.apiUrl}/api/productos/prod-1/receta`;

/** Mueve el stock de su local, pero no crea insumos ni recetas. */
export const encargado = () =>
  iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));
export const conPermisos = (...permisos: string[]) => iniciarSesion(crearAuth({ permisos }));

export function insumo(cambios: Partial<InsumoDto> = {}): InsumoDto {
  return {
    id: 'ins-carne',
    nombre: 'Carne',
    unidad: 'Gramo',
    activo: true,
    stock: 5000,
    stockMinimo: 1000,
    costo: 0.032,
    bajoMinimo: false,
    version: 3,
    ...cambios,
  };
}
export const papa = insumo({
  id: 'ins-papa',
  nombre: 'Papa',
  stock: 800,
  stockMinimo: 2000,
  costo: 0,
  bajoMinimo: true,
});
export const gaseosa = insumo({
  id: 'ins-gaseosa',
  nombre: 'Gaseosa',
  unidad: 'Unidad',
  stock: -2,
  stockMinimo: 0,
  costo: 2.5,
  bajoMinimo: true,
});

export function movimiento(
  cambios: Partial<MovimientoInventarioDto> = {},
): MovimientoInventarioDto {
  return {
    id: 'mov-1',
    insumoId: 'ins-carne',
    insumo: 'Carne',
    unidad: 'Gramo',
    tipo: 'Compra',
    cantidad: 5000,
    stockResultante: 5000,
    costoUnitario: 0.032,
    motivo: 'Mercado, boleta 001-234',
    usuario: 'Ana Torres',
    creadoEn: '2026-12-20T01:30:00Z',
    ...cambios,
  };
}

export const receta = (cambios: Partial<RecetaDto> = {}): RecetaDto => ({
  productoId: 'prod-1',
  producto: 'Lomo saltado',
  items: [{ insumoId: 'ins-carne', insumo: 'Carne', unidad: 'Gramo', cantidad: 200 }],
  version: 7,
  ...cambios,
});

export const pagina = <T>(items: T[], total = items.length) =>
  HttpResponse.json({ items, pagina: 1, tamano: 20, total });

export const problema = (status: number, cuerpo: Record<string, unknown> = {}) =>
  HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
