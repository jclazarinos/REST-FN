import type { AuthResponse, LocalDisponibleDto } from '@/api/generado/modelos';

export const localPrincipal: LocalDisponibleDto = {
  id: '0193c0de-0000-7000-8000-000000000001',
  nombre: 'Local principal',
  rol: 'Mesero',
  deliveryHabilitado: true,
  reservasHabilitadas: true,
  pantallaCocina: true, // al revés que en la realidad (RN-162): casi todos los tests usan la cola de cocina
};

export const localMiraflores: LocalDisponibleDto = {
  id: '0193c0de-0000-7000-8000-000000000002',
  nombre: 'Miraflores',
  rol: 'Cajero',
  deliveryHabilitado: false,
  reservasHabilitadas: false,
  pantallaCocina: true,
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

/**
 * Permisos de los roles base, copiados de SemillaSeguridad.RolesBase del backend (RN-112).
 * Si el backend cambia un rol base, actualízalo aquí: los tests del menú dependen de esto.
 */
export const permisosDeRol = {
  administradorLocal: [
    'usuarios.gestionar',
    'carta.disponibilidad',
    'mesas.gestionar',
    'pedidos.crear',
    'pedidos.ver_todos',
    'pedidos.cancelar',
    'pedidos.anular_plato',
    'pedidos.aplicar_descuento',
    'cocina.ver',
    'cocina.actualizar',
    'delivery.gestionar',
    'caja.operar',
    'caja.ver_cierres',
    'pagos.registrar',
    'pagos.anular',
    'cuentas.dividir',
    'comprobantes.emitir',
    'comprobantes.anular',
    'reportes.ver',
    'clientes.gestionar',
    'promociones.aplicar',
    'reservas.gestionar',
    'inventario.operar',
  ],
  mesero: ['pedidos.crear', 'cuentas.dividir', 'cocina.ver'],
  cocinero: ['cocina.ver', 'cocina.actualizar', 'carta.disponibilidad'],
  cajero: [
    'pedidos.crear',
    'pedidos.ver_todos',
    'pedidos.anular_plato',
    'delivery.gestionar',
    'caja.operar',
    'pagos.registrar',
    'cuentas.dividir',
    'comprobantes.emitir',
    'clientes.gestionar',
    'promociones.aplicar',
    'reservas.gestionar',
  ],
} satisfies Record<string, string[]>;
