import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import {
  getGetApiClientesQueryKey,
  getObtenerClienteQueryKey,
  usePostApiClientes,
  usePutApiClientesId,
} from '@/api/generado/endpoints/clientes/clientes';
import type { ClienteDto, TipoDocumentoCliente } from '@/api/generado/modelos';
import {
  postApiClientesBodyEmailMax,
  postApiClientesBodyNombresMax,
  postApiClientesBodyNumDocMax,
  postApiClientesBodyTelefonoMax,
} from '@/api/generado/zod/clientes/clientes.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { formatearFecha, hoyEnLima } from '@/compartido/formato';
import { Aviso } from '@/components/aviso';
import { Campo } from '@/components/campo';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Interruptor } from '@/components/ui/interruptor';
import { Selector } from '@/components/ui/selector';
import { cuerpoDe, escritoDe, esquemaCliente, seConsulta, type ValoresCliente } from '../esquemas';
import { BuscarNombre } from './buscar-nombre';
import { UsuarioVinculado } from './usuario-vinculado';

const DOCUMENTOS: { tipo: TipoDocumentoCliente; texto: string }[] = [
  { tipo: 'Ninguno', texto: 'Sin documento' },
  { tipo: 'DNI', texto: 'DNI' },
  { tipo: 'RUC', texto: 'RUC' },
  { tipo: 'CE', texto: 'Carné de extranjería' },
];

const CAMPOS = [
  'tipo',
  'tipoDoc',
  'numDoc',
  'nombres',
  'telefono',
  'email',
  'fechaNacimiento',
] as const;

