import type { QueryObserverLoadingErrorResult, UseQueryResult } from '@tanstack/react-query';
import { esErrorTransitorio } from './errores';

/**
 * RF-04 · ¿La pantalla debe cambiar sus datos por el estado de error? Úsala en vez de `consulta.isError`, que también es
 * true cuando falla una RECARGA (el polling de RF-08) aunque haya datos: un corte de un segundo borraba el plano.
 *  - Sin datos (primera carga) → sí.
 *  - Con datos y un fallo pasajero (sin red, 5xx) → no: siguen a la vista y avisa el toast de app/query-client.ts.
 *  - Con datos y un rechazo (403, 404…) → sí: lo que se ve ya no es mío o ya no existe.
 * El tipo dice "error sin datos" para que, si responde false, TypeScript sepa que `data` existe.
 */
export function falloLaCarga<T, E>(
  consulta: UseQueryResult<T, E>,
): consulta is QueryObserverLoadingErrorResult<T, E> {
  return consulta.isError && (consulta.data === undefined || !esErrorTransitorio(consulta.error));
}
