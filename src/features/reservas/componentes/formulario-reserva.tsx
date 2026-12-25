import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ErrorApi } from '@/api/error-api';
import { useGetApiMesas } from '@/api/generado/endpoints/mesas/mesas';
import {
  useGetApiReservas,
  usePostApiReservas,
  usePutApiReservasId,
} from '@/api/generado/endpoints/reservas/reservas';
import type { ReservaDto } from '@/api/generado/modelos';
import {
  postApiReservasBodyNotaMax as NOTA_MAXIMA,
  postApiReservasBodyPersonasMax as PERSONAS_MAXIMO,
} from '@/api/generado/zod/reservas/reservas.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { mostrarEnFormulario } from '@/compartido/errores';
import { contarPersonas, hoyEnLima, leerDia } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { Aviso } from '@/components/aviso';
import { Campo } from '@/components/campo';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Selector } from '@/components/ui/selector';
import { Textarea } from '@/components/ui/textarea';
import { useTienePermiso } from '@/features/auth';
import { useInvalidarReservas } from '../consultas';
import {
  cuerpoDe,
  duraciones,
  escritoDe,
  esquemaReserva,
  formatearDuracion,
  opcionesDeMesa,
  type OpcionDeMesa,
  type ValoresReserva,
} from '../esquemas';
import { ElegirCliente } from './elegir-cliente';

const CAMPOS = ['fecha', 'hora', 'personas', 'mesaId', 'nota'] as const;

