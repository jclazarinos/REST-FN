import { useGetApiCajaEstado } from '@/api/generado/endpoints/caja/caja';
import { alDia } from './al-dia';

export const INTERVALO_CAJA = 15_000;

/**
 * RF-24 · ¿El local está sin ninguna caja abierta? (GET /api/caja/estado, CU-68). Sin caja no se abren pedidos nuevos
 * (RN-152). Solo es `true` cuando el backend lo dijo en la última consulta: mientras carga, o si la consulta falla, no
 * se bloquea nada y decide el backend (422). Se consulta cada 15 s, así la pantalla se reactiva sola al abrirse una.
 */
export function useSinCaja({ habilitado = true }: { habilitado?: boolean } = {}): boolean {
  const estado = useGetApiCajaEstado({
    query: { enabled: habilitado, staleTime: 0, ...alDia(INTERVALO_CAJA) },
  });
  return habilitado && !estado.isError && estado.data?.abierta === false;
}
