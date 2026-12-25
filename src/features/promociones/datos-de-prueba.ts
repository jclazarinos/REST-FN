import type { PromocionDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localMiraflores, localPrincipal } from '@/test/datos';

export const urlPromociones = `${config.apiUrl}/api/promociones`;

/** Un dueño con dos locales. */
export function duenio(locales = [localPrincipal, localMiraflores]) {
  iniciarSesion(crearAuth({ permisos: ['promociones.gestionar'], localesDisponibles: locales }));
}

export function promocion(cambios: Partial<PromocionDto> = {}): PromocionDto {
  return {
    id: 'promo-1',
    nombre: 'Fin de año',
    descripcion: null,
    tipoDescuento: 'Porcentaje',
    valor: 20,
    vigenteDesde: '2026-12-01',
    vigenteHasta: '2099-12-31',
    dirigidaA: 'Todos',
    activa: true,
    situacion: 'Vigente',
    usada: false,
    sedes: [{ localId: localPrincipal.id, nombre: localPrincipal.nombre }],
    creadoEn: '2026-12-01T12:00:00Z',
    version: 7,
    ...cambios,
  };
}
