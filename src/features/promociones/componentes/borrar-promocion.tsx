import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import {
  getGetApiPromocionesQueryKey,
  useDeleteApiPromocionesId,
} from '@/api/generado/endpoints/promociones/promociones';
import type { PromocionDto } from '@/api/generado/modelos';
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

/**
 * PA-43 · RN-107: solo se borra si ningún pedido la tiene. Si Caja la aplica mientras el cuadro está abierto, el backend
 * responde 409: el cuadro sigue a la vista con el motivo, aunque la promoción recargada ya diga `usada`.
 */
export function BorrarPromocion({ promocion }: { promocion: PromocionDto }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const enviando = useRef(false);
  const borrar = useDeleteApiPromocionesId({ mutation: { meta: { errorEnPantalla: true } } });

  function enviar() {
    if (enviando.current) return;
    enviando.current = true;
    borrar.mutate(
      { id: promocion.id },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetApiPromocionesQueryKey() });
          toast.success(`Promoción ${promocion.nombre} borrada.`);
          void navigate('/promociones', { replace: true });
        },
        onError: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <>
      {promocion.usada ? (
        <p className="text-sm text-muted-foreground">
          Hay pedidos con esta promoción, así que no se puede borrar. Para que Caja deje de
          ofrecerla, desactívala.
        </p>
      ) : (
        <Button
          variant="outline"
          className="border-destructive text-destructive hover:text-destructive"
          onClick={() => {
            borrar.reset();
            setAbierto(true);
          }}
        >
          Borrar promoción
        </Button>
      )}

      <AlertDialog
        open={abierto}
        onOpenChange={(a) => !a && !borrar.isPending && setAbierto(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar la promoción {promocion.nombre}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borra de todos los locales. No se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ErrorDeFormulario
            mensaje={borrar.isError ? (mensajeDeError(borrar.error) ?? undefined) : undefined}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={borrar.isPending}>No borrar</AlertDialogCancel>
            <Button variant="destructive" disabled={borrar.isPending} onClick={enviar}>
              {borrar.isPending ? 'Borrando…' : 'Borrar'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
