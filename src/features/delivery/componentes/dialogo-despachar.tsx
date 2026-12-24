import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { usePostApiDeliveryPedidoIdDespachar } from '@/api/generado/endpoints/delivery/delivery';
import type { EntregaDto, PedidoDto } from '@/api/generado/modelos';
import { postApiDeliveryBodyProveedorMax as PROVEEDOR_MAXIMO } from '@/api/generado/zod/delivery/delivery.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { leerMonto } from '@/compartido/montos';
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
import { CampoSoles } from '@/components/ui/campo-soles';
import { Label } from '@/components/ui/label';
import { esDatoViejo } from '../errores-delivery';
import { CampoTexto } from '@/components/campo-texto';

const esquema = z.object({
  proveedor: z
    .string()
    .trim()
    .min(1, 'Escribe quién lo lleva.')
    .max(PROVEEDOR_MAXIMO, `Hasta ${PROVEEDOR_MAXIMO} caracteres.`),
  /** Vacío = no se sabe todavía (null); 0 es un costo válido. */
  costoEnvio: z
    .string()
    .trim()
    .refine((t) => !t || leerMonto(t) !== null, 'Escribe un monto válido, con hasta 2 decimales.')
    .transform((t) => (t ? leerMonto(t) : null)),
});

interface Props {
  abierto: boolean;
  pedido: PedidoDto;
  entrega: EntregaDto;
  onCerrar: () => void;
  onDespachado: (pedido: PedidoDto) => void;
  /** Ya cambió (otro lo despachó, volvió un plato a cocina…). Se cierra y el motivo va a la página. */
  onRechazado: (error: unknown) => void;
}

/** PA-23 · Despachar (CU-26): la entrega pasa a En camino y sus platos salen del pase (RN-76). */
export function DialogoDespachar(props: Props) {
  // Montado solo mientras está abierto: empieza cada vez con los datos vigentes.
  return (
    <AlertDialog open={props.abierto} onOpenChange={(abierto) => !abierto && props.onCerrar()}>
      {props.abierto && <Formulario {...props} />}
    </AlertDialog>
  );
}

function Formulario({ pedido, entrega, onDespachado, onRechazado }: Props) {
  const id = useId();
  const form = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: {
      proveedor: entrega.proveedor,
      costoEnvio: entrega.costoEnvio?.toFixed(2) ?? '',
    },
  });
  const despachar = usePostApiDeliveryPedidoIdDespachar({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const { errors } = form.formState;

  const enviar = form.handleSubmit((datos) =>
    despachar.mutate(
      { pedidoId: pedido.id, data: datos },
      {
        onSuccess: onDespachado,
        onError: (error) => {
          if (esDatoViejo(error)) onRechazado(error);
          // Sin red se puede repetir: si el primero llegó, el backend rechaza el segundo (RN-74: 422).
          else mostrarEnFormulario(error, form.setError, ['proveedor', 'costoEnvio']);
        },
      },
    ),
  );

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Despachar el delivery n.º {pedido.numero}</AlertDialogTitle>
        <AlertDialogDescription>
          Va a {entrega.direccion}. Una vez que sale, ya no se cambian los platos ni los datos.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <form id="form-despachar" onSubmit={(e) => void enviar(e)} noValidate className="space-y-4">
        <CampoTexto
          etiqueta="Lo lleva"
          error={errors.proveedor?.message}
          {...form.register('proveedor')}
        />
        <div className="space-y-2">
          <Label htmlFor={id}>Costo de envío (opcional)</Label>
          <CampoSoles
            id={id}
            aria-invalid={!!errors.costoEnvio}
            aria-describedby={`${id}-ayuda${errors.costoEnvio ? ` ${id}-error` : ''}`}
            {...form.register('costoEnvio')}
          />
          <p id={`${id}-ayuda`} className="text-sm text-muted-foreground">
            Lo cobra el repartidor: no se suma al total.
          </p>
          {errors.costoEnvio && (
            <p id={`${id}-error`} className="text-sm text-destructive">
              {errors.costoEnvio.message}
            </p>
          )}
        </div>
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
        <AlertDialogCancel disabled={despachar.isPending}>Volver</AlertDialogCancel>
        <Button type="submit" form="form-despachar" disabled={despachar.isPending}>
          {despachar.isPending ? 'Despachando…' : 'Despachar'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
