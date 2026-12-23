import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { ErrorApi } from '@/api/error-api';
import { getGetApiCocinaPlatosQueryKey } from '@/api/generado/endpoints/cocina/cocina';
import { mensajeDeError } from '@/compartido/errores';

/** Lo que hay en pantalla ya no es cierto: cambió el pedido (409), el plato avanzó o se canceló (422), o no existe (404). */
const DATOS_VIEJOS = [404, 409, 422];

/**
 * RF-18 · Errores al avanzar o entregar un plato, sobre el traductor de RF-04. Los tres casos de datos viejos recargan la
 * cola y el pase (la clave sin parámetros es prefijo de las dos). Un aviso (toast) por mensaje.
 */
export function useErroresDeCocina() {
  const queryClient = useQueryClient();
  return useCallback(
    (error: unknown) => {
      if (error instanceof ErrorApi && DATOS_VIEJOS.includes(error.status)) {
        void queryClient.invalidateQueries({ queryKey: getGetApiCocinaPlatosQueryKey() });
      }
      const mensaje = mensajeDeError(error, {
        porCodigo: {
          404: 'Este plato ya no está disponible.',
          409: 'Otra persona modificó este pedido. Se recargaron los datos.',
        },
        generico: 'No se pudo guardar. Inténtalo de nuevo.',
      });
      if (mensaje) toast.error(mensaje, { id: mensaje });
    },
    [queryClient],
  );
}
