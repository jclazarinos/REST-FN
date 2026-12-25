import type { ClienteDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';

export const urlClientes = `${config.apiUrl}/api/clientes`;

/** Gestiona clientes y emite comprobantes, pero no ve la lista de usuarios. */
export const entrarCajero = () => iniciarSesion(crearAuth({ permisos: permisosDeRol.cajero }));

export function cliente(cambios: Partial<ClienteDto> = {}): ClienteDto {
  return {
    id: 'cli-1',
    tipo: 'Cliente',
    tipoDoc: 'DNI',
    numDoc: '12345678',
    nombres: 'Rosa Quispe',
    telefono: '987654321',
    email: null,
    fechaNacimiento: null,
    aceptaPromociones: false,
    consentimientoEn: null,
    usuarioId: null,
    usuario: null,
    anonimizado: false,
    creadoEn: '2026-12-01T12:00:00Z',
    version: 7,
    ...cambios,
  };
}
