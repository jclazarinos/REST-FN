import { Permisos } from '@/compartido/permisos';
import { useTienePermiso } from '@/features/auth';
import { AgotadosPagina, CartaPagina } from '@/features/carta';

/** /carta: la carta maestra (PA-28) es de los dueños. Quien solo marca agotados (carta.disponibilidad) entra a PA-33. */
export function CartaSeccion() {
  return useTienePermiso(Permisos.CartaGestionar) ? <CartaPagina /> : <AgotadosPagina />;
}
