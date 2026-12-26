import { HttpResponse } from 'msw';
import type { LocalDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localPrincipal } from '@/test/datos';

export const urlLocales = `${config.apiUrl}/api/locales`;

export function duenio() {
  iniciarSesion(crearAuth({ permisos: ['locales.gestionar'] }));
}

/** Por defecto NO es el local de la sesión (ese es `localPrincipal`). */
export function crearLocal(cambios: Partial<LocalDto> = {}): LocalDto {
  return {
    id: '0193c0de-0000-7000-8000-00000000000b',
    nombre: 'Barranco',
    direccion: 'Av. Grau 200, Barranco',
    telefono: '014440000',
    codigoSunat: '0003',
    deliveryHabilitado: false,
    reservasHabilitadas: true,
    pantallaCocina: false,
    activo: true,
    creadoEn: '2026-12-01T12:00:00Z',
    actualizadoEn: null,
    version: 7,
    ...cambios,
  };
}

export const elDeLaSesion = (cambios: Partial<LocalDto> = {}) =>
  crearLocal({ id: localPrincipal.id, nombre: localPrincipal.nombre, ...cambios });

export function problema(status: number, cuerpo: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}
