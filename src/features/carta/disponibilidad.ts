import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  getGetApiCartaQueryKey,
  usePatchApiCartaProductoIdDisponibilidad,
} from '@/api/generado/endpoints/carta/carta';
import type { CartaDto, ItemCartaDto } from '@/api/generado/modelos';

/**
 * CU-13 · Marcar agotado o reponer, un envío a la vez por producto (se pueden marcar varios platos seguidos).
 *
 * El plato no cambia en pantalla hasta que el servidor responde: en cocina, ver "Agotado" y que luego se deshaga solo
 * sería peor que esperar un instante. Si falla, sigue como estaba y avisa el toast global (RF-04).
 * `guardando` cambia dentro del propio toque, así que el botón ya está desactivado para el segundo de un doble toque.
 * Las respuestas van en las opciones del hook y no en las de `mutate`: con varios envíos a la vez, TanStack Query solo
 * llama a las del último.
 */
export function useDisponibilidad() {
  const queryClient = useQueryClient();
  const [guardando, setGuardando] = useState<ReadonlySet<string>>(new Set());

  const cambiar = usePatchApiCartaProductoIdDisponibilidad({
    mutation: {
      onSuccess: (item) => {
        queryClient.setQueryData<CartaDto>(
          getGetApiCartaQueryKey(),
          (carta) => carta && conAgotado(carta, item),
        );
      },
      onSettled: (_item, _error, { productoId }) => {
        setGuardando((ids) => new Set([...ids].filter((id) => id !== productoId)));
        // También si falla: otra persona pudo cambiarlo o retirarlo de la carta.
        void queryClient.invalidateQueries({ queryKey: getGetApiCartaQueryKey() });
      },
    },
  });

  return {
    guardando,
    cambiar(producto: ItemCartaDto) {
      const { productoId } = producto;
      setGuardando((ids) => new Set(ids).add(productoId));
      cambiar.mutate({ productoId, data: { agotado: !producto.agotado } });
    },
  };
}

function conAgotado(carta: CartaDto, item: ItemCartaDto): CartaDto {
  return {
    ...carta,
    categorias: carta.categorias.map((c) => ({
      ...c,
      productos: c.productos.map((p) =>
        p.productoId === item.productoId ? { ...p, agotado: item.agotado } : p,
      ),
    })),
  };
}
