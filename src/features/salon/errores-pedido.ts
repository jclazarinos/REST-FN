import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ErrorApi } from '@/api/error-api';
import { getGetApiCajaEstadoQueryKey } from '@/api/generado/endpoints/caja/caja';
import { getGetApiCartaQueryKey } from '@/api/generado/endpoints/carta/carta';
import { getObtenerPedidoQueryKey } from '@/api/generado/endpoints/pedidos/pedidos';
import { mensajeDeError } from '@/compartido/errores';
import { useInvalidarSalon } from './consultas';

/** Qué hacer con un error de una acción sobre el pedido. */
export interface ErrorDelPedido {
  mensaje: string | null;
  /** El pedido ya no está a mi alcance (no existe, es de otro mesero, la mesa la abrió otro): volver al salón. */
  volverAlSalon: boolean;
  /** Sin red: la acción se puede reintentar tal cual (el borrador sigue). */
  sinRed: boolean;
}

export type Accion = 'crear' | 'modificar' | 'cambiar-mesa';

/**
 * RF-09 · Conflictos del pedido. Mesero, cocina y caja editan el mismo pedido a la vez. Sobre el traductor de RF-04:
 *  - 409 al crear (RN-64: otro abrió la mesa) → el motivo del backend y vuelta al plano.
 *  - 409 al modificar (RN-73: cambió la versión) → "Otra persona modificó este pedido. Se recargaron los datos."
 *  - 422 (RN-29 cuenta ya pedida, RN-24 agotado, RN-68, RN-71, RN-85) → el motivo del backend.
 *  - 404 → "Este pedido no existe o lo atiende otro mesero" y vuelta al salón.
 *  - Al cambiar de mesa (PA-13) el 409 y el 404 suelen ser de la MESA elegida: el motivo del backend (RN-64: "La mesa 7
 *    ya tiene un pedido abierto.") y se elige otra. Si lo que falta es el pedido, su recarga lo descubre.
 * En 409 y 422 se recargan el pedido, las mesas, los pedidos y la carta (un agotado cambia la carta). El borrador por
 * enviar NUNCA se toca: la persona lo reenvía. Ninguna escritura se reintenta sola (mutations retry: 0).
 */
export function useErroresDelPedido(pedidoId: string | undefined) {
  const queryClient = useQueryClient();
  const invalidarSalon = useInvalidarSalon();

  return useCallback(
    (error: unknown, accion: Accion): ErrorDelPedido => {
      const status = error instanceof ErrorApi ? error.status : undefined;

      const mesaElegida = accion === 'cambiar-mesa';
      if (status === 409 || status === 422 || (status === 404 && mesaElegida)) {
        invalidarSalon();
        void queryClient.invalidateQueries({ queryKey: getGetApiCartaQueryKey() });
        if (accion === 'crear') {
          // RN-152: quizá cerraron la caja hace un momento; el aviso de RF-24 aparece sin esperar los 15 s.
          void queryClient.invalidateQueries({ queryKey: getGetApiCajaEstadoQueryKey() });
        }
        if (pedidoId) {
          void queryClient.invalidateQueries({ queryKey: getObtenerPedidoQueryKey(pedidoId) });
        }
      }

      const mensaje = mensajeDeError(error, {
        porCodigo: {
          ...(accion === 'modificar' && {
            409: 'Otra persona modificó este pedido. Se recargaron los datos.',
          }),
          404: mesaElegida
            ? 'Esa mesa ya no existe en este local.'
            : 'Este pedido no existe o lo atiende otro mesero.',
        },
        generico: 'No se pudo guardar. Inténtalo de nuevo.',
      });
      const errorDeCampo = error instanceof ErrorApi && status === 400 && primerErrorDeCampo(error);

      return {
        mensaje: errorDeCampo || mensaje,
        volverAlSalon: (status === 404 && !mesaElegida) || (status === 409 && accion === 'crear'),
        sinRed: status === 0,
      };
    },
    [invalidarSalon, pedidoId, queryClient],
  );
}

/** Un 400 de la comanda (p. ej. "Detalles[0].Nota") no tiene un campo de formulario donde mostrarse: va en el aviso. */
function primerErrorDeCampo(error: ErrorApi): string | undefined {
  return Object.values(error.problema?.errors ?? {}).flat()[0];
}
