import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { usePostApiPedidosPedidoIdPagosPagoIdAnular } from '@/api/generado/endpoints/cobros/cobros';
import type { CuentasDelPedidoDto, PagoDto } from '@/api/generado/modelos';
import {
  PostApiPedidosPedidoIdPagosPagoIdAnularBody,
  postApiPedidosPedidoIdPagosPagoIdAnularBodyMotivoMax as MOTIVO_MAXIMO,
} from '@/api/generado/zod/cobros/cobros.zod';
import { formatearHora, formatearSoles } from '@/compartido/formato';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { TEXTO_METODO } from '../estados';

/**
 * Parte del esquema generado (mismo máximo que AnularPagoRequest) y exige texto real: el backend responde 400 a un
 * motivo vacío o de solo espacios ([Required]), así que aquí no se envía.
 */
const esquema = PostApiPedidosPedidoIdPagosPagoIdAnularBody.extend({
  motivo: z
    .string()
    .trim()
    .min(1, 'Escribe el motivo: queda registrado en el pago.')
    .max(MOTIVO_MAXIMO, `Hasta ${MOTIVO_MAXIMO} caracteres.`),
});

interface Props {
  pedidoId: string;
  pago: PagoDto | null;
  onCerrar: () => void;
  onAnulado: (cuentas: CuentasDelPedidoDto) => void;
  onError: (error: unknown) => void;
}

/**
 * PA-15 · Anular un pago mal registrado (CU-62, pagos.anular). El pago no se borra: queda con su motivo y deja de contar
 * (RN-125). Mismas guardas que RF-12: un solo envío, nunca reintentos solos.
 */
export function DialogoAnularPago({ pedidoId, pago, onCerrar, onAnulado, onError }: Props) {
  // Montado solo mientras está abierto: el motivo empieza vacío cada vez.
  return (
    <AlertDialog open={!!pago} onOpenChange={(abierto) => !abierto && onCerrar()}>
      {pago && (
        <Formulario pedidoId={pedidoId} pago={pago} onAnulado={onAnulado} onError={onError} />
      )}
    </AlertDialog>
  );
}

function Formulario({
  pedidoId,
  pago,
  onAnulado,
  onError,
}: Omit<Props, 'pago' | 'onCerrar'> & { pago: PagoDto }) {
  const form = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: { motivo: '' },
  });
  const anular = usePostApiPedidosPedidoIdPagosPagoIdAnular({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const enviando = useRef(false); // RF-12: un doble toque pasa dos veces la validación (asíncrona); solo envía uno
  const id = useId();
  const motivo = useWatch({ control: form.control, name: 'motivo' });
  const error = form.formState.errors.motivo?.message;
  const descripcion = `${formatearSoles(pago.monto)} en ${TEXTO_METODO[pago.metodo]} de las ${formatearHora(pago.creadoEn)}`;

  function confirmar({ motivo }: z.output<typeof esquema>) {
    if (enviando.current) return;
    enviando.current = true;
    anular.mutate(
      { pedidoId, pagoId: pago.id, data: { motivo } },
      {
        onSuccess: onAnulado,
        onError,
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>¿Anular el pago de {descripcion}?</AlertDialogTitle>
        <AlertDialogDescription>
          El pago no se borra: queda como anulado con su motivo y su monto vuelve al saldo de la
          cuenta.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <form
        id="form-anular-pago"
        onSubmit={(e) => void form.handleSubmit(confirmar)(e)}
        noValidate
        className="space-y-2"
      >
        <Label htmlFor={id}>Motivo</Label>
        <Textarea
          id={id}
          maxLength={MOTIVO_MAXIMO}
          aria-invalid={!!error}
          aria-describedby={`${id}-ayuda${error ? ` ${id}-error` : ''}`}
          {...form.register('motivo')}
        />
        <p id={`${id}-ayuda`} className="text-sm text-muted-foreground tabular-nums">
          {motivo.length}/{MOTIVO_MAXIMO}
        </p>
        {error && (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={anular.isPending}>Volver</AlertDialogCancel>
        <Button
          type="submit"
          form="form-anular-pago"
          variant="destructive"
          disabled={anular.isPending}
        >
          {anular.isPending ? 'Anulando…' : 'Anular pago'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
