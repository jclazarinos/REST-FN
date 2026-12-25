import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  getGetApiPromocionesQueryKey,
  getObtenerPromocionQueryKey,
  usePostApiPromociones,
  usePutApiPromocionesId,
} from '@/api/generado/endpoints/promociones/promociones';
import type { PromocionDto } from '@/api/generado/modelos';
import {
  postApiPromocionesBodyDescripcionMax,
  postApiPromocionesBodyNombreMax,
  postApiPromocionesBodyValorMin,
} from '@/api/generado/zod/promociones/promociones.zod';
import { mostrarEnFormulario } from '@/compartido/errores';
import { useFichaAbierta, versionDe } from '@/compartido/ficha-abierta';
import { formatearSoles, hoyEnLima } from '@/compartido/formato';
import { esquemaMonto, leerMonto } from '@/compartido/montos';
import { AvisoCambioAjeno } from '@/components/aviso-cambio-ajeno';
import { Campo } from '@/components/campo';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { Button } from '@/components/ui/button';
import { CampoSoles } from '@/components/ui/campo-soles';
import { Input } from '@/components/ui/input';
import { Interruptor } from '@/components/ui/interruptor';
import { Selector } from '@/components/ui/selector';
import { Textarea } from '@/components/ui/textarea';
import { useSesion } from '@/features/auth';
import { descuentoDeEjemplo, TEXTO_PUBLICO } from '../textos';
import { EleccionDeLocales } from './eleccion-de-locales';

const PORCENTAJE_MAXIMO = 100;
const PEDIDO_DE_EJEMPLO = 80;

/** RN-103, lo mismo que exige el backend. */
const esquema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(1, 'Escribe el nombre de la promoción.')
      .max(postApiPromocionesBodyNombreMax, `Hasta ${postApiPromocionesBodyNombreMax} caracteres.`),
    descripcion: z
      .string()
      .trim()
      .max(
        postApiPromocionesBodyDescripcionMax,
        `Hasta ${postApiPromocionesBodyDescripcionMax} caracteres.`,
      ),
    tipoDescuento: z.enum(['Porcentaje', 'MontoFijo']),
    valor: esquemaMonto({ minimo: postApiPromocionesBodyValorMin }),
    vigenteDesde: z.string().min(1, 'Elige desde qué día vale.'),
    vigenteHasta: z.string(),
    dirigidaA: z.enum(['Todos', 'Clientes', 'Colaboradores']),
    activa: z.boolean(),
    locales: z.array(z.string()).min(1, 'Elige al menos un local.'),
  })
  .refine((v) => v.tipoDescuento !== 'Porcentaje' || v.valor <= PORCENTAJE_MAXIMO, {
    path: ['valor'],
    message: `Un porcentaje no puede pasar de ${PORCENTAJE_MAXIMO}.`,
  })
  .refine((v) => !v.vigenteHasta || v.vigenteHasta >= v.vigenteDesde, {
    path: ['vigenteHasta'],
    message: 'La fecha de fin no puede ser anterior a la de inicio.',
  });
type Escrito = z.input<typeof esquema>;
type Valores = z.output<typeof esquema>;
const CAMPOS = [
  'nombre',
  'descripcion',
  'tipoDescuento',
  'valor',
  'vigenteDesde',
  'vigenteHasta',
  'dirigidaA',
  'locales',
] as const;

/** `orden`: los locales como se muestran, para que marcar y desmarcar uno no cuente como un cambio. */
function escritoDe(p: PromocionDto | null, orden: string[]): Escrito {
  return {
    nombre: p?.nombre ?? '',
    descripcion: p?.descripcion ?? '',
    tipoDescuento: p?.tipoDescuento ?? 'Porcentaje',
    valor: p ? String(p.valor) : '',
    vigenteDesde: p?.vigenteDesde ?? hoyEnLima(),
    vigenteHasta: p?.vigenteHasta ?? '',
    dirigidaA: p?.dirigidaA ?? 'Todos',
    activa: p?.activa ?? true,
    locales: p
      ? orden.filter((id) => p.sedes.some((s) => s.localId === id))
      : orden.length === 1
        ? orden // con un solo local no hay nada que elegir
        : [],
  };
}

