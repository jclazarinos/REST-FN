import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getGetApiProductosProductoIdRecetaQueryKey,
  useGetApiProductosProductoIdReceta,
  usePutApiProductosProductoIdReceta,
} from '@/api/generado/endpoints/recetas/recetas';
import type { RecetaDto, UnidadInsumo } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { mostrarEnFormulario } from '@/compartido/errores';
import { useFichaAbierta, versionDe } from '@/compartido/ficha-abierta';
import { AvisoCambioAjeno } from '@/components/aviso-cambio-ajeno';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { esquemaCantidad } from '../cantidades';
import { BuscarInsumo } from '../componentes/buscar-insumo';
import { CampoCantidad } from '../componentes/campo-cantidad';
import { Pagina } from '../componentes/pagina';

const MAXIMO = 50; // GuardarRecetaRequest.Items

const esquema = z.object({
  items: z
    .array(
      z.object({
        insumoId: z.string(),
        nombre: z.string(),
        unidad: z.custom<UnidadInsumo>(),
        cantidad: esquemaCantidad(),
      }),
    )
    .max(MAXIMO, `Hasta ${MAXIMO} insumos por receta.`),
});
type Escrito = z.input<typeof esquema>;
type Valores = z.output<typeof esquema>;

const escritoDe = (r: RecetaDto): Escrito => ({
  items: r.items.map((i) => ({
    insumoId: i.insumoId,
    nombre: i.insumo,
    unidad: i.unidad,
    cantidad: String(i.cantidad),
  })),
});

/** PA-56 · Ruta /carta/productos/{id}/receta (insumos.gestionar). Lo que gasta UNA unidad del producto (CU-72). */
export function RecetaPagina() {
  const { productoId = '' } = useParams();
  // El PUT reemplaza la receta: se edita siempre sobre lo recién pedido, y volver a la pestaña no lo cambia.
  const receta = useGetApiProductosProductoIdReceta(productoId, {
    query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });
  const volver = {
    volverA: `/carta/productos/${productoId}`,
    volver: 'Volver al producto',
  };
  if (receta.isPending || falloLaCarga(receta)) {
    return (
      <Pagina titulo="Receta" {...volver}>
        {receta.isPending ? (
          <Skeleton className="h-96" />
        ) : (
          <EstadoDeError error={receta.error} onReintentar={() => void receta.refetch()} />
        )}
      </Pagina>
    );
  }
  return (
    <Pagina titulo={`Receta de ${receta.data.producto}`} {...volver}>
      <FormularioReceta key={productoId} receta={receta.data} />
    </Pagina>
  );
}

function FormularioReceta({ receta }: { receta: RecetaDto }) {
  const queryClient = useQueryClient();
  const enviando = useRef(false);
  const { base, cambioAjeno, abrir } = useFichaAbierta(receta, versionDe);
  const form = useForm<Escrito, unknown, Valores>({
    resolver: zodResolver(esquema),
    defaultValues: escritoDe(receta),
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });
  const guardarReceta = usePutApiProductosProductoIdReceta({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const { errors, isDirty } = form.formState;

  function empezarDe(actual: RecetaDto) {
    abrir(actual);
    form.reset(escritoDe(actual));
  }

  function guardar({ items }: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    guardarReceta.mutate(
      {
        productoId: base.productoId,
        data: {
          version: base.version,
          items: items.map(({ insumoId, cantidad }) => ({ insumoId, cantidad })),
        },
      },
      {
        onSuccess: (guardada) => {
          enviando.current = false;
          queryClient.setQueryData(
            getGetApiProductosProductoIdRecetaQueryKey(base.productoId),
            guardada,
          );
          empezarDe(guardada);
          toast.success('Receta guardada.');
        },
        onError: (error) => {
          enviando.current = false;
          mostrarEnFormulario(
            error,
            form.setError,
            items.map((_, i) => `items.${i}.cantidad` as const),
          );
        },
      },
    );
  }

  return (
    <form
      noValidate
      aria-label="Receta"
      className="space-y-5 rounded-lg border bg-card p-6"
      onSubmit={(e) => void form.handleSubmit(guardar)(e)}
    >
      <p className="text-sm text-muted-foreground">
        Lo que gasta un solo plato. Un producto que se vende tal cual, como una gaseosa, lleva 1
        unidad de su propio insumo.
      </p>
      {fields.length === 0 ? (
        <p className="rounded-lg border p-4 text-center text-muted-foreground">
          Sin receta: vender este producto no descuenta nada del inventario.
        </p>
      ) : (
        <ul aria-label="Insumos de la receta" className="divide-y border-y">
          {fields.map((campo, i) => (
            <li key={campo.id} className="py-4">
              <div
                role="group"
                aria-label={campo.nombre}
                className="grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-2 sm:grid-cols-[1fr_12rem_auto]"
              >
                <p className="self-center font-medium break-words">{campo.nombre}</p>
                <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
                  <CampoCantidad
                    etiqueta="Cantidad"
                    unidad={campo.unidad}
                    error={errors.items?.[i]?.cantidad?.message}
                    {...form.register(`items.${i}.cantidad`)}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="self-center"
                  aria-label={`Quitar ${campo.nombre}`}
                  onClick={() => remove(i)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <BuscarInsumo
        agregados={fields.map((f) => f.insumoId)}
        onAgregar={(i) =>
          append({ insumoId: i.id, nombre: i.nombre, unidad: i.unidad, cantidad: '' })
        }
      />

      {cambioAjeno ? (
        <AvisoCambioAjeno
          que="este producto o su receta"
          actual="la receta actual"
          onCargar={() => empezarDe(receta)}
        />
      ) : (
        <ErrorDeFormulario
          mensaje={errors.root?.message ?? errors.items?.root?.message ?? errors.items?.message}
        />
      )}
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={guardarReceta.isPending || cambioAjeno || !isDirty}
      >
        {guardarReceta.isPending ? 'Guardando…' : 'Guardar receta'}
      </Button>
    </form>
  );
}
