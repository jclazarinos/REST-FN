import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { usePostApiInventarioMermas } from '@/api/generado/endpoints/inventario/inventario';
import type { InsumoDto } from '@/api/generado/modelos';
import {
  postApiInventarioMermasBodyMotivoMax,
  postApiInventarioMermasBodyMotivoMin,
} from '@/api/generado/zod/inventario/inventario.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { CampoTexto } from '@/components/campo-texto';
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
import { conUnidad, esquemaCantidad, esquemaMotivo } from '../cantidades';
import { useInvalidarInventario } from '../consultas';
import { CampoCantidad } from './campo-cantidad';

const esquema = z.object({
  cantidad: esquemaCantidad(),
  motivo: esquemaMotivo(
    postApiInventarioMermasBodyMotivoMin,
    postApiInventarioMermasBodyMotivoMax,
    'Escribe qué pasó.',
  ),
});
const CAMPOS = ['cantidad', 'motivo'] as const;

/** PA-58 · Lo que se perdió de un insumo (CU-74). Si es más que el stock, decide el backend (422): aquí puede estar viejo. */
export function DialogoMerma({ insumo, onCerrar }: { insumo: InsumoDto; onCerrar: () => void }) {
  const invalidar = useInvalidarInventario();
  const enviando = useRef(false);
  const form = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: { cantidad: '', motivo: '' },
  });
  const mermar = usePostApiInventarioMermas({ mutation: { meta: { errorEnPantalla: true } } });
  const { errors } = form.formState;

  function guardar(v: z.output<typeof esquema>) {
    if (enviando.current) return;
    enviando.current = true;
    mermar.mutate(
      { data: { insumoId: insumo.id, ...v } },
      {
        onSuccess: () => {
          invalidar();
          toast.success(
            `Merma registrada: ${conUnidad(v.cantidad, insumo.unidad)} de ${insumo.nombre}.`,
          );
          onCerrar();
        },
        onError: (error) => {
          enviando.current = false;
          mostrarEnFormulario(error, form.setError, CAMPOS);
        },
      },
    );
  }

  return (
    <AlertDialog open onOpenChange={(a) => !a && !mermar.isPending && onCerrar()}>
      <AlertDialogContent>
        <form noValidate className="space-y-4" onSubmit={(e) => void form.handleSubmit(guardar)(e)}>
          <AlertDialogHeader>
            <AlertDialogTitle>Registrar merma de {insumo.nombre}</AlertDialogTitle>
            <AlertDialogDescription>
              Algo que se perdió sin venderse. Stock actual:{' '}
              {conUnidad(insumo.stock, insumo.unidad)}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <CampoCantidad
            etiqueta="Cantidad perdida"
            unidad={insumo.unidad}
            error={errors.cantidad?.message}
            {...form.register('cantidad')}
          />
          <CampoTexto
            etiqueta="Motivo"
            maxLength={postApiInventarioMermasBodyMotivoMax}
            error={errors.motivo?.message}
            {...form.register('motivo')}
          />
          <ErrorDeFormulario mensaje={errors.root?.message} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mermar.isPending}>Cancelar</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={mermar.isPending}>
              {mermar.isPending ? 'Registrando…' : 'Registrar merma'}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
