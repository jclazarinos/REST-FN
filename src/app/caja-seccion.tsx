import { Navigate } from 'react-router';
import { Permisos } from '@/compartido/permisos';
import { useTienePermiso } from '@/features/auth';
import { MiTurnoPagina } from '@/features/caja';

/** /caja: mi turno (PA-08). Quien solo supervisa (caja.ver_cierres, sin abrir caja ni cobrar) va a los cierres (PA-38). */
export function CajaSeccion() {
  const operaCaja = useTienePermiso(Permisos.CajaOperar);
  const registraPagos = useTienePermiso(Permisos.PagosRegistrar);
  return operaCaja || registraPagos ? <MiTurnoPagina /> : <Navigate to="/caja/cierres" replace />;
}
