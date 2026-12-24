import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  getObtenerComprobanteQueryKey,
  usePostApiComprobantesIdAnular,
} from '@/api/generado/endpoints/comprobantes/comprobantes';
import type { ComprobanteDto } from '@/api/generado/modelos';
import {
  PostApiComprobantesIdAnularBody,
  postApiComprobantesIdAnularBodyMotivoMax as MOTIVO_MAXIMO,
} from '@/api/generado/zod/comprobantes/comprobantes.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { Campo } from '@/components/campo';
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
import { Textarea } from '@/components/ui/textarea';
import { TEXTO_TIPO_COMPROBANTE } from '../estados';

const esquema = PostApiComprobantesIdAnularBody.extend({
  motivo: z
    .string()
    .trim()
    .min(1, 'Escribe el motivo: queda registrado en el comprobante.')
    .max(MOTIVO_MAXIMO, `Hasta ${MOTIVO_MAXIMO} caracteres.`),
});

interface Props {
  comprobante: ComprobanteDto;
  abierto: boolean;
  onCerrar: () => void;
  onAnulado: (comprobante: ComprobanteDto) => void;
}

/** PA-41 · Anular un comprobante (CU-34, comprobantes.anular). Es definitivo (RN-48): pide el motivo y dice qué pasa. */
export function DialogoAnularComprobante({ abierto, onCerrar, ...props }: Props) {
  // Montado solo mientras está abierto: el motivo empieza vacío cada vez.
  return (
    <AlertDialog open={abierto} onOpenChange={(a) => !a && onCerrar()}>
      {abierto && <Formulario {...props} />}
    </AlertDialog>
  );
}

function Formulario({ comprobante: c, onAnulado }: Pick<Props, 'comprobante' | 'onAnulado'>) {
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: { motivo: '' },
  });
  const anular = usePostApiComprobantesIdAnular({ mutation: { meta: { errorEnPantalla: true } } });
  // Un doble toque pasa dos veces la validación (asíncrona). Se suelta solo si falla: al anular, el diálogo se cierra.
  const enviando = useRef(false);
  const { errors } = form.formState;

  function confirmar(data: z.output<typeof esquema>) {
    if (enviando.current) return;
    enviando.current = true;
    anular.mutate(
      { id: c.id, data },
      {
        onSuccess: onAnulado,
        onError: (error) => {
          enviando.current = false;
          mostrarEnFormulario(error, form.setError, ['motivo']);
          // 422: otra persona ya lo anuló; sin red: pudo anularse. El detalle vuelve a mostrar lo que hay.
          void queryClient.invalidateQueries({ queryKey: getObtenerComprobanteQueryKey(c.id) });
        },
      },
    );
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          ¿Anular {TEXTO_TIPO_COMPROBANTE[c.tipo].toLowerCase()} {c.numero}?
        </AlertDialogTitle>
        <AlertDialogDescription>
          No se puede deshacer y no devuelve el dinero: el pago sigue registrado. Después se puede
          emitir otro para la misma cuenta.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {c.estadoSunat === 'Pendiente' && (
        <p className="rounded-md border border-advertencia px-3 py-2 text-sm">
          SUNAT aún no respondió por este comprobante. Conviene reenviarlo antes de anularlo.
        </p>
      )}
      <form
        id="form-anular-comprobante"
        onSubmit={(e) => void form.handleSubmit(confirmar)(e)}
        noValidate
        className="space-y-4"
      >
        <Campo etiqueta="Motivo" error={errors.motivo?.message}>
          {(control) => (
            <Textarea {...control} maxLength={MOTIVO_MAXIMO} {...form.register('motivo')} />
          )}
        </Campo>
        <ErrorDeFormulario mensaje={errors.root?.message} />
      </form>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={anular.isPending}>Volver</AlertDialogCancel>
        <Button
          type="submit"
          form="form-anular-comprobante"
          variant="destructive"
          disabled={anular.isPending}
        >
          {anular.isPending ? 'Anulando…' : 'Anular'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
