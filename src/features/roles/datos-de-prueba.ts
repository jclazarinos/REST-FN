import { HttpResponse } from 'msw';
import type { PermisoDto, RolDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth } from '@/test/datos';

export const urlRoles = `${config.apiUrl}/api/roles`;
export const urlPermisos = `${config.apiUrl}/api/permisos`;

/** Parte del catálogo del backend, en su orden (por módulo). */
export const catalogo: PermisoDto[] = [
  { codigo: 'roles.gestionar', modulo: 'Acceso', descripcion: 'Crear roles y elegir sus permisos' },
  { codigo: 'caja.operar', modulo: 'Caja', descripcion: 'Abrir y cerrar su turno de caja' },
  { codigo: 'pagos.anular', modulo: 'Caja', descripcion: 'Anular o ajustar un pago' },
  { codigo: 'pagos.registrar', modulo: 'Caja', descripcion: 'Registrar pagos' },
  { codigo: 'cocina.ver', modulo: 'Cocina', descripcion: 'Ver la cola de cocina' },
];

/** El dueño: super admin, tiene todos los permisos. */
export const entrarDuenio = () => iniciarSesion(crearAuth({ esSuperAdmin: true, permisos: [] }));

/** Alguien que gestiona roles sin ser super admin. */
export const entrarGestor = (...otros: string[]) =>
  iniciarSesion(crearAuth({ permisos: ['roles.gestionar', ...otros] }));

/** Por defecto, un rol propio (no base) y sin asignar. */
export function crearRol(cambios: Partial<RolDto> = {}): RolDto {
  return {
    id: 'rol-1',
    nombre: 'Encargado',
    descripcion: 'Turno de noche',
    esSistema: false,
    codigo: null,
    permisos: ['caja.operar', 'pagos.registrar'],
    asignaciones: 0,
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
