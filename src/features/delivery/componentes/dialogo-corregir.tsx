import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm } from 'react-hook-form';
import { usePutApiDeliveryPedidoIdEntrega } from '@/api/generado/endpoints/delivery/delivery';
import type { EntregaDto, PedidoDto } from '@/api/generado/modelos';
import { mostrarEnFormulario } from '@/compartido/errores';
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
import { CAMPOS_CONTACTO, esquemaContacto, type Contacto } from '../contacto';
import { esDatoViejo } from '../errores-delivery';
import { CamposContacto } from './campos-contacto';

interface Props {
  abierto: boolean;
  pedidoId: string;
  entrega: EntregaDto;
  onCerrar: () => void;
  onCorregido: (pedido: PedidoDto) => void;
  /** Lo que se corregía ya cambió (p. ej. acaba de salir). Se cierra y el motivo va a la página. */
  onRechazado: (error: unknown) => void;
}

/** PA-22 · Corregir los datos de contacto antes de que salga (CU-45): reemplazo completo. */
export function DialogoCorregir(props: Props) {
  // Montado solo mientras está abierto: empieza cada vez con los datos vigentes.
  return (
    <AlertDialog open={props.abierto} onOpenChange={(abierto) => !abierto && props.onCerrar()}>
      {props.abierto && <Formulario {...props} />}
    </AlertDialog>
  );
}

function Formulario({ pedidoId, entrega, onCorregido, onRechazado }: Props) {
  const form = useForm<Contacto>({
    resolver: zodResolver(esquemaContacto),
    defaultValues: {
      direccion: entrega.direccion,
      referencia: entrega.referencia ?? '',
      nombreContacto: entrega.nombreContacto,
      telefonoContacto: entrega.telefonoContacto,
    },
  });
  const corregir = usePutApiDeliveryPedidoIdEntrega({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const { errors } = form.formState;

  const guardar = form.handleSubmit((datos) =>
    corregir.mutate(
      { pedidoId, data: { ...datos, referencia: datos.referencia || null } },
      {
        onSuccess: onCorregido,
        onError: (error) => {
          if (esDatoViejo(error)) onRechazado(error);
          // Si no (400, sin red), se queda abierto: repetir es seguro, deja los mismos datos.
          else mostrarEnFormulario(error, form.setError, CAMPOS_CONTACTO);
        },
      },
    ),
  );

  return (
    <AlertDialogContent className="max-h-dvh overflow-y-auto">
      <AlertDialogHeader>
        <AlertDialogTitle>Corregir datos de la entrega</AlertDialogTitle>
        <AlertDialogDescription>
          Se pueden cambiar mientras el pedido no haya salido.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <form id="form-corregir" onSubmit={(e) => void guardar(e)} noValidate className="space-y-4">
        <FormProvider {...form}>
          <CamposContacto />
        </FormProvider>
        {errors.root && (
          <p
            role="alert"
            className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
          >
            {errors.root.message}
          </p>
        )}
      </form>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={corregir.isPending}>Volver</AlertDialogCancel>
        <Button type="submit" form="form-corregir" disabled={corregir.isPending}>
          {corregir.isPending ? 'Guardando…' : 'Guardar datos'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