/** PA-43 · Crear (promocion = null) → POST; editar → PUT, que reemplaza todos los datos, locales incluidos (CU-40). */
export function FormularioPromocion({ promocion }: { promocion: PromocionDto | null }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const disponibles = useSesion()?.localesDisponibles ?? [];
  // Los de la sesión más los que la promoción ya tiene: el PUT reemplaza la lista, y uno omitido se perdería sin avisar.
  const locales = [
    ...disponibles.map((l) => ({ id: l.id, nombre: l.nombre })),
    ...(promocion?.sedes ?? [])
      .filter((s) => !disponibles.some((l) => l.id === s.localId))
      .map((s) => ({ id: s.localId, nombre: `${s.nombre} (no está entre tus locales)` })),
  ];
  const orden = locales.map((l) => l.id);

  const { base, cambioAjeno, abrir } = useFichaAbierta(promocion, versionDe); // RN-150
  const form = useForm<Escrito, unknown, Valores>({
    resolver: zodResolver(esquema),
    defaultValues: escritoDe(promocion, orden),
  });
  const crear = usePostApiPromociones({ mutation: { meta: { errorEnPantalla: true } } });
  const actualizar = usePutApiPromocionesId({ mutation: { meta: { errorEnPantalla: true } } });
  const enviando = useRef(false); // dos toques seguidos llegan antes de que el botón se desactive
  const { errors, isDirty } = form.formState;
  const guardando = crear.isPending || actualizar.isPending;
  const [tipo, valor, hasta, activa] = useWatch({
    control: form.control,
    name: ['tipoDescuento', 'valor', 'vigenteHasta', 'activa'],
  });

  function empezarDe(actual: PromocionDto) {
    abrir(actual);
    form.reset(escritoDe(actual, orden));
  }

  function guardar(v: Valores) {
    if (enviando.current) return;
    enviando.current = true;
    const data = {
      ...v,
      descripcion: v.descripcion || null,
      vigenteHasta: v.vigenteHasta || null,
    };
    const invalidar = () =>
      void queryClient.invalidateQueries({ queryKey: getGetApiPromocionesQueryKey() });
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
          onSuccess: () => {
            invalidar();
            toast.success('Promoción creada.');
            void navigate('/promociones', { replace: true });
          },
        },
      );
      return;
    }
    actualizar.mutate(
      { id: base.id, data: { ...data, version: base.version } },
      {
        onError,
        onSuccess: (guardada) => {
          enviando.current = false;
          queryClient.setQueryData(getObtenerPromocionQueryKey(base.id), guardada);
          invalidar();
          empezarDe(guardada);
          toast.success('Promoción guardada.');
        },
      },
    );
  }

  return (
    <form
      onSubmit={(e) => void form.handleSubmit(guardar)(e)}
      noValidate
      aria-label="Datos de la promoción"
      className="space-y-5 rounded-lg border bg-card p-6"
    >
      <CampoTexto
        etiqueta="Nombre"
        maxLength={postApiPromocionesBodyNombreMax}
        autoFocus={!promocion}
        error={errors.nombre?.message}
        {...form.register('nombre')}
      />
      <Campo etiqueta="Descripción (opcional)" error={errors.descripcion?.message}>
        {(control) => (
          <Textarea
            maxLength={postApiPromocionesBodyDescripcionMax}
            {...control}
            {...form.register('descripcion')}
          />
        )}
      </Campo>

      <div className="space-y-3">
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="Tipo de descuento" error={errors.tipoDescuento?.message}>
            {(control) => (
              <Selector {...control} {...form.register('tipoDescuento')}>
                <option value="Porcentaje">Porcentaje</option>
                <option value="MontoFijo">Monto fijo en soles</option>
              </Selector>
            )}
          </Campo>
          <Campo
            etiqueta={tipo === 'Porcentaje' ? 'Porcentaje' : 'Monto'}
            error={errors.valor?.message}
          >
            {(control) =>
              tipo === 'Porcentaje' ? (
                <div className="relative">
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    className="pr-9 tabular-nums"
                    {...control}
                    {...form.register('valor')}
                  />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
                  >
                    %
                  </span>
                </div>
              ) : (
                <CampoSoles {...control} {...form.register('valor')} />
              )
            }
          </Campo>
        </div>
        <Ejemplo tipo={tipo} valor={leerMonto(valor)} />
      </div>

      <div className="space-y-3">
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="Desde" error={errors.vigenteDesde?.message}>
            {(control) => <Input type="date" {...control} {...form.register('vigenteDesde')} />}
          </Campo>
          <Campo
            etiqueta="Hasta (opcional)"
            ayuda="Ese día todavía vale. Vacío: no vence."
            error={errors.vigenteHasta?.message}
          >
            {(control) => <Input type="date" {...control} {...form.register('vigenteHasta')} />}
          </Campo>
        </div>
        {activa && !!hasta && hasta < hoyEnLima() && (
          <Aviso>Esa fecha de fin ya pasó: quedará vencida y Caja no podrá aplicarla.</Aviso>
        )}
      </div>

      <Campo
        etiqueta="Para quién"
        ayuda="Si no es para todos, el pedido necesita un cliente asociado para poder aplicarla."
        error={errors.dirigidaA?.message}
      >
        {(control) => (
          <Selector {...control} {...form.register('dirigidaA')}>
            {Object.entries(TEXTO_PUBLICO).map(([publico, texto]) => (
              <option key={publico} value={publico}>
                {texto}
              </option>
            ))}
          </Selector>
        )}
      </Campo>

      <Controller
        control={form.control}
        name="locales"
        render={({ field }) => (
          <EleccionDeLocales
            locales={locales}
            elegidos={field.value}
            onCambiar={field.onChange}
            refPrimero={field.ref}
            error={errors.locales?.message}
          />
        )}
      />

      <div className="border-y">
        <Interruptor
          etiqueta="Activa"
          ayuda="Apagada, Caja deja de ofrecerla en todos los locales."
          {...form.register('activa')}
        />
      </div>

      {promocion && (
        <p className="text-sm text-muted-foreground">
          Los pedidos que ya tienen esta promoción conservan el descuento con que se aplicó.
        </p>
      )}
      {cambioAjeno ? (
        <AvisoCambioAjeno
          que="esta promoción"
          actual="la promoción actual"
          onCargar={() => promocion && empezarDe(promocion)}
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
        {guardando ? 'Guardando…' : promocion ? 'Guardar' : 'Crear promoción'}
      </Button>
    </form>
  );
}

/** Cuánto descuenta en un pedido de ejemplo, para no confundir 20 % con S/ 20. */
function Ejemplo({ tipo, valor }: { tipo: Escrito['tipoDescuento']; valor: number | null }) {
  if (!valor || (tipo === 'Porcentaje' && valor > PORCENTAJE_MAXIMO)) return null;
  const descuento = descuentoDeEjemplo(tipo, valor, PEDIDO_DE_EJEMPLO);
  return (
    <>
      <p role="status" className="text-sm text-muted-foreground">
        En un pedido de {formatearSoles(PEDIDO_DE_EJEMPLO)} descuenta {formatearSoles(descuento)}.
      </p>
      {tipo === 'Porcentaje' && valor === PORCENTAJE_MAXIMO && (
        <Aviso>Con 100 % el pedido sale gratis.</Aviso>
      )}
    </>
  );
}

function Aviso({ children }: { children: string }) {
  return (
    <p role="status" className="rounded-lg border border-advertencia bg-card px-3 py-2 text-sm">
      {children}
    </p>
  );
}
