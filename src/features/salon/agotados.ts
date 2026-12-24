import { useMemo } from 'react';
import { useGetApiCarta } from '@/api/generado/endpoints/carta/carta';

/** Los productos que la carta de hoy marca agotados (RN-24). La misma caché que <CartaDelDia>: no pide de más. */
export function useAgotados(): ReadonlySet<string> {
  const { data } = useGetApiCarta();
  return useMemo(
    () =>
      new Set(
        data?.categorias.flatMap((c) =>
          c.productos.filter((p) => p.agotado).map((p) => p.productoId),
        ) ?? [],
      ),
    [data],
  );
}
