import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  usePostApiCategorias,
  usePutApiCategoriasId,
} from '@/api/generado/endpoints/categorias/categorias';
import type { CategoriaDto } from '@/api/generado/modelos';
import {
  postApiCategoriasBodyDescripcionMax,
  postApiCategoriasBodyNombreMax,
  postApiCategoriasBodyNombreMin,
  postApiCategoriasBodyOrdenMax,
} from '@/api/generado/zod/categorias/categorias.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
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
import { Input } from '@/components/ui/input';
import { Interruptor } from '@/components/ui/interruptor';
import { Textarea } from '@/components/ui/textarea';
import { useInvalidarCarta } from '../consultas';

const esquema = z.object({
  nombre: z
    .string()
    .trim()
    .min(postApiCategoriasBodyNombreMin, 'Escribe el nombre de la categoría.')
    .max(postApiCategoriasBodyNombreMax, `Hasta ${postApiCategoriasBodyNombreMax} caracteres.`),
  descripcion: z
    .string()
    .trim()
    .max(
      postApiCategoriasBodyDescripcionMax,
      `Hasta ${postApiCategoriasBodyDescripcionMax} caracteres.`,
    ),
  orden: z
    .string()
    .trim()
    .refine(
      (v) => /^\d+$/.test(v) && Number(v) <= postApiCategoriasBodyOrdenMax,
      `Escribe un número entero de 0 a ${postApiCategoriasBodyOrdenMax}.`,
    ),
  activa: z.boolean(),
});
type Valores = z.infer<typeof esquema>;
const CAMPOS = ['nombre', 'descripcion', 'orden'] as const;

interface Props {
  categoria: CategoriaDto | null;
  posicionSugerida: number;
  onCerrar: () => void;
}

/**
 * PA-31 · Crear (categoria = null) o editar. Desactivarla pasa por un segundo paso, porque saca sus productos de la carta
 * de todos los locales. Si el backend rechaza, se vuelve al formulario con el motivo y lo escrito.
 */
export function DialogoCategoria({ categoria, posicionSugerida, onCerrar }: Props) {
  const invalidar = useInvalidarCarta();
  const [porDesactivar, setPorDesactivar] = useState<Valores | null>(null);
  const enviando = useRef(false);
  const form = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: {
      nombre: categoria?.nombre ?? '',
      descripcion: categoria?.descripcion ?? '',
      orden: String(posicionSugerida),
      activa: categoria?.activa ?? true,
    },
  });
  const crear = usePostApiCategorias({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiCategoriasId({ mutation: { meta: { errorEnPantalla: true } } });
  const guardando = crear.isPending || actualizar.isPending;
  const { errors } = form.formState;

  function guardar({ activa, ...v }: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    const datos = { ...v, descripcion: v.descripcion || null, orden: Number(v.orden) };
    const respuesta = {
      onSuccess: () => {
        invalidar();
        toast.success(categoria ? 'Categoría guardada.' : 'Categoría creada.');
        onCerrar();
      },
      // El candado solo se suelta si falla: al guardar, el diálogo se cierra.
      onError: (error: unknown) => {
        enviando.current = false;
        setPorDesactivar(null);
        mostrarEnFormulario(error, form.setError, CAMPOS);
      },
    };
    if (categoria) {
      actualizar.mutate({ id: categoria.id, data: { ...datos, activa } }, respuesta);
    } else {
      crear.mutate({ data: datos }, respuesta);
    }
  }

  function validado(v: Valores) {
    if (categoria?.activa && !v.activa) setPorDesactivar(v);
    else guardar(v);
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !guardando && onCerrar()}>
      <AlertDialogContent>
        {porDesactivar ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Desactivar {categoria?.nombre}?</AlertDialogTitle>
              <AlertDialogDescription>
                Todos sus productos salen de la carta de todos los locales hasta que la actives de
                nuevo.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" disabled={guardando} onClick={() => setPorDesactivar(null)}>
                Volver
              </Button>
              <Button
                variant="destructive"
                disabled={guardando}
                onClick={() => guardar(porDesactivar)}
              >
                {guardando ? 'Guardando…' : 'Desactivar categoría'}
              </Button>
            </AlertDialogFooter>
          </>
        ) : (
          <form
            noValidate
            className="space-y-4"
            onSubmit={(e) => void form.handleSubmit(validado)(e)}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>
                {categoria ? 'Editar categoría' : 'Nueva categoría'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                Agrupa los productos en la carta de todos los locales.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <CampoTexto
              etiqueta="Nombre"
              maxLength={postApiCategoriasBodyNombreMax}
              error={errors.nombre?.message}
              {...form.register('nombre')}
            />
            <Campo etiqueta="Descripción (opcional)" error={errors.descripcion?.message}>
              {(control) => (
                <Textarea
                  maxLength={postApiCategoriasBodyDescripcionMax}
                  {...control}
                  {...form.register('descripcion')}
                />
              )}
            </Campo>
            <Campo
              etiqueta="Posición"
              ayuda="La menor va primero en la carta."
              error={errors.orden?.message}
            >
              {(control) => (
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  className="w-28 tabular-nums"
                  {...control}
                  {...form.register('orden')}
                />
              )}
            </Campo>
            {categoria && (
              <Interruptor
                etiqueta="Activa"
                ayuda="Apagada, sus productos no aparecen en ninguna carta."
                {...form.register('activa')}
              />
            )}
            <ErrorDeFormulario mensaje={errors.root?.message} />
            <AlertDialogFooter>
              <AlertDialogCancel disabled={guardando}>Cancelar</AlertDialogCancel>
              <Button type="submit" disabled={guardando}>
                {guardando ? 'Guardando…' : categoria ? 'Guardar' : 'Crear categoría'}
              </Button>
            </AlertDialogFooter>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
