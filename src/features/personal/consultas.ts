import { useQueryClient } from '@tanstack/react-query';
import {
  getGetApiUsuariosQueryKey,
  getObtenerUsuarioQueryKey,
} from '@/api/generado/endpoints/usuarios/usuarios';
import type { UsuarioDetalleDto } from '@/api/generado/modelos';

/** Tras guardar algo de una persona: su ficha muestra lo que devolvió el servidor y la lista se vuelve a pedir. */
export function useGuardarEnCache() {
  const queryClient = useQueryClient();
  return (persona: UsuarioDetalleDto) => {
    queryClient.setQueryData(getObtenerUsuarioQueryKey(persona.id), persona);
    void queryClient.invalidateQueries({ queryKey: getGetApiUsuariosQueryKey() });
  };
}
