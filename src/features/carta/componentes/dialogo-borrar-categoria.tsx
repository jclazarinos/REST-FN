import { useRef } from 'react';
import { toast } from 'sonner';
import { useDeleteApiCategoriasId } from '@/api/generado/endpoints/categorias/categorias';
import type { CategoriaDto } from '@/api/generado/modelos';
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
  categoria: CategoriaDto;
  onCerrar: () => void;
}

/** PA-31 · Borrar una categoría. Con productos, el backend responde 409 y se muestra su motivo. */
export function DialogoBorrarCategoria({ categoria, onCerrar }: Props) {
  const invalidar = useInvalidarCarta();
  const enviando = useRef(false);
  const borrar = useDeleteApiCategoriasId({ mutation: { meta: { errorEnPantalla: true } } });

  function enviar() {
    if (enviando.current) return;
    enviando.current = true;
    borrar.mutate(
      { id: categoria.id },
      {
        onSuccess: () => {
          invalidar();
          toast.success(`Categoría ${categoria.nombre} borrada.`);
          onCerrar();
        },
        onError: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !borrar.isPending && onCerrar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Borrar la categoría {categoria.nombre}?</AlertDialogTitle>
          <AlertDialogDescription>
            Solo se puede si no tiene productos. No se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ErrorDeFormulario
          mensaje={borrar.isError ? (mensajeDeError(borrar.error) ?? undefined) : undefined}
        />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={borrar.isPending}>No borrar</AlertDialogCancel>
          <Button variant="destructive" disabled={borrar.isPending} onClick={enviar}>
            {borrar.isPending ? 'Borrando…' : 'Borrar categoría'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
