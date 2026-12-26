import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  usePostApiInventarioInsumos,
  usePutApiInventarioInsumosId,
} from '@/api/generado/endpoints/inventario/inventario';
import type { InsumoDto, UnidadInsumo } from '@/api/generado/modelos';
import {
  postApiInventarioInsumosBodyNombreMax,
  postApiInventarioInsumosBodyNombreMin,
} from '@/api/generado/zod/inventario/inventario.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { useFichaAbierta, versionDe } from '@/compartido/ficha-abierta';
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
import { Interruptor } from '@/components/ui/interruptor';
import { Selector } from '@/components/ui/selector';
import { UNIDADES } from '../cantidades';
import { useInvalidarInventario } from '../consultas';

const esquema = z.object({
  nombre: z
    .string()
    .trim()
    .min(postApiInventarioInsumosBodyNombreMin, 'Escribe el nombre del insumo.')
    .max(postApiInventarioInsumosBodyNombreMax),
  unidad: z.enum(['Gramo', 'Mililitro', 'Unidad']),
  activo: z.boolean(),
});
type Valores = z.infer<typeof esquema>;
const CAMPOS = ['nombre', 'unidad'] as const;

const escritoDe = (i: InsumoDto | null): Valores => ({
  nombre: i?.nombre ?? '',
  unidad: i?.unidad ?? 'Gramo',
  activo: i?.activo ?? true,
});

/** PA-55 · Crear (insumo = null) o editar un insumo del catálogo, que es de todos los locales (insumos.gestionar). */
export function DialogoInsumo({
  insumo,
  onCerrar,
}: {
  insumo: InsumoDto | null;
  onCerrar: () => void;
}) {
  const invalidar = useInvalidarInventario();
  const { base, cambioAjeno, abrir } = useFichaAbierta(insumo, versionDe);
  const enviando = useRef(false);
  const form = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: escritoDe(insumo),
  });
  const crear = usePostApiInventarioInsumos({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiInventarioInsumosId({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const guardando = crear.isPending || actualizar.isPending;
  const { errors } = form.formState;

  function guardar({ nombre, unidad, activo }: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    const respuesta = {
      onSuccess: () => {
        invalidar();
        toast.success(base ? 'Insumo guardado.' : 'Insumo creado.');
        onCerrar();
      },
      onError: (error: unknown) => {
        enviando.current = false;
        mostrarEnFormulario(error, form.setError, CAMPOS);
      },
    };
    if (base) {
      actualizar.mutate(
        { id: base.id, data: { nombre, unidad, activo, version: base.version } },
        respuesta,
      );
    } else {
      crear.mutate({ data: { nombre, unidad } }, respuesta);
    }
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !guardando && onCerrar()}>
      <AlertDialogContent>
        <form noValidate className="space-y-4" onSubmit={(e) => void form.handleSubmit(guardar)(e)}>
          <AlertDialogHeader>
            <AlertDialogTitle>{base ? 'Editar insumo' : 'Nuevo insumo'}</AlertDialogTitle>
            <AlertDialogDescription>
              El insumo es el mismo en todos los locales; el stock, el mínimo y el costo son de cada
              uno.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <CampoTexto
            etiqueta="Nombre"
            maxLength={postApiInventarioInsumosBodyNombreMax}
            error={errors.nombre?.message}
            {...form.register('nombre')}
          />
          <Campo
            etiqueta="Se mide en"
            ayuda="No se puede cambiar cuando ya está en una receta o tiene movimientos."
            error={errors.unidad?.message}
          >
            {(control) => (
              <Selector {...control} {...form.register('unidad')}>
                {(Object.keys(UNIDADES) as UnidadInsumo[]).map((u) => (
                  <option key={u} value={u}>
                    {UNIDADES[u].texto}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
          {base && (
            <Interruptor
              etiqueta="Activo"
              ayuda="Apagado, no se ofrece en recetas ni compras nuevas."
              {...form.register('activo')}
            />
          )}
          {cambioAjeno ? (
            <AvisoCambioAjeno
              que="este insumo"
              actual="el insumo actual"
              onCargar={() => {
                abrir(insumo);
                form.reset(escritoDe(insumo));
              }}
            />
          ) : (
            <ErrorDeFormulario mensaje={errors.root?.message} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={guardando}>Cancelar</AlertDialogCancel>
            <Button type="submit" disabled={guardando || cambioAjeno}>
              {guardando ? 'Guardando…' : base ? 'Guardar' : 'Crear insumo'}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
