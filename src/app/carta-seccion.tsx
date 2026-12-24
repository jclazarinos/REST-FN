import { Permisos } from '@/compartido/permisos';
import { useTienePermiso } from '@/features/auth';
import { CartaPagina } from '@/features/carta';
import { ProximamentePagina } from './proximamente-pagina';
import { SECCIONES } from './secciones';

const seccion = SECCIONES.find((s) => s.ruta === '/carta')!;

/**
 * /carta: la carta maestra (PA-28) es de los dueños. Quien solo marca agotados (carta.disponibilidad) tendrá su pantalla
 * en Gestión del local (CU-13): mientras tanto, "próximamente".
 */
export function CartaSeccion() {
  return useTienePermiso(Permisos.CartaGestionar) ? (
    <CartaPagina />
  ) : (
    <ProximamentePagina seccion={seccion} />
  );
}
