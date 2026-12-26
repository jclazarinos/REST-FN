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
/**
 * Por qué se cerró la última sesión de esta página: la persona salió, o venció (falló el refresh o cambiar-local con
 * 401). null: aún no se cerró ninguna (recién abierta) o hay una sesión activa.
 */
let ultimoCierre: 'voluntario' | 'vencida' | null = null;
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
  ultimoCierre = null;
  localStorage.setItem(CLAVE_REFRESH, auth.refreshToken);
  avisar();
  canal?.postMessage({ tipo: 'sesion', sesion: actual } satisfies MensajeSesion);
}

/**
 * Borra todo rastro local de la sesión, en esta y en las otras pestañas (PA-04 agrega el logout en el backend).
 * `voluntario`: la persona salió. Entonces el login no recuerda la página de origen (en un equipo compartido, la
 * siguiente persona no debe caer en la del anterior); si la sesión venció, sí la recuerda para volver allí.
 */
export function cerrarSesion({ voluntario = false }: { voluntario?: boolean } = {}) {
  actual = null;
  ultimoCierre = voluntario ? 'voluntario' : 'vencida';
  localStorage.removeItem(CLAVE_REFRESH);
  avisar();
  canal?.postMessage({ tipo: 'cerrada', voluntario } satisfies MensajeSesion);
}

export function fueCierreVoluntario(): boolean {
  return ultimoCierre === 'voluntario';
}

/**
 * Deja la sesión como en una página recién abierta: sin sesión, sin refresh token y sin un cierre anterior que
 * recordar. No avisa a otras pestañas (no es un cierre). Solo para los tests, entre un caso y otro: cerrarSesion()
 * dejaría "vencida" y el siguiente test arrancaría como si una sesión hubiera expirado.
 */
export function reiniciarSesionDePrueba() {
  actual = null;
  ultimoCierre = null;
  localStorage.removeItem(CLAVE_REFRESH);
  avisar();
}

/** La última sesión de esta página se cerró sin que la persona saliera: el login lo avisa. */
export function sesionVencio(): boolean {
  return ultimoCierre === 'vencida';
}

// ---------- Pestañas (RF-02) ----------
// Todas las pestañas comparten el refresh token (localStorage), pero cada una tiene su access token en memoria.
// Cuando una inicia, renueva o cierra la sesión, avisa a las demás por BroadcastChannel (mismo origen, de memoria
// a memoria: el access token no se guarda en ningún almacén, RF-01). Así otra pestaña usa el token recién obtenido
// en lugar de gastar el refresh token viejo, que el backend ya revocó.

type MensajeSesion = { tipo: 'sesion'; sesion: Sesion } | { tipo: 'cerrada'; voluntario: boolean };

export const NOMBRE_CANAL = 'restsistem.sesion';

const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NOMBRE_CANAL);
canal?.addEventListener('message', (evento: MessageEvent<MensajeSesion>) => {
  const mensaje = evento.data;
  if (mensaje?.tipo === 'sesion' && mensaje.sesion?.accessToken) {
    actual = mensaje.sesion; // sin volver a avisar: el mensaje ya vino de otra pestaña
    avisar();
  } else if (mensaje?.tipo === 'cerrada') {
    actual = null;
    ultimoCierre = mensaje.voluntario === true ? 'voluntario' : 'vencida';
    avisar();
  }
});
// En Node (tests) un canal abierto mantiene vivo el proceso; en el navegador unref no existe.
(canal as { unref?: () => void } | null)?.unref?.();

export function sesionActual(): Sesion | null {
  return actual;
}

export function accessToken(): string | null {
  return actual?.accessToken ?? null;
}

export function refreshToken(): string | null {
  return localStorage.getItem(CLAVE_REFRESH);
}

/**
 * Avisa de cada cambio de la sesión (iniciar, renovar, cambiar de local, cerrar; también los que llegan de otra
 * pestaña). El oyente corre en el acto, antes de que React vuelva a pintar. Devuelve la función para desuscribirse.
 */
export function suscribirSesion(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

/** La sesión actual; el componente se vuelve a pintar cuando cambia. */
export function useSesion(): Sesion | null {
  return useSyncExternalStore(suscribirSesion, sesionActual, sesionActual);
}

/**
 * RN-162: el local de la sesión tiene pantalla de cocina. Apagada (lo normal), la comanda solo se imprime y nadie marca
 * platos listos. Solo decide qué se muestra; se pone al día al renovar la sesión.
 */
export function usePantallaCocina(): boolean {
  return useSesion()?.local?.pantallaCocina ?? false;
}
