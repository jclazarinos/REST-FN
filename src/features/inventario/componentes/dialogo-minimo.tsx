import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { usePutApiInventarioInsumosIdLocal } from '@/api/generado/endpoints/inventario/inventario';
import type { InsumoDto } from '@/api/generado/modelos';
import { mostrarEnFormulario } from '@/compartido/errores';
import { deCentimos, aCentimos, esquemaMonto } from '@/compartido/montos';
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
import { CampoSoles } from '@/components/ui/campo-soles';
import { UNIDADES, esquemaCantidad } from '../cantidades';
import { useInvalidarInventario } from '../consultas';
import { CampoCantidad } from './campo-cantidad';

const esquema = z.object({
  stockMinimo: esquemaCantidad({ admiteCero: true }),
  costo: esquemaMonto(),
});
const CAMPOS = ['stockMinimo', 'costo'] as const;

/**
 * PA-55 · El mínimo y el costo de un insumo en ESTE local (inventario.operar). El costo se escribe por kilo o litro con 2
 * decimales, pero el promedio de las compras tiene más: solo se envía si se tocó, para no redondearlo al cambiar el mínimo.
 */
export function DialogoMinimo({ insumo, onCerrar }: { insumo: InsumoDto; onCerrar: () => void }) {
  const invalidar = useInvalidarInventario();
  const enviando = useRef(false);
  const { por, grande } = UNIDADES[insumo.unidad];
  const form = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: {
      stockMinimo: String(insumo.stockMinimo),
      costo: String(deCentimos(aCentimos(insumo.costo * por))),
    },
  });
  const configurar = usePutApiInventarioInsumosIdLocal({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const { errors, dirtyFields } = form.formState;

  function guardar(v: z.output<typeof esquema>) {
    if (enviando.current) return;
    enviando.current = true;
    const costo = dirtyFields.costo ? { costo: Number((v.costo / por).toFixed(6)) } : {};
    configurar.mutate(
      { id: insumo.id, data: { stockMinimo: v.stockMinimo, ...costo } },
      {
        onSuccess: () => {
          invalidar();
          toast.success(`${insumo.nombre}: mínimo y costo guardados.`);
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
    <AlertDialog open onOpenChange={(a) => !a && !configurar.isPending && onCerrar()}>
      <AlertDialogContent>
        <form noValidate className="space-y-4" onSubmit={(e) => void form.handleSubmit(guardar)(e)}>
          <AlertDialogHeader>
            <AlertDialogTitle>Mínimo y costo de {insumo.nombre}</AlertDialogTitle>
            <AlertDialogDescription>Valen solo para este local.</AlertDialogDescription>
          </AlertDialogHeader>
          <CampoCantidad
            etiqueta="Stock mínimo"
            unidad={insumo.unidad}
            ayuda="Avisa cuando el stock baja de esta cantidad. Con 0 no avisa."
            error={errors.stockMinimo?.message}
            {...form.register('stockMinimo')}
          />
          <Campo
            etiqueta={`Costo por ${grande}`}
            ayuda="Se calcula solo con cada compra. Cámbialo si aún no registraste ninguna."
            error={errors.costo?.message}
          >
            {(control) => <CampoSoles maxLength={11} {...control} {...form.register('costo')} />}
          </Campo>
          <ErrorDeFormulario mensaje={errors.root?.message} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={configurar.isPending}>Cancelar</AlertDialogCancel>
            <Button type="submit" disabled={configurar.isPending}>
              {configurar.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
