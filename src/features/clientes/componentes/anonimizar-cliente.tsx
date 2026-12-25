import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  getGetApiClientesQueryKey,
  getObtenerClienteQueryKey,
  usePostApiClientesIdAnonimizar,
} from '@/api/generado/endpoints/clientes/clientes';
import type { ClienteDto } from '@/api/generado/modelos';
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
 * PA-45 · CU-52: suprime los datos personales (Ley 29733). No hay borrar (RN-101). El cuadro dice también qué se
 * conserva, para no prometerle al cliente un borrado total.
 */
export function AnonimizarCliente({ cliente }: { cliente: ClienteDto }) {
  const queryClient = useQueryClient();
  const [abierto, setAbierto] = useState(false);
  const enviando = useRef(false);
  const anonimizar = usePostApiClientesIdAnonimizar({
    mutation: { meta: { errorEnPantalla: true } },
  });

  function enviar() {
    if (enviando.current) return;
    enviando.current = true;
    anonimizar.mutate(
      { id: cliente.id },
      {
        // La página pasa a solo lectura y este cuadro desaparece con ella.
        onSuccess: (guardado) => {
          queryClient.setQueryData(getObtenerClienteQueryKey(cliente.id), guardado);
          void queryClient.invalidateQueries({ queryKey: getGetApiClientesQueryKey() });
          toast.success('Cliente anonimizado.');
        },
        onError: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <section aria-labelledby="titulo-anonimizar" className="space-y-3 rounded-lg border p-6">
      <h2 id="titulo-anonimizar" className="text-lg font-medium">
        Supresión de datos
      </h2>
      <p className="text-sm text-muted-foreground">
        Si el cliente pide que se eliminen sus datos, anonimiza su ficha.
      </p>
      <Button
        variant="outline"
        className="border-destructive text-destructive hover:text-destructive"
        onClick={() => {
          anonimizar.reset();
          setAbierto(true);
        }}
      >
        Anonimizar cliente
      </Button>

      <AlertDialog
        open={abierto}
        onOpenChange={(a) => !a && !anonimizar.isPending && setAbierto(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Anonimizar a {cliente.nombres}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borran su nombre, documento, contacto, fecha de nacimiento y consentimiento en
              todos los locales. No se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            Se conservan los comprobantes ya emitidos a su nombre, la dirección y el contacto de sus
            entregas, y la consulta de su DNI o RUC.
          </p>
          <ErrorDeFormulario
            mensaje={
              anonimizar.isError ? (mensajeDeError(anonimizar.error) ?? undefined) : undefined
            }
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={anonimizar.isPending}>No anonimizar</AlertDialogCancel>
            <Button variant="destructive" disabled={anonimizar.isPending} onClick={enviar}>
              {anonimizar.isPending ? 'Anonimizando…' : 'Anonimizar'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
