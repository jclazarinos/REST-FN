import { http, HttpResponse } from 'msw';
import type { CategoriaDto, ProductoDetalleDto, ProductoDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localMiraflores, localPrincipal } from '@/test/datos';
import { servidor } from '@/test/servidor';

export const urlProductos = `${config.apiUrl}/api/productos`;
export const urlCategorias = `${config.apiUrl}/api/categorias`;

/** Un dueño con dos locales: está en Local principal. */
export function duenio() {
  iniciarSesion(
    crearAuth({
      permisos: ['carta.gestionar'],
      localesDisponibles: [localPrincipal, localMiraflores],
    }),
  );
}

export function crearCategoria(cambios: Partial<CategoriaDto> = {}): CategoriaDto {
  return {
    id: 'cat-fondos',
    nombre: 'Fondos',
    descripcion: 'Platos principales',
    orden: 2,
    activa: true,
    creadoEn: '2026-12-01T12:00:00Z',
    actualizadoEn: null,
    ...cambios,
  };
}

export const entradas = crearCategoria({
  id: 'cat-entradas',
  nombre: 'Entradas',
  descripcion: null,
  orden: 1,
});
export const temporada = crearCategoria({
  id: 'cat-temporada',
  nombre: 'Temporada',
  descripcion: null,
  orden: 9,
  activa: false,
});

export function crearProducto(cambios: Partial<ProductoDto> = {}): ProductoDto {
  return {
    id: 'prod-lomo',
    categoriaId: 'cat-fondos',
    categoria: 'Fondos',
    nombre: 'Lomo saltado',
    descripcion: 'Con papas',
    precioBase: 32,
    requiereCocina: true,
    activo: true,
    sedes: 1,
    creadoEn: '2026-12-01T12:00:00Z',
    actualizadoEn: null,
    ...cambios,
  };
}

/** Publicado solo en Local principal, a un precio distinto del base. */
export function crearDetalle(cambios: Partial<ProductoDetalleDto> = {}): ProductoDetalleDto {
  return {
    ...crearProducto(),
    sedes: [{ localId: localPrincipal.id, local: 'Local principal', precio: 35, visible: true }],
    version: 7,
    ...cambios,
  };
}

export function problema(status: number, cuerpo: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** GET /api/categorias responde siempre estas. */
export function conCategorias(items: CategoriaDto[] = [entradas, crearCategoria(), temporada]) {
  servidor.use(
    http.get(urlCategorias, () =>
      HttpResponse.json({ items, pagina: 1, tamano: 100, total: items.length }),
    ),
  );
}
