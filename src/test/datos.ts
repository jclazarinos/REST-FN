import type { AuthResponse, LocalDisponibleDto } from '@/api/generado/modelos';

export const localPrincipal: LocalDisponibleDto = {
  id: '0193c0de-0000-7000-8000-000000000001',
  nombre: 'Local principal',
  rol: 'Mesero',
};

export const localMiraflores: LocalDisponibleDto = {
  id: '0193c0de-0000-7000-8000-000000000002',
  nombre: 'Miraflores',
  rol: 'Cajero',
};

/** Respuesta de login/refresh de ejemplo: una persona con un solo local (ya elegido). */
export function crearAuth(cambios: Partial<AuthResponse> = {}): AuthResponse {
  return {
    accessToken: 'access-token-de-prueba',
    accessTokenExpiraEn: '2026-12-17T05:00:00Z',
    refreshToken: 'refresh-token-de-prueba',
    refreshTokenExpiraEn: '2026-12-24T05:00:00Z',
    usuario: {
      id: '0193c0de-0000-7000-8000-0000000000aa',
      nombre: 'Ana Torres',
      email: 'ana@restsistem.local',
      esSuperAdmin: false,
      activo: true,
      creadoEn: '2026-12-01T12:00:00Z',
    },
    esSuperAdmin: false,
    local: localPrincipal,
    localesDisponibles: [localPrincipal],
    permisos: ['pedidos.crear'],
    ...cambios,
  };
}
