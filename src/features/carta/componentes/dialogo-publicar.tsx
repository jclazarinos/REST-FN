import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getObtenerProductoQueryKey,
  usePutApiProductosIdLocalesLocalId,
} from '@/api/generado/endpoints/productos/productos';
import type { ProductoDetalleDto, ProductoSedeDto } from '@/api/generado/modelos';
import { putApiProductosIdLocalesLocalIdBodyPrecioMin } from '@/api/generado/zod/productos/productos.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { useFichaAbierta } from '@/compartido/ficha-abierta';
import { formatearSoles } from '@/compartido/formato';
import { esquemaMonto } from '@/compartido/montos';
import { AvisoCambioAjeno } from '@/components/aviso-cambio-ajeno';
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
import { Interruptor } from '@/components/ui/interruptor';
import { useInvalidarCarta } from '../consultas';

const esquema = z.object({
  precio: esquemaMonto({ minimo: putApiProductosIdLocalesLocalIdBodyPrecioMin }),
  visible: z.boolean(),
});
type Escrito = z.input<typeof esquema>;
type Valores = z.output<typeof esquema>;
const CAMPOS = ['precio'] as const;

type Oferta = ProductoSedeDto | undefined;

/** RN-151: lo que se ve de la oferta. Sin versión: la cocina marca "agotado" en la misma fila y daría avisos falsos. */
const loQueSeVe = (oferta: Oferta) =>
  oferta ? `${oferta.precio} ${oferta.visible}` : 'sin publicar';

interface Props {
  producto: ProductoDetalleDto;
  localId: string;
  local: string;
  /** La oferta como está ahora: si cambia con el cuadro abierto, se avisa (RF-23). */
  oferta: Oferta;
  onCerrar: () => void;
}

/**
 * PA-30 · Publicar en un local, o cambiar su precio y si se ve. El precio se envía SIEMPRE: el PUT reemplaza la oferta y,
 * sin precio, el backend la devuelve al precio base.
 */
export function DialogoPublicar({ producto, localId, local, oferta, onCerrar }: Props) {
  const queryClient = useQueryClient();
  const invalidar = useInvalidarCarta();
  const enviando = useRef(false);
  const { base, cambioAjeno, abrir } = useFichaAbierta(oferta, loQueSeVe);
  const escritoDe = (o: Oferta): Escrito => ({
    precio: (o?.precio ?? producto.precioBase).toFixed(2),
    visible: o?.visible ?? true,
  });
  const form = useForm<Escrito, unknown, Valores>({
    resolver: zodResolver(esquema),
    defaultValues: escritoDe(oferta),
  });
  const publicar = usePutApiProductosIdLocalesLocalId({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const { errors } = form.formState;

  function empezarDe(actual: Oferta) {
    abrir(actual);
    form.reset(escritoDe(actual));
  }

  function enviar(v: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    publicar.mutate(
      {
        id: producto.id,
        localId,
        data: { ...v, anterior: base ? { precio: base.precio, visible: base.visible } : null },
      },
      {
        onSuccess: (guardado) => {
          queryClient.setQueryData(getObtenerProductoQueryKey(producto.id), guardado);
          invalidar();
          toast.success(base ? `Guardado en ${local}.` : `Publicado en ${local}.`);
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
    <AlertDialog open onOpenChange={(abierto) => !abierto && !publicar.isPending && onCerrar()}>
      <AlertDialogContent>
        <form noValidate className="space-y-4" onSubmit={(e) => void form.handleSubmit(enviar)(e)}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {producto.nombre} en {local}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Precio base: {formatearSoles(producto.precioBase)}. Los pedidos ya tomados no cambian.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Campo etiqueta="Precio en este local (con IGV)" error={errors.precio?.message}>
            {(control) => <CampoSoles {...control} {...form.register('precio')} />}
          </Campo>
          <Interruptor
            etiqueta="Se muestra en la carta"
            ayuda="Apagado, el local no puede pedirlo, pero conserva su precio."
            {...form.register('visible')}
          />
          {cambioAjeno ? (
            <AvisoCambioAjeno
              que={`este producto en ${local}`}
              actual="los datos actuales"
              onCargar={() => empezarDe(oferta)}
            />
          ) : (
            <ErrorDeFormulario mensaje={errors.root?.message} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={publicar.isPending}>Cancelar</AlertDialogCancel>
            <Button type="submit" disabled={publicar.isPending || cambioAjeno}>
              {publicar.isPending ? 'Guardando…' : base ? 'Guardar' : 'Publicar'}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
