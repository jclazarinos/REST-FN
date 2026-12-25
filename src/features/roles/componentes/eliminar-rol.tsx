import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { getGetApiRolesQueryKey, useDeleteApiRolesId } from '@/api/generado/endpoints/roles/roles';
import type { RolDto } from '@/api/generado/modelos';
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
import { contarAsignaciones } from '../textos';

/** PA-53 · Solo un rol propio y sin asignar (RN-10, RN-11). En los demás no hay botón: se dice por qué. */
export function EliminarRol({ rol }: { rol: RolDto }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const enviando = useRef(false);
  const eliminar = useDeleteApiRolesId({ mutation: { meta: { errorEnPantalla: true } } });
  const impedimento = rol.esSistema
    ? 'Es un rol base del sistema: se puede editar, pero no eliminar.'
    : rol.asignaciones > 0
      ? `Tiene ${contarAsignaciones(rol.asignaciones)}: antes de eliminarlo, da otro rol a quienes lo tienen, en Personal.`
      : null;

  function enviar() {
    if (enviando.current) return;
    enviando.current = true;
    eliminar.mutate(
      { id: rol.id },
      {
        // El candado NO se suelta: el cuadro sigue a la vista un instante mientras se abre la lista.
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetApiRolesQueryKey() });
          toast.success(`Rol ${rol.nombre} eliminado.`);
          void navigate('/administracion/roles', { replace: true });
        },
        onError: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <section aria-labelledby="titulo-eliminar" className="space-y-3 rounded-lg border p-6">
      <h2 id="titulo-eliminar" className="text-lg font-medium">
        Eliminar el rol
      </h2>
      {impedimento ? (
        <p className="text-sm text-muted-foreground">{impedimento}</p>
      ) : (
        <Button
          variant="outline"
          className="border-destructive text-destructive hover:text-destructive"
          onClick={() => {
            eliminar.reset();
            setAbierto(true);
          }}
        >
          Eliminar rol
        </Button>
      )}

      {/* Fuera de la condición: si alguien lo asigna entretanto, el 409 se lee aquí antes de que el botón desaparezca. */}
      <AlertDialog
        open={abierto}
        onOpenChange={(a) => !a && !eliminar.isPending && setAbierto(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar el rol {rol.nombre}?</AlertDialogTitle>
            <AlertDialogDescription>No se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <ErrorDeFormulario
            mensaje={eliminar.isError ? (mensajeDeError(eliminar.error) ?? undefined) : undefined}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={eliminar.isPending}>Volver</AlertDialogCancel>
            <Button variant="destructive" disabled={eliminar.isPending} onClick={enviar}>
              {eliminar.isPending ? 'Eliminando…' : 'Eliminar'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
