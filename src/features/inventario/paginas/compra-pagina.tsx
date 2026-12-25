import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { useFieldArray, useForm, useWatch, type Control } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { usePostApiInventarioCompras } from '@/api/generado/endpoints/inventario/inventario';
import type { UnidadInsumo } from '@/api/generado/modelos';
import {
  postApiInventarioComprasBodyLineasMax,
  postApiInventarioComprasBodyMotivoMax,
  postApiInventarioComprasBodyMotivoMin,
} from '@/api/generado/zod/inventario/inventario.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { formatearSoles } from '@/compartido/formato';
import { esquemaMonto, leerMonto, sumar } from '@/compartido/montos';
import { AvisoAlSalir } from '@/components/aviso-al-salir';
import { Campo } from '@/components/campo';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Button } from '@/components/ui/button';
import { CampoSoles } from '@/components/ui/campo-soles';
import { Input } from '@/components/ui/input';
import { costoLegible, esquemaCantidad, esquemaMotivo, leerCantidad } from '../cantidades';
import { BuscarInsumo } from '../componentes/buscar-insumo';
import { CampoCantidad } from '../componentes/campo-cantidad';
import { Pagina } from '../componentes/pagina';
import { useInvalidarInventario } from '../consultas';

const esquema = z.object({
  motivo: esquemaMotivo(
    postApiInventarioComprasBodyMotivoMin,
    postApiInventarioComprasBodyMotivoMax,
    'Escribe de dónde vino: el proveedor o la boleta.',
  ),
  lineas: z
    .array(
      z.object({
        insumoId: z.string(),
        nombre: z.string(),
        unidad: z.custom<UnidadInsumo>(),
        cantidad: esquemaCantidad(),
        costoTotal: esquemaMonto(),
      }),
    )
    .min(1, 'Agrega al menos un insumo.')
    .max(
      postApiInventarioComprasBodyLineasMax,
      `Hasta ${postApiInventarioComprasBodyLineasMax} insumos por compra.`,
    ),
});
type Escrito = z.input<typeof esquema>;
type Valores = z.output<typeof esquema>;

/** PA-57 · Ruta /inventario/compra (inventario.operar). Una compra con sus líneas: entra completa o no entra (CU-73). */
export function CompraPagina() {
  const invalidar = useInvalidarInventario();
  const navigate = useNavigate();
  const enviando = useRef(false);
  const form = useForm<Escrito, unknown, Valores>({
    resolver: zodResolver(esquema),
    defaultValues: { motivo: '', lineas: [] },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'lineas' });
  const comprar = usePostApiInventarioCompras({ mutation: { meta: { errorEnPantalla: true } } });
  const { errors } = form.formState;
  const [motivo, lineas] = useWatch({ control: form.control, name: ['motivo', 'lineas'] });
  const hay = !!motivo.trim() || lineas.length > 0;

  function guardar({ motivo, lineas }: Valores) {
    if (enviando.current) return;
    enviando.current = true; // no se suelta al guardar: la pantalla se cierra
    comprar.mutate(
      {
        data: {
          motivo,
          lineas: lineas.map(({ insumoId, cantidad, costoTotal }) => ({
            insumoId,
            cantidad,
            costoTotal,
          })),
        },
      },
      {
        onSuccess: () => {
          invalidar();
          toast.success('Compra registrada. El stock ya subió.');
          void navigate('/inventario', { replace: true });
        },
        onError: (error) => {
          enviando.current = false;
          mostrarEnFormulario(error, form.setError, [
            'motivo',
            ...lineas.flatMap(
              (_, i) => [`lineas.${i}.cantidad`, `lineas.${i}.costoTotal`] as const,
            ),
          ]);
        },
      },
    );
  }

  return (
    <Pagina titulo="Registrar compra" volverA="/inventario" volver="Volver al inventario">
      <form
        noValidate
        aria-label="Datos de la compra"
        className="space-y-5 rounded-lg border bg-card p-6"
        onSubmit={(e) => void form.handleSubmit(guardar)(e)}
      >
        <Campo
          etiqueta="Proveedor o boleta"
          ayuda='Queda en los movimientos: "Mercado, boleta 001-234".'
          error={errors.motivo?.message}
        >
          {(control) => (
            <Input
              autoComplete="off"
              maxLength={postApiInventarioComprasBodyMotivoMax}
              {...control}
              {...form.register('motivo')}
            />
          )}
        </Campo>

        {fields.length > 0 && (
          <ul aria-label="Insumos comprados" className="divide-y border-y">
            {fields.map((campo, i) => (
              <li key={campo.id} className="py-4">
                <div role="group" aria-label={campo.nombre} className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 font-medium break-words">{campo.nombre}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar ${campo.nombre}`}
                      onClick={() => remove(i)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <CampoCantidad
                      etiqueta="Cantidad"
                      unidad={campo.unidad}
                      error={errors.lineas?.[i]?.cantidad?.message}
                      {...form.register(`lineas.${i}.cantidad`)}
                    />
                    <Campo etiqueta="Costo total" error={errors.lineas?.[i]?.costoTotal?.message}>
                      {(control) => (
                        <CampoSoles
                          maxLength={11}
                          {...control}
                          {...form.register(`lineas.${i}.costoTotal`)}
                        />
                      )}
                    </Campo>
                  </div>
                  <CostoDeLaLinea control={form.control} indice={i} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {fields.length > 0 && (
          <p className="text-right font-medium">
            Total {formatearSoles(sumar(...lineas.map((l) => leerMonto(l.costoTotal) ?? 0)))}
          </p>
        )}

        <BuscarInsumo
          agregados={fields.map((f) => f.insumoId)}
          onAgregar={(insumo) => {
            append({
              insumoId: insumo.id,
              nombre: insumo.nombre,
              unidad: insumo.unidad,
              cantidad: '',
              costoTotal: '',
            });
            form.clearErrors('lineas');
          }}
        />

        <ErrorDeFormulario
          mensaje={errors.root?.message ?? errors.lineas?.root?.message ?? errors.lineas?.message}
        />
        <Button type="submit" size="lg" className="w-full" disabled={comprar.isPending}>
          {comprar.isPending ? 'Registrando…' : 'Registrar compra'}
        </Button>
      </form>
      <AvisoAlSalir
        hay={hay}
        hayAhora={() => hay && !enviando.current}
        titulo="La compra no está registrada"
        accion="Salir sin registrar"
      />
    </Pagina>
  );
}

/** "Sale a S/ 32.00 por kg": delata una cantidad en kilos escrita donde van gramos. */
function CostoDeLaLinea({
  control,
  indice,
}: {
  control: Control<Escrito, unknown, Valores>;
  indice: number;
}) {
  const linea = useWatch({ control, name: `lineas.${indice}` });
  const cantidad = linea && leerCantidad(linea.cantidad);
  const costo = linea && leerMonto(linea.costoTotal);
  if (!cantidad || !costo) return null;
  return (
    <p className="text-sm text-muted-foreground">
      Sale a {costoLegible(costo / cantidad, linea.unidad)}.
    </p>
  );
}
