import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useMemo, useRef, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { useGetApiCajaTurnos } from '@/api/generado/endpoints/caja/caja';
import { usePostApiPedidosPedidoIdPagosPagoIdAjuste } from '@/api/generado/endpoints/cobros/cobros';
import { MetodoPago, type CuentasDelPedidoDto, type PagoDto } from '@/api/generado/modelos';
import { postApiPedidosPedidoIdPagosPagoIdAjusteBodyMotivoMax as MOTIVO_MAXIMO } from '@/api/generado/zod/cobros/cobros.zod';
import { formatearFechaHora, formatearHora, formatearSoles } from '@/compartido/formato';
import { aCentimos, esquemaMonto } from '@/compartido/montos';
import { Permisos } from '@/compartido/permisos';
import { cn } from '@/compartido/utils';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTienePermiso } from '@/features/auth';
import { METODOS, TEXTO_METODO } from '../estados';
import { useTurnoActual } from '../turno';

interface Props {
  pedidoId: string;
  pago: PagoDto | null;
  onCerrar: () => void;
  onAjustado: (cuentas: CuentasDelPedidoDto) => void;
  onError: (error: unknown) => void;
}

/**
 * PA-16 · Ajustar un pago de un turno ya cerrado (CU-64, pagos.anular): mueve todo o parte de su monto a OTRO método.
 * Lo cobrado no cambia (RN-131) y el cierre de su turno tampoco (RN-44): solo se corrigen los totales por método del día
 * del pedido (RN-132). Se anota en un turno ABIERTO del local: el propio, o con caja.ver_cierres el que se elija.
 */
export function DialogoAjustarPago({ pedidoId, pago, onCerrar, onAjustado, onError }: Props) {
  // Montado solo mientras está abierto: cada vez empieza con el monto del pago y sin método elegido.
  return (
    <AlertDialog open={!!pago} onOpenChange={(abierto) => !abierto && onCerrar()}>
      {pago && (
        <Formulario pedidoId={pedidoId} pago={pago} onAjustado={onAjustado} onError={onError} />
      )}
    </AlertDialog>
  );
}

interface OpcionDeTurno {
  id: string;
  texto: string;
  propio: boolean;
}

/**
 * Dónde se puede anotar: el turno propio abierto (caja.operar) y, con caja.ver_cierres, cualquier turno abierto del
 * local (GET /api/caja/turnos?abiertos=true), con el propio primero. Sin ninguno no se puede ajustar (RN-132: 422).
 */
function useTurnosDondeAnotar() {
  const operaCaja = useTienePermiso(Permisos.CajaOperar);
  const verCierres = useTienePermiso(Permisos.CajaVerCierres);
  const propio = useTurnoActual({ habilitado: operaCaja });
  const abiertos = useGetApiCajaTurnos(
    { Abiertos: true, Tamano: 100 },
    { query: { enabled: verCierres } },
  );
  const cargando = (operaCaja && propio.isPending) || (verCierres && abiertos.isPending);
  const idPropio = propio.data?.id ?? null;

  const opciones = useMemo<OpcionDeTurno[]>(() => {
    const lista: OpcionDeTurno[] = [];
    if (propio.data) {
      lista.push({ id: propio.data.id, texto: 'Mi turno', propio: true });
    }
    for (const t of abiertos.data?.items ?? []) {
      if (t.id === idPropio) continue;
      lista.push({
        id: t.id,
        texto: `${t.cajero} · desde ${formatearHora(t.abiertoEn)}`,
        propio: false,
      });
    }
    return lista;
  }, [propio.data, abiertos.data, idPropio]);

  return { opciones, cargando };
}

function esquemaAjuste(pago: PagoDto) {
  return z.object({
    metodo: z
      .enum(MetodoPago, { error: 'Elige el método correcto.' })
      .refine((m) => m !== pago.metodo, 'Elige un método distinto al registrado.'),
    monto: esquemaMonto({ minimo: 0.01 }).refine(
      (m) => aCentimos(m) <= aCentimos(pago.monto),
      `No puede superar el pago (${formatearSoles(pago.monto)}).`,
    ),
    motivo: z
      .string()
      .trim()
      .min(1, 'Escribe el motivo: queda registrado en el ajuste.')
      .max(MOTIVO_MAXIMO, `Hasta ${MOTIVO_MAXIMO} caracteres.`),
    turno: z.string().min(1, 'Elige el turno donde se anota.'),
  });
}

