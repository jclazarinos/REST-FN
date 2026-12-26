import { keepPreviousData, useIsFetching, useQueryClient, type Query } from '@tanstack/react-query';
import {
  useGetApiReportesCajas,
  useGetApiReportesMeseros,
  useGetApiReportesProductos,
  useGetApiReportesVentas,
} from '@/api/generado/endpoints/reportes/reportes';
import type { Rango } from './rango';

/**
 * Sin polling: un reporte se consulta, no se vigila. Pero siempre se pide de nuevo al entrar (staleTime 0): hasta un día
 * pasado cambia, si se cobra o se anula un pago de un pedido de ese día.
 */
const opciones = { query: { staleTime: 0, placeholderData: keepPreviousData } } as const;
const fechas = ({ desde, hasta }: Rango) => ({ Desde: desde, Hasta: hasta });

/** CU-35. */
export const useVentas = (rango: Rango) => useGetApiReportesVentas(fechas(rango), opciones);

/** CU-50. */
export const useVentasPorProducto = (rango: Rango, top: number) =>
  useGetApiReportesProductos({ ...fechas(rango), Top: top }, opciones);

/** CU-51. */
export const useVentasPorMesero = (rango: Rango) =>
  useGetApiReportesMeseros(fechas(rango), opciones);

/** CU-69. */
export const useVentasPorCaja = (rango: Rango) => useGetApiReportesCajas(fechas(rango), opciones);

const esReporte = { predicate: (q: Query) => String(q.queryKey[0]).startsWith('/api/reportes/') };

export function useActualizarReportes() {
  const queryClient = useQueryClient();
  const actualizando = useIsFetching(esReporte) > 0;
  return { actualizando, actualizar: () => void queryClient.invalidateQueries(esReporte) };
}
