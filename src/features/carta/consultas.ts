import { useQueryClient } from '@tanstack/react-query';
import { getGetApiCartaQueryKey } from '@/api/generado/endpoints/carta/carta';
import {
  getGetApiCategoriasQueryKey,
  useGetApiCategorias,
} from '@/api/generado/endpoints/categorias/categorias';
import { getGetApiProductosQueryKey } from '@/api/generado/endpoints/productos/productos';

/** El máximo que da el backend por página: una carta no llega a 100 categorías. */
export const MAXIMO_CATEGORIAS = 100;

/** Todas las categorías, en el orden de la carta (posición y nombre). */
export function useCategorias() {
  return useGetApiCategorias({ Pagina: 1, Tamano: MAXIMO_CATEGORIAS });
}

/** Tras cambiar algo de la carta: el catálogo, las categorías y la carta que ve el salón. */
export function useInvalidarCarta() {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [
      getGetApiProductosQueryKey(),
      getGetApiCategoriasQueryKey(),
      getGetApiCartaQueryKey(),
    ]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}