/** PA-47 · Reservar (reserva = null) → POST; editar → PUT, que reemplaza los datos y exige la versión (RN-144). */
export function FormularioReserva({ reserva, dia }: { reserva: ReservaDto | null; dia?: string }) {
  const navigate = useNavigate();
  const invalidar = useInvalidarReservas();
  const puedeElegir = useTienePermiso(Permisos.ClientesGestionar);
  // RN-144: la reserva tal como se abrió. Un 409 la vuelve a pedir; guardar con ESA versión nueva y estos datos viejos
  // pisaría el cambio de la otra persona, así que solo se avanza al cargar la actual.
  const [base, setBase] = useState(reserva);
  const cambioAjeno = !!reserva && !!base && reserva.version !== base.version;

  const form = useForm<ValoresReserva>({
    resolver: zodResolver(esquemaReserva),
    defaultValues: escritoDe(reserva, dia),
  });
  const crear = usePostApiReservas({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiReservasId({ mutation: { meta: { errorEnPantalla: true } } });
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const { errors, isDirty } = form.formState;
  const guardando = crear.isPending || actualizar.isPending;

  const [fecha, hora, personas, duracion, mesaId] = useWatch({
    control: form.control,
    name: ['fecha', 'hora', 'personas', 'duracion', 'mesaId'],
  });
  const mesas = useGetApiMesas();
  const delDia = useGetApiReservas(
    { Fecha: fecha },
    { query: { enabled: leerDia(fecha, '') !== '', staleTime: 0 } },
  );
  const opciones = opcionesDeMesa(
    mesas.data ?? [],
    delDia.data ?? [],
    { fecha, hora, personas, duracion },
    base?.id,
  );
  const elegida = opciones.find((m) => m.id === mesaId);
  const noSirve = elegida?.impide && `La mesa ${elegida.numero} no sirve: ${elegida.impide}.`;

  function guardar(v: ValoresReserva) {
    if (enviando.current || noSirve) return;
    enviando.current = true;
    const data = cuerpoDe(v);
    const respuesta = {
      onError: (error: unknown) => {
        enviando.current = false;
        // El 409 de la mesa (RN-108) va en su campo; el de la versión lo explica el aviso de abajo.
        const detalle = error instanceof ErrorApi && error.status === 409 && error.problema?.detail;
        if (detalle && detalle.startsWith('La mesa')) form.setError('mesaId', { message: detalle });
        else mostrarEnFormulario(error, form.setError, CAMPOS);
      },
      // El candado NO se suelta: el formulario sigue a la vista un instante mientras se abre la agenda.
      onSuccess: (guardada: ReservaDto) => {
        invalidar();
        toast.success(base ? 'Reserva guardada.' : `Reserva de ${guardada.cliente} registrada.`);
        void navigate(
          guardada.fecha === hoyEnLima() ? '/reservas' : `/reservas?fecha=${guardada.fecha}`,
          { replace: true },
        );
      },
    };
    if (base)
      actualizar.mutate({ id: base.id, data: { ...data, version: base.version } }, respuesta);
    else crear.mutate({ data }, respuesta);
  }

  function cargarActual(actual: ReservaDto) {
    setBase(actual);
    form.reset(escritoDe(actual));
  }

  // `deps`: la mesa depende de estos campos, y el día de la hora. Sin ellas, un error viejo se quedaría a la vista.
  return (
    <form
      onSubmit={(e) => void form.handleSubmit(guardar)(e)}
      noValidate
      aria-label="Datos de la reserva"
      className="space-y-5 rounded-lg border bg-card p-6"
    >
      <Controller
        control={form.control}
        name="cliente"
        render={({ field }) => (
          <ElegirCliente
            cliente={field.value}
            puedeElegir={puedeElegir}
            error={errors.cliente?.message}
            onElegir={field.onChange}
          />
        )}
      />

      <div className="grid gap-5 border-t pt-5 sm:grid-cols-2">
        <Campo etiqueta="Día" error={errors.fecha?.message}>
          {(control) => (
            <Input
              type="date"
              min={hoyEnLima()}
              {...control}
              {...form.register('fecha', { deps: ['hora', 'mesaId'] })}
            />
          )}
        </Campo>
        <Campo etiqueta="Hora" error={errors.hora?.message}>
          {(control) => (
            <Input
              type="time"
              {...control}
              {...form.register('hora', { deps: ['fecha', 'mesaId'] })}
            />
          )}
        </Campo>
        <Campo etiqueta="Personas" error={errors.personas?.message}>
          {(control) => (
            <Input
              inputMode="numeric"
              autoComplete="off"
              maxLength={String(PERSONAS_MAXIMO).length}
              {...control}
              {...form.register('personas', { deps: ['mesaId'] })}
            />
          )}
        </Campo>
        <Campo etiqueta="Duración" error={errors.duracion?.message}>
          {(control) => (
            <Selector {...control} {...form.register('duracion', { deps: ['mesaId'] })}>
              {!base && <option value="">La habitual</option>}
              {duraciones(base ? escritoDe(base).duracion : '').map((m) => (
                <option key={m} value={m}>
                  {formatearDuracion(m)}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
      </div>

      <Controller
        control={form.control}
        name="mesaId"
        render={({ field }) => (
          <Campo
            etiqueta="Mesa"
            ayuda="Puedes dejarla sin mesa y elegirla cuando lleguen."
            error={noSirve || errors.mesaId?.message}
          >
            {(control) => (
              <Selector {...control} {...field}>
                <option value="">Sin mesa por ahora</option>
                {/* La que ya tiene, aunque las mesas no hayan cargado: si no, parecería que la perdió. */}
                {base?.mesaId && !opciones.some((m) => m.id === base.mesaId) && (
                  <option value={base.mesaId}>Mesa {base.mesaNumero}</option>
                )}
                {opciones.map((m) => (
                  <option key={m.id} value={m.id} disabled={!!m.impide}>
                    {textoDeMesa(m)}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
        )}
      />
      {falloLaCarga(mesas) && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
          No se pudieron cargar las mesas.
          <Button
            type="button"
            variant="outline"
            className="text-foreground"
            onClick={() => void mesas.refetch()}
          >
            Reintentar
          </Button>
        </div>
      )}
      {elegida?.aviso && (
        <Aviso>
          La mesa {elegida.numero} está {elegida.aviso}: revisa que alcance el tiempo.
        </Aviso>
      )}

      <Campo
        etiqueta="Nota (opcional)"
        ayuda="Se copia al pedido cuando llegan: alergias, celebraciones, dónde prefieren sentarse."
        error={errors.nota?.message}
      >
        {(control) => (
          <Textarea rows={2} maxLength={NOTA_MAXIMA} {...control} {...form.register('nota')} />
        )}
      </Campo>

      {cambioAjeno ? (
        <div role="alert" className="space-y-3 rounded-lg border border-destructive bg-card p-4">
          <p className="text-sm text-destructive">
            Otra persona cambió esta reserva después de que la abriste. Carga la actual y vuelve a
            hacer tus cambios: lo que escribiste aquí se descarta.
          </p>
          <Button type="button" variant="outline" onClick={() => cargarActual(reserva)}>
            Cargar la reserva actual
          </Button>
        </div>
      ) : (
        <ErrorDeFormulario mensaje={errors.root?.message} />
      )}

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={guardando || cambioAjeno || (!!base && !isDirty)}
      >
        {guardando ? 'Guardando…' : base ? 'Guardar' : 'Reservar'}
      </Button>
    </form>
  );
}

const textoDeMesa = (m: OpcionDeMesa) =>
  [`Mesa ${m.numero}`, m.zona, contarPersonas(m.capacidad), m.impide ?? m.aviso]
    .filter(Boolean)
    .join(' · ');
