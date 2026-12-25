import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getObtenerProductoQueryKey,
  usePostApiProductos,
  usePutApiProductosId,
} from '@/api/generado/endpoints/productos/productos';
import type { ProductoDetalleDto } from '@/api/generado/modelos';
import {
  postApiProductosBodyDescripcionMax,
  postApiProductosBodyNombreMax,
  postApiProductosBodyNombreMin,
  postApiProductosBodyPrecioBaseMin,
} from '@/api/generado/zod/productos/productos.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { useFichaAbierta, versionDe } from '@/compartido/ficha-abierta';
import { esquemaMonto } from '@/compartido/montos';
import { AvisoCambioAjeno } from '@/components/aviso-cambio-ajeno';
import { Campo } from '@/components/campo';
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
import { CampoSoles } from '@/components/ui/campo-soles';
import { Interruptor } from '@/components/ui/interruptor';
import { Selector } from '@/components/ui/selector';
import { Textarea } from '@/components/ui/textarea';
import { useInvalidarCarta } from '../consultas';

const esquema = z.object({
  categoriaId: z.string().min(1, 'Elige una categoría.'),
  nombre: z
    .string()
    .trim()
    .min(postApiProductosBodyNombreMin, 'Escribe el nombre del producto.')
    .max(postApiProductosBodyNombreMax, `Hasta ${postApiProductosBodyNombreMax} caracteres.`),
  descripcion: z
    .string()
    .trim()
    .max(
      postApiProductosBodyDescripcionMax,
      `Hasta ${postApiProductosBodyDescripcionMax} caracteres.`,
    ),
  precioBase: esquemaMonto({ minimo: postApiProductosBodyPrecioBaseMin }),
  requiereCocina: z.boolean(),
  activo: z.boolean(),
});
type Escrito = z.input<typeof esquema>;
type Valores = z.output<typeof esquema>;
const CAMPOS = ['categoriaId', 'nombre', 'descripcion', 'precioBase'] as const;

function escritoDe(p: ProductoDetalleDto | null): Escrito {
  return {
    categoriaId: p?.categoriaId ?? '',
    nombre: p?.nombre ?? '',
    descripcion: p?.descripcion ?? '',
    precioBase: p ? p.precioBase.toFixed(2) : '',
    requiereCocina: p?.requiereCocina ?? true,
    activo: p?.activo ?? true,
  };
}

interface Props {
  producto: ProductoDetalleDto | null;
  categorias: { id: string; nombre: string }[];
}

/** PA-29 · Crear (producto = null) → POST; editar → PUT con todos los campos. Desactivar pide confirmación (RN-22). */
export function FormularioProducto({ producto, categorias }: Props) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const invalidar = useInvalidarCarta();
  const { base, cambioAjeno, abrir } = useFichaAbierta(producto, versionDe); // RN-150
  const form = useForm<Escrito, unknown, Valores>({
    resolver: zodResolver(esquema),
    defaultValues: escritoDe(producto),
  });
  const crear = usePostApiProductos({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiProductosId({ mutation: { meta: { errorEnPantalla: true } } });
  const [porDesactivar, setPorDesactivar] = useState<Valores | null>(null);
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const { errors, isDirty } = form.formState;
  const guardando = crear.isPending || actualizar.isPending;

  function empezarDe(actual: ProductoDetalleDto) {
    abrir(actual);
    form.reset(escritoDe(actual));
  }

  function guardar(v: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    const data = { ...v, descripcion: v.descripcion || null };
    const onError = (error: unknown) => {
      enviando.current = false;
      mostrarEnFormulario(error, form.setError, CAMPOS);
    };
    if (!base) {
      crear.mutate(
        { data },
        {
          onError,
          // El candado NO se suelta: el formulario sigue a la vista un instante mientras se abre el producto.
          onSuccess: (creado) => {
            invalidar();
            toast.success('Producto creado. Ahora publícalo en tus locales.');
            void navigate(`/carta/productos/${creado.id}`, { replace: true });
          },
        },
      );
      return;
    }
    actualizar.mutate(
      { id: base.id, data: { ...data, version: base.version } },
      {
        onError,
        onSuccess: (guardado) => {
          enviando.current = false;
          queryClient.setQueryData(getObtenerProductoQueryKey(base.id), guardado);
          invalidar();
          empezarDe(guardado);
          toast.success('Producto guardado.');
        },
      },
    );
  }

  function validado(v: Valores) {
    if (base?.activo && !v.activo) setPorDesactivar(v);
    else guardar(v);
  }

  return (
    <>
      <form
        onSubmit={(e) => void form.handleSubmit(validado)(e)}
        noValidate
        aria-label="Datos del producto"
        className="space-y-5 rounded-lg border bg-card p-6"
      >
        <CampoTexto
          etiqueta="Nombre"
          maxLength={postApiProductosBodyNombreMax}
          autoFocus={!producto}
          error={errors.nombre?.message}
          {...form.register('nombre')}
        />
        <Campo etiqueta="Categoría" error={errors.categoriaId?.message}>
          {(control) => (
            <Selector {...control} {...form.register('categoriaId')}>
              {!producto && <option value="">Elige una categoría</option>}
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
        <Campo etiqueta="Descripción (opcional)" error={errors.descripcion?.message}>
          {(control) => (
            <Textarea
              maxLength={postApiProductosBodyDescripcionMax}
              {...control}
              {...form.register('descripcion')}
            />
          )}
        </Campo>
        <Campo
          etiqueta="Precio base (con IGV)"
          ayuda={
            producto
              ? 'Cambiarlo no cambia el precio de los locales donde ya está publicado.'
              : 'Es el que se propone al publicarlo en un local.'
          }
          error={errors.precioBase?.message}
        >
          {(control) => <CampoSoles {...control} {...form.register('precioBase')} />}
        </Campo>

        <div className="divide-y border-y">
          <Interruptor
            etiqueta="Pasa por cocina"
            ayuda="Apágalo en lo que no se prepara, como una bebida embotellada."
            {...form.register('requiereCocina')}
          />
          <Interruptor
            etiqueta="Activo"
            ayuda="Apagado, sale de la carta de todos los locales."
            {...form.register('activo')}
          />
        </div>

        {cambioAjeno ? (
          <AvisoCambioAjeno
            que="este producto"
            actual="el producto actual"
            onCargar={() => producto && empezarDe(producto)}
          />
        ) : (
          <ErrorDeFormulario mensaje={errors.root?.message} />
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={guardando || cambioAjeno || (!!base && !isDirty)}
        >
          {guardando ? 'Guardando…' : producto ? 'Guardar' : 'Crear producto'}
        </Button>
      </form>

      <AlertDialog
        open={porDesactivar !== null}
        onOpenChange={(abierto) => !abierto && setPorDesactivar(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desactivar {producto?.nombre}?</AlertDialogTitle>
            <AlertDialogDescription>
              Sale de la carta de todos los locales. Los pedidos que ya lo tienen no cambian, y
              puedes activarlo de nuevo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No desactivar</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                if (porDesactivar) guardar(porDesactivar);
                setPorDesactivar(null);
              }}
            >
              Desactivar producto
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