/** PA-45 · Registrar (cliente = null) → POST; editar → PUT, que reemplaza la ficha completa (CU-39). */
export function FormularioCliente({ cliente }: { cliente: ClienteDto | null }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // RN-142: la ficha tal como se abrió. Un 409 vuelve a pedir el cliente; guardar con ESA versión nueva y estos datos
  // viejos pisaría el cambio de la otra persona, así que solo se avanza al cargar la ficha actual.
  // `reemplazada`: la versión que acaba de reemplazar un guardado propio. La ficha nueva llega por la caché un instante
  // después que este estado; sin esto, el aviso parpadearía.
  const [{ base, reemplazada }, setApertura] = useState<{
    base: ClienteDto | null;
    reemplazada?: number;
  }>({ base: cliente });
  const cambioAjeno = !!cliente && !!base && ![base.version, reemplazada].includes(cliente.version);

  const form = useForm<ValoresCliente>({
    resolver: zodResolver(esquemaCliente),
    defaultValues: escritoDe(cliente),
  });
  const crear = usePostApiClientes({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiClientesId({ mutation: { meta: { errorEnPantalla: true } } });
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const { errors, isDirty } = form.formState;
  const guardando = crear.isPending || actualizar.isPending;
  const [tipo, tipoDoc, acepta] = useWatch({
    control: form.control,
    name: ['tipo', 'tipoDoc', 'aceptaPromociones'],
  });

  // `deps`: reglas que miran dos campos. Sin ellas, tras un intento fallido solo se revalida el que se toca.
  function empezarDe(actual: ClienteDto) {
    setApertura({ base: actual, reemplazada: base?.version });
    form.reset(escritoDe(actual));
  }

  function guardar(v: ValoresCliente) {
    if (enviando.current) return;
    enviando.current = true;
    const data = cuerpoDe(v);
    const invalidar = () =>
      void queryClient.invalidateQueries({ queryKey: getGetApiClientesQueryKey() });
    const onError = (error: unknown) => {
      enviando.current = false;
      mostrarEnFormulario(error, form.setError, CAMPOS);
    };
    if (!base) {
      crear.mutate(
        { data },
        {
          onError,
          // El candado NO se suelta: el formulario sigue a la vista un instante mientras se abre la lista.
          onSuccess: (creado) => {
            invalidar();
            toast.success(`Cliente ${creado.nombres} registrado.`);
            void navigate('/clientes', { replace: true });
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
          queryClient.setQueryData(getObtenerClienteQueryKey(base.id), guardado);
          invalidar();
          empezarDe(guardado);
          toast.success('Cliente guardado.');
        },
      },
    );
  }

  return (
    <form
      onSubmit={(e) => void form.handleSubmit(guardar)(e)}
      noValidate
      aria-label="Datos del cliente"
      className="space-y-5 rounded-lg border bg-card p-6"
    >
      <div className="space-y-3">
        <Campo
          etiqueta="Tipo"
          ayuda="Colaborador: personal de la empresa, para las promociones dirigidas a ellos."
          error={errors.tipo?.message}
        >
          {(control) => (
            <Selector {...control} {...form.register('tipo')}>
              <option value="Cliente">Cliente</option>
              <option value="Colaborador">Colaborador</option>
            </Selector>
          )}
        </Campo>
        {tipo === 'Cliente' && base?.usuarioId && (
          <Aviso>Al guardar como cliente dejará de estar vinculado a {base.usuario}.</Aviso>
        )}
      </div>

      <div className="space-y-3">
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="Documento" error={errors.tipoDoc?.message}>
            {(control) => (
              <Selector {...control} {...form.register('tipoDoc', { deps: ['numDoc', 'nombres'] })}>
                {DOCUMENTOS.map((d) => (
                  <option key={d.tipo} value={d.tipo}>
                    {d.texto}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
          {tipoDoc !== 'Ninguno' && (
            <CampoTexto
              etiqueta="Número de documento"
              inputMode={tipoDoc === 'CE' ? 'text' : 'numeric'}
              maxLength={postApiClientesBodyNumDocMax}
              error={errors.numDoc?.message}
              {...form.register('numDoc')}
            />
          )}
        </div>
        <BuscarNombre form={form} />
      </div>

      <Campo
        etiqueta="Nombre o razón social"
        ayuda={
          seConsulta(tipoDoc)
            ? 'Si lo dejas vacío, se completa con el documento al guardar.'
            : undefined
        }
        error={errors.nombres?.message}
      >
        {(control) => (
          <Input
            autoComplete="off"
            maxLength={postApiClientesBodyNombresMax}
            {...control}
            {...form.register('nombres')}
          />
        )}
      </Campo>

      <div className="grid gap-5 sm:grid-cols-2">
        <CampoTexto
          etiqueta="Teléfono (opcional)"
          type="tel"
          maxLength={postApiClientesBodyTelefonoMax}
          error={errors.telefono?.message}
          {...form.register('telefono')}
        />
        <CampoTexto
          etiqueta="Correo (opcional)"
          type="email"
          maxLength={postApiClientesBodyEmailMax}
          error={errors.email?.message}
          {...form.register('email', { deps: ['telefono'] })}
        />
      </div>

      <div className="space-y-3 border-y py-3">
        <Interruptor
          etiqueta="Acepta recibir promociones"
          ayuda={
            base?.consentimientoEn
              ? `Aceptó el ${formatearFecha(base.consentimientoEn)}. Apágalo si ya no quiere recibirlas.`
              : 'Enciéndelo solo si el cliente lo pidió.'
          }
          {...form.register('aceptaPromociones', { deps: ['telefono'] })}
        />
        {acepta && (
          <Campo etiqueta="Fecha de nacimiento (opcional)" error={errors.fechaNacimiento?.message}>
            {(control) => (
              <Input
                type="date"
                max={hoyEnLima()}
                {...control}
                {...form.register('fechaNacimiento')}
              />
            )}
          </Campo>
        )}
        {!acepta && base?.aceptaPromociones && (
          <Aviso>Al guardar se retira su consentimiento y se borra su fecha de nacimiento.</Aviso>
        )}
      </div>

      {tipo === 'Colaborador' && (
        <Controller
          control={form.control}
          name="usuario"
          render={({ field }) => (
            <UsuarioVinculado usuario={field.value} onCambiar={field.onChange} />
          )}
        />
      )}

      {cambioAjeno ? (
        <div role="alert" className="space-y-3 rounded-lg border border-destructive bg-card p-4">
          <p className="text-sm text-destructive">
            Otra persona cambió esta ficha después de que la abriste. Carga la ficha actual y vuelve
            a hacer tus cambios: lo que escribiste aquí se descarta.
          </p>
          <Button type="button" variant="outline" onClick={() => empezarDe(cliente)}>
            Cargar la ficha actual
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
        {guardando ? 'Guardando…' : base ? 'Guardar' : 'Registrar cliente'}
      </Button>
    </form>
  );
}
