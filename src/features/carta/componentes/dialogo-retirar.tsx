import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { toast } from 'sonner';
import {
  getObtenerProductoQueryKey,
  useDeleteApiProductosIdLocalesLocalId,
} from '@/api/generado/endpoints/productos/productos';
import type { ProductoDetalleDto } from '@/api/generado/modelos';
import { mensajeDeError } from '@/compartido/errores';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useInvalidarCarta } from '../consultas';

interface Props {
  producto: ProductoDetalleDto;
  localId: string;
  local: string;
  onCerrar: () => void;
}

/** PA-30 · Retirar el producto de un local: deja de existir allí y se pierde su precio propio (CU-12, RN-20). */
export function DialogoRetirar({ producto, localId, local, onCerrar }: Props) {
  const queryClient = useQueryClient();
  const invalidar = useInvalidarCarta();
  const enviando = useRef(false);
  const retirar = useDeleteApiProductosIdLocalesLocalId({
    mutation: { meta: { errorEnPantalla: true } },
  });

  function enviar() {
    if (enviando.current) return;
    enviando.current = true;
    retirar.mutate(
      { id: producto.id, localId },
      {
        onSuccess: () => {
          // El DELETE no devuelve el producto: se quita la fila aquí en vez de volver a pedirlo todo.
          queryClient.setQueryData(getObtenerProductoQueryKey(producto.id), {
            ...producto,
            sedes: producto.sedes.filter((s) => s.localId !== localId),
          });
          invalidar();
          toast.success(`Retirado de ${local}.`);
          onCerrar();
        },
        onError: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !retirar.isPending && onCerrar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            ¿Retirar {producto.nombre} de {local}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Deja de estar en su carta y se pierde el precio de ese local.
            {producto.activo && ' Para quitarlo solo por un tiempo, ocúltalo con "Cambiar".'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ErrorDeFormulario
          mensaje={retirar.isError ? (mensajeDeError(retirar.error) ?? undefined) : undefined}
        />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={retirar.isPending}>No retirar</AlertDialogCancel>
          <Button variant="destructive" disabled={retirar.isPending} onClick={enviar}>
            {retirar.isPending ? 'Retirando…' : 'Retirar del local'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
