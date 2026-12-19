import { useQuery } from '@tanstack/react-query';
import { ErrorApi } from '@/api/error-api';
import {
  getApiCajaTurnosActual,
  getGetApiCajaTurnosActualQueryKey,
} from '@/api/generado/endpoints/caja/caja';
import type { TurnoDto } from '@/api/generado/modelos';
import { alDia } from '@/compartido/al-dia';

export const INTERVALO_TURNO = 30_000;

/**
 * La clave de la caché del turno, sin la etiqueta de tipo que le pone orval (TurnoDto): aquí el dato es
 * `TurnoDto | null`, porque null significa "sin turno abierto".
 */
export const claveTurnoActual = () => [...getGetApiCajaTurnosActualQueryKey()] as const;

/**
 * RF-10 · Mi turno de caja abierto (GET /api/caja/turnos/actual, CU-46). Un 404 NO es un error de pantalla: significa
 * "sin turno" y llega como `null` (así tampoco dispara el toast de RF-04 si el turno se cerró en otra pestaña).
 * Mi turno, Por cobrar y Cobrar comparten esta caché.
 */
export function useTurnoActual({ habilitado = true }: { habilitado?: boolean } = {}) {
  return useQuery<TurnoDto | null>({
    queryKey: claveTurnoActual(),
    queryFn: async ({ signal }) => {
      try {
        return await getApiCajaTurnosActual({ signal });
      } catch (error) {
        if (error instanceof ErrorApi && error.status === 404) return null;
        throw error;
      }
    },
    enabled: habilitado,
    ...alDia(INTERVALO_TURNO),
  });
}
