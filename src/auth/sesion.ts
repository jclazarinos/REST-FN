import { useSyncExternalStore } from 'react';
import type { AuthResponse, LocalDisponibleDto, UsuarioDto } from '@/api/generado/modelos';

/**
 * RF-01: dónde vive la sesión.
 *  - Access token (15 min): SOLO en memoria (esta variable del módulo). Nunca se guarda en el navegador.
 *  - Refresh token (7 días): en localStorage, para sobrevivir a una recarga. Es el único dato persistente.
 * Compromiso conocido: localStorage es legible por un script inyectado (XSS). Se mitiga sin
 * dangerouslySetInnerHTML (regla de ESLint) y con una CSP estricta en producción.
 *
 * Es un store mínimo (sin Context): el mutator HTTP lo lee fuera de React, y los componentes
 * se suscriben con useSesion() (useSyncExternalStore).
 */

export const CLAVE_REFRESH = 'restsistem.refreshToken';

export interface Sesion {
  accessToken: string;
  accessTokenExpiraEn: string;
  usuario: UsuarioDto;
  esSuperAdmin: boolean;
  /** null: tiene varios locales y aún no eligió (→ /elegir-local). */
  local: LocalDisponibleDto | null;
  localesDisponibles: LocalDisponibleDto[];
  permisos: string[];
}

let actual: Sesion | null = null;
const oyentes = new Set<() => void>();

function avisar() {
  for (const oyente of oyentes) oyente();
}

/** Guarda la sesión que devuelve login, refresh o cambiar-local (todas responden AuthResponse). */
export function iniciarSesion(auth: AuthResponse) {
  // Lista blanca: si AuthResponse crece, nada nuevo entra a la sesión sin decidirlo aquí.
  actual = {
    accessToken: auth.accessToken,
    accessTokenExpiraEn: auth.accessTokenExpiraEn,
    usuario: auth.usuario,
    esSuperAdmin: auth.esSuperAdmin,
    local: auth.local,
    localesDisponibles: auth.localesDisponibles,
    permisos: auth.permisos,
  };
  localStorage.setItem(CLAVE_REFRESH, auth.refreshToken);
  avisar();
}

/** Borra todo rastro local de la sesión (PA-04 agrega el logout en el backend y la caché). */
export function cerrarSesion() {
  actual = null;
  localStorage.removeItem(CLAVE_REFRESH);
  avisar();
}

export function sesionActual(): Sesion | null {
  return actual;
}

export function accessToken(): string | null {
  return actual?.accessToken ?? null;
}

export function refreshToken(): string | null {
  return localStorage.getItem(CLAVE_REFRESH);
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

/** La sesión actual; el componente se vuelve a pintar cuando cambia. */
export function useSesion(): Sesion | null {
  return useSyncExternalStore(suscribir, sesionActual, sesionActual);
}