function Formulario({
  pedidoId,
  pago,
  onAjustado,
  onError,
}: Omit<Props, 'pago' | 'onCerrar'> & { pago: PagoDto }) {
  const esquema = useMemo(() => esquemaAjuste(pago), [pago]);
  const form = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    // Sin método elegido: el destino lo decide quien ajusta, nunca un valor por defecto.
    defaultValues: { monto: pago.monto.toFixed(2), motivo: '', turno: '' },
  });
  const { opciones, cargando } = useTurnosDondeAnotar();
  const ajustar = usePostApiPedidosPedidoIdPagosPagoIdAjuste({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const enviando = useRef(false); // RF-12: un doble toque pasa dos veces la validación (asíncrona); solo envía uno
  const id = useId();
  const [metodo, motivo, turno] = useWatch({
    control: form.control,
    name: ['metodo', 'motivo', 'turno'],
  });
  const { errors } = form.formState;

  // El primero de la lista (el propio, si lo hay) queda elegido; si el elegido desaparece (se cerró), se cambia.
  useEffect(() => {
    if (!opciones.some((o) => o.id === turno)) {
      form.setValue('turno', opciones[0]?.id ?? '');
    }
  }, [opciones, turno, form]);

  function confirmar(datos: z.output<typeof esquema>) {
    if (enviando.current) return;
    enviando.current = true;
    const elegido = opciones.find((o) => o.id === datos.turno);
    ajustar.mutate(
      {
        pedidoId,
        pagoId: pago.id,
        data: {
          // Con el propio no hace falta decirlo: el backend usa el turno abierto de quien ajusta.
          turnoCajaId: elegido?.propio ? null : datos.turno,
          metodo: datos.metodo,
          monto: datos.monto,
          motivo: datos.motivo,
        },
      },
      {
        onSuccess: onAjustado,
        onError,
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  const sinTurno = !cargando && opciones.length === 0;

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Ajustar el método del pago</AlertDialogTitle>
        <AlertDialogDescription>
          Registrado como {TEXTO_METODO[pago.metodo]} por {formatearSoles(pago.monto)} el{' '}
          {formatearFechaHora(pago.creadoEn)}. Lo cobrado no cambia y el cierre de ese turno no se
          modifica: el ajuste corrige los totales por método del día del pedido.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <form
        id="form-ajustar-pago"
        onSubmit={(e) => void form.handleSubmit(confirmar)(e)}
        noValidate
        className="space-y-4"
      >
        <Campo etiqueta="Método correcto" error={errors.metodo?.message} idError={`${id}-metodo`}>
          <div
            role="radiogroup"
            aria-label="Método correcto"
            aria-describedby={errors.metodo ? `${id}-metodo` : undefined}
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {METODOS.filter((m) => m.metodo !== pago.metodo).map((m) => (
              <Opcion
                key={m.metodo}
                elegida={metodo === m.metodo}
                onElegir={() => form.setValue('metodo', m.metodo, { shouldValidate: true })}
              >
                {m.texto}
              </Opcion>
            ))}
          </div>
        </Campo>

        <div className="space-y-2">
          <Label htmlFor={`${id}-monto`}>Monto que se mueve</Label>
          <CampoSoles
            id={`${id}-monto`}
            aria-invalid={!!errors.monto}
            aria-describedby={errors.monto ? `${id}-monto-error` : undefined}
            {...form.register('monto')}
          />
          {errors.monto && (
            <p id={`${id}-monto-error`} className="text-sm text-destructive">
              {errors.monto.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${id}-motivo`}>Motivo</Label>
          <Textarea
            id={`${id}-motivo`}
            maxLength={MOTIVO_MAXIMO}
            aria-invalid={!!errors.motivo}
            aria-describedby={`${id}-contador${errors.motivo ? ` ${id}-motivo-error` : ''}`}
            {...form.register('motivo')}
          />
          <p id={`${id}-contador`} className="text-sm text-muted-foreground tabular-nums">
            {motivo.length}/{MOTIVO_MAXIMO}
          </p>
          {errors.motivo && (
            <p id={`${id}-motivo-error`} className="text-sm text-destructive">
              {errors.motivo.message}
            </p>
          )}
        </div>

        <Campo etiqueta="Se anota en" error={errors.turno?.message} idError={`${id}-turno`}>
          {cargando ? (
            <p className="text-sm text-muted-foreground">Buscando turnos abiertos…</p>
          ) : sinTurno ? (
            <p
              role="status"
              className="rounded-md border border-advertencia bg-card px-3 py-2 text-sm"
            >
              Para ajustar hace falta un turno abierto en este local.{' '}
              <Link
                to="/caja"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Ir a Mi turno
              </Link>
            </p>
          ) : (
            <div role="radiogroup" aria-label="Se anota en" className="grid gap-2">
              {opciones.map((o) => (
                <Opcion
                  key={o.id}
                  elegida={turno === o.id}
                  onElegir={() => form.setValue('turno', o.id, { shouldValidate: true })}
                >
                  {o.texto}
                </Opcion>
              ))}
            </div>
          )}
        </Campo>
      </form>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={ajustar.isPending}>Volver</AlertDialogCancel>
        <Button
          type="submit"
          form="form-ajustar-pago"
          disabled={ajustar.isPending || cargando || sinTurno}
        >
          {ajustar.isPending ? 'Registrando…' : 'Registrar ajuste'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

function Opcion({
  elegida,
  onElegir,
  children,
}: {
  elegida: boolean;
  onElegir: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegida}
      onClick={onElegir}
      className={cn(
        'h-12 rounded-md border bg-card px-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        elegida
          ? 'border-secondary bg-secondary text-secondary-foreground'
          : 'hover:bg-accent hover:text-accent-foreground',
      )}
    >
      {children}
    </button>
  );
}

/** Un grupo de opciones con su título y su error (el radiogroup lleva su propio aria-label). */
function Campo({
  etiqueta,
  error,
  idError,
  children,
}: {
  etiqueta: string;
  error?: string;
  idError: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{etiqueta}</p>
      {children}
      {error && (
        <p id={idError} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
