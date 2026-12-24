import { HttpResponse } from 'msw';
import type { AsignacionDto, RolAsignableDto, UsuarioDetalleDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localMiraflores, localPrincipal, permisosDeRol } from '@/test/datos';

export const urlUsuarios = `${config.apiUrl}/api/usuarios`;

export const rolMesero: RolAsignableDto = {
  id: 'rol-mesero',
  nombre: 'Mesero',
  descripcion: 'Toma pedidos en el salón.',
};
export const rolCajero: RolAsignableDto = {
  id: 'rol-cajero',
  nombre: 'Cajero',
  descripcion: 'Cobra y cierra su caja.',
};

export const enPrincipal: AsignacionDto = {
  localId: localPrincipal.id,
  local: 'Local principal',
  rolId: rolMesero.id,
  rol: 'Mesero',
  activo: true,
};
export const enMiraflores: AsignacionDto = {
  localId: localMiraflores.id,
  local: 'Miraflores',
  rolId: rolCajero.id,
  rol: 'Cajero',
  activo: true,
};

export function crearPersona(cambios: Partial<UsuarioDetalleDto> = {}): UsuarioDetalleDto {
  return {
    id: 'per-rosa',
    nombre: 'Rosa Quispe',
    email: 'rosa@restsistem.local',
    esSuperAdmin: false,
    activo: true,
    creadoEn: '2026-12-01T12:00:00Z',
    locales: [enPrincipal],
    ...cambios,
  };
}

export const entrarAdministrador = () =>
  iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));

export const entrarSuperAdmin = () =>
  iniciarSesion(
    crearAuth({
      esSuperAdmin: true,
      permisos: [],
      local: { ...localPrincipal, rol: null },
      localesDisponibles: [localPrincipal, localMiraflores],
    }),
  );

export function problema(status: number, cuerpo: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}
