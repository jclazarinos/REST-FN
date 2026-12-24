import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { ErrorApi } from '@/api/error-api';
import { getGetApiCartaQueryKey } from '@/api/generado/endpoints/carta/carta';
import { usePostApiDelivery } from '@/api/generado/endpoints/delivery/delivery';
import { postApiDeliveryBodyObservacionesMax as OBSERVACIONES_MAXIMO } from '@/api/generado/zod/delivery/delivery.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { AvisoAlSalir } from '@/components/aviso-al-salir';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/features/auth';
import { aDetalles, CartaDelDia, PorEnviar, useAgotados, useBorrador } from '@/features/salon';
import { CampoTexto } from '../componentes/campo-texto';
import { useInvalidarDelivery } from '../consultas';
import { CAMPOS_CONTACTO, CONTACTO_VACIO, esquemaContacto } from '../contacto';

const esquema = esquemaContacto.extend({
  observaciones: z
    .string()
    .trim()
    .max(OBSERVACIONES_MAXIMO, `Hasta ${OBSERVACIONES_MAXIMO} caracteres.`),
});
type Valores = z.output<typeof esquema>;
const CAMPOS = [...CAMPOS_CONTACTO, 'observaciones'] as const;

/**
 * PA-21 · Ruta /delivery/nuevo (delivery.gestionar). Registrar un delivery (CU-25): los platos se eligen como en la
 * comanda (RF-07) y van con los datos de contacto en una sola petición. En un local sin delivery (RN-135) no se llega a
 * llenar nada: se explica y se vuelve al panel.
 */
export function RegistrarDeliveryPagina() {
  const habilitado = useSesion()?.local?.deliveryHabilitado ?? false;
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Delivery">
          <Link to="/delivery">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold">Registrar delivery</h1>
      </header>
      {habilitado ? (
        <Registro />
      ) : (
        <p role="note" className="rounded-md border bg-card px-3 py-2 text-sm">
          Este local no tiene el delivery habilitado. Lo activa quien gestiona los locales.
        </p>
      )}
    </main>
  );
}

function Registro() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const invalidar = useInvalidarDelivery();
  const borrador = useBorrador();
  const agotados = useAgotados();
  const [vista, setVista] = useState<'carta' | 'pedido'>('carta');
  const form = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: { ...CONTACTO_VACIO, observaciones: '' },
  });
  const registrar = usePostApiDelivery({ mutation: { meta: { errorEnPantalla: true } } });
  const enviando = useRef(false); // dos toques seguidos pasan los dos la validación (asíncrona): solo envía uno
  const registrado = useRef(false); // ya guardado: la navegación que sigue no pierde nada
  const { errors, isDirty } = form.formState;
  const ocupado = registrar.isPending;

  function enviar({ referencia, observaciones, ...contacto }: Valores) {
    if (enviando.current) return;
    if (!borrador.hayPorEnviar()) {
      form.setError('root', { message: 'Agrega al menos un plato de la carta.' });
      return;
    }
    enviando.current = true;
    registrar.mutate(
      {
        data: {
          ...contacto,
          referencia: referencia || null,
          observaciones: observaciones || null,
          detalles: aDetalles(borrador.platos),
        },
      },
      {
        onSuccess: (pedido) => {
          registrado.current = true;
          invalidar();
          toast.success(`Delivery n.º ${pedido.numero} registrado: los platos van a cocina.`);
          navigate(`/delivery/${pedido.id}`, { replace: true });
        },
        onError: (error) => {
          // Un plato se agotó mientras se escribía (RN-24): la carta recargada dice cuál.
          if (error instanceof ErrorApi && error.status === 422) {
            void queryClient.invalidateQueries({ queryKey: getGetApiCartaQueryKey() });
          }
          if (error instanceof ErrorApi && error.status === 0) invalidar();
          mostrarEnFormulario(error, form.setError, CAMPOS, {
            porCodigo: {
              // Sin red no se sabe si llegó: repetir a ciegas prepararía el pedido dos veces (como RF-12).
              0: 'No se pudo confirmar el registro. Antes de repetirlo, revisa en Delivery, Por despachar, si ya aparece.',
            },
          });
        },
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <>
      {/* Tablet vertical: una columna con el selector. Horizontal (lg): la carta y el pedido a la vez. */}
      <div className="grid grid-cols-2 gap-2 lg:hidden" role="group" aria-label="Vista">
        <Button
          variant={vista === 'carta' ? 'secondary' : 'outline'}
          aria-pressed={vista === 'carta'}
          onClick={() => setVista('carta')}
        >
          Carta
        </Button>
        <Button
          variant={vista === 'pedido' ? 'secondary' : 'outline'}
          aria-pressed={vista === 'pedido'}
          onClick={() => setVista('pedido')}
        >
          Pedido y datos ({borrador.cantidad})
        </Button>
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6">
        <section aria-label="Carta" className={cn(vista !== 'carta' && 'hidden lg:block')}>
          <CartaDelDia onElegir={borrador.agregar} />
        </section>

        <section
          aria-label="Pedido y datos"
          className={cn('space-y-6', vista !== 'pedido' && 'hidden lg:block')}
        >
          <PorEnviar borrador={borrador} agotados={agotados} deshabilitado={ocupado} />

          <form
            onSubmit={(e) => void form.handleSubmit(enviar)(e)}
            noValidate
            className="space-y-4"
          >
            <h2 className="text-lg font-medium">Datos de la entrega</h2>
            <CampoTexto
              etiqueta="Dirección"
              error={errors.direccion?.message}
              {...form.register('direccion')}
            />
            <CampoTexto
              etiqueta="Referencia (opcional)"
              placeholder="Puerta verde, frente al parque"
              error={errors.referencia?.message}
              {...form.register('referencia')}
            />
            <CampoTexto
              etiqueta="Nombre"
              error={errors.nombreContacto?.message}
              {...form.register('nombreContacto')}
            />
            <CampoTexto
              etiqueta="Teléfono"
              type="tel"
              error={errors.telefonoContacto?.message}
              {...form.register('telefonoContacto')}
            />
            <CampoTexto
              etiqueta="Observaciones (opcional)"
              error={errors.observaciones?.message}
              {...form.register('observaciones')}
            />

            {errors.root && (
              <p
                role="alert"
                className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
              >
                {errors.root.message}
              </p>
            )}
            {borrador.cantidad > 0 && (
              <p className="flex justify-between gap-3 text-base font-semibold">
                <span>Total estimado</span>
                <span className="tabular-nums">{formatearSoles(borrador.estimado)}</span>
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={ocupado}>
              {ocupado ? 'Registrando…' : 'Registrar delivery'}
            </Button>
          </form>
        </section>
      </div>

      <AvisoAlSalir
        hay={isDirty || borrador.cantidad > 0}
        hayAhora={() => !registrado.current && (isDirty || borrador.hayPorEnviar())}
        titulo="Tienes un delivery sin registrar"
        accion="Salir sin registrar"
      />
    </>
  );
}
