import type { Permiso } from '@/compartido/permisos';
import { useSesion, type Sesion } from './sesion';

/** RF-03: el super admin (claim `sa`) pasa todo; el resto, solo los permisos de su rol en el local de la sesión. */
export function tienePermiso(sesion: Sesion | null, permiso: Permiso): boolean {
  return !!sesion && (sesion.esSuperAdmin || sesion.permisos.includes(permiso));
}

export function useTienePermiso(permiso: Permiso): boolean {
  return tienePermiso(useSesion(), permiso);
}
