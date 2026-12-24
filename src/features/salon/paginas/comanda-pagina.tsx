import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRightLeft, CircleAlert, Clock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useBlocker, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ErrorApi } from '@/api/error-api';
import { useGetApiCarta } from '@/api/generado/endpoints/carta/carta';
import { useObtenerMesa } from '@/api/generado/endpoints/mesas/mesas';
import {
  getObtenerPedidoQueryKey,
  useObtenerPedido,
  usePostApiPedidos,
  usePostApiPedidosIdCancelar,
  usePostApiPedidosIdDetalles,
  usePostApiPedidosIdDetallesDetalleIdCancelar,
  usePostApiPedidosIdDetallesDetalleIdEntregar,
  usePostApiPedidosIdPedirCuenta,
  usePostApiPedidosIdReabrir,
} from '@/api/generado/endpoints/pedidos/pedidos';
import type { PedidoDetalleDto, PedidoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { formatearHora, formatearSoles } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { aDetalles, useBorrador, type Borrador } from '../borrador';
import { CartaDelDia } from '../componentes/carta-del-dia';
import { DialogoCambiarMesa } from '../componentes/dialogo-cambiar-mesa';
import { DialogoConfirmacion } from '../componentes/dialogo-confirmacion';
import { PlatosEnviados, type PermisosDelPlato } from '../componentes/platos-enviados';
import { PorEnviar } from '../componentes/por-enviar';
import { alDia, INTERVALO_PEDIDO, useInvalidarSalon } from '../consultas';
import { useErroresDelPedido, type Accion } from '../errores-pedido';
import { ESTADO_PEDIDO } from '../estados';

/**
 * PA-06 · Tomar pedido (comanda). Tres rutas, una pantalla:
 *  - /salon/mesas/{mesaId}/nuevo y /salon/para-llevar/nuevo: comanda en borrador, sin pedido (RF-07).
 *  - /salon/pedidos/{pedidoId}: el pedido, que se actualiza cada 10 s (RF-08).
 * La `key` reinicia el estado (el borrador) al pasar de un pedido a otro.
 */
export function ComandaPagina() {
  const { pedidoId, mesaId } = useParams();
  return <Comanda key={pedidoId ?? mesaId ?? 'para-llevar'} pedidoId={pedidoId} mesaId={mesaId} />;
}

interface Aviso {
  mensaje: string;
  /** Sin red al enviar: "Reintentar" reenvía el borrador tal como está ahora. */
  reintentarEnvio?: boolean;
  volverAlSalon?: boolean;
}

type Dialogo =
  | { tipo: 'pedir-cuenta' }
  | { tipo: 'cancelar-pedido' }
  | { tipo: 'cambiar-mesa' }
  | { tipo: 'quitar'; detalle: PedidoDetalleDto; conMotivo: boolean };

function Comanda({ pedidoId, mesaId }: { pedidoId?: string; mesaId?: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const puedeCrear = useTienePermiso(Permisos.PedidosCrear);
  const puedeCancelar = useTienePermiso(Permisos.PedidosCancelar);
  const borrador = useBorrador();
  const invalidarSalon = useInvalidarSalon();
  const traducir = useErroresDelPedido(pedidoId);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [vista, setVista] = useState<'carta' | 'comanda'>('carta');

  const pedido = useObtenerPedido(pedidoId ?? '', {
    query: { enabled: !!pedidoId, ...alDia(INTERVALO_PEDIDO) },
  });
  const mesa = useObtenerMesa(mesaId ?? '', { query: { enabled: !!mesaId } });
  const carta = useGetApiCarta(); // la misma caché que <CartaDelDia>: aquí solo para saber qué se agotó
  const agotados = useMemo(
    () =>
      new Set(
        carta.data?.categorias.flatMap((c) =>
          c.productos.filter((p) => p.agotado).map((p) => p.productoId),
        ) ?? [],
      ),
    [carta.data],
  );

  const crear = usePostApiPedidos({ mutation: { meta: { errorEnPantalla: true } } });
  const agregar = usePostApiPedidosIdDetalles({ mutation: { meta: { errorEnPantalla: true } } });
  const entregar = usePostApiPedidosIdDetallesDetalleIdEntregar({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const quitar = usePostApiPedidosIdDetallesDetalleIdCancelar({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const pedirCuenta = usePostApiPedidosIdPedirCuenta({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const reabrir = usePostApiPedidosIdReabrir({ mutation: { meta: { errorEnPantalla: true } } });
  const cancelar = usePostApiPedidosIdCancelar({ mutation: { meta: { errorEnPantalla: true } } });
  const ocupado = [crear, agregar, entregar, quitar, pedirCuenta, reabrir, cancelar].some(
    (m) => m.isPending,
  );

  const avisoAlSalir = useAvisoAlSalir(borrador);

  /** Cada acción responde el pedido actualizado: se guarda tal cual y el salón se pide de nuevo (RF-08). */
  function guardado(actualizado: PedidoDto) {
    queryClient.setQueryData(getObtenerPedidoQueryKey(actualizado.id), actualizado);
    invalidarSalon();
    setAviso(null);
    setDialogo(null);
  }

  function fallo(error: unknown, accion: Accion, envio = false) {
    setDialogo(null);
    const r = traducir(error, accion);
    if (!r.mensaje) return;
    setAviso({
      mensaje: r.mensaje,
      reintentarEnvio: envio && r.sinRed,
      volverAlSalon: r.volverAlSalon,
    });
  }

  function enviar() {
    setAviso(null);
    const detalles = aDetalles(borrador.platos);
    if (!pedidoId) {
      crear.mutate(
        {
          data: mesaId ? { tipo: 'Salon', mesaId, detalles } : { tipo: 'ParaLlevar', detalles },
        },
        {
          onSuccess: (creado) => {
            guardado(creado);
            borrador.vaciar(); // antes de navegar: el aviso de salida ya no tiene nada que proteger
            toast.success(`Pedido n.º ${creado.numero} enviado a cocina.`);
            navigate(`/salon/pedidos/${creado.id}`, { replace: true });
          },
          onError: (e) => fallo(e, 'crear', true),
        },
      );
    } else {
      agregar.mutate(
        { id: pedidoId, data: { detalles } },
        {
          onSuccess: (actualizado) => {
            guardado(actualizado);
            borrador.vaciar();
            toast.success('Platos enviados a cocina.');
          },
          onError: (e) => fallo(e, 'modificar', true),
        },
      );
    }
  }

  /**
   * PA-14 (CU-60): pidieron la cuenta y luego otro plato. Sin confirmación: se deshace pidiendo la cuenta otra vez. Si
   * Caja ya dividió o cobró, el backend responde 422 con el motivo (RN-123); aquí no se cargan las cuentas para saberlo.
   */
  function reabrirPedido(id: string) {
    reabrir.mutate(
      { id },
      {
        onSuccess: (p) => {
          guardado(p);
          setVista('carta'); // en tablet vertical estaba en Comanda: se reabre para agregar platos
          toast.success('Pedido reabierto: ya puedes agregar platos.');
        },
        onError: (e) => fallo(e, 'modificar'),
      },
    );
  }

  // ---------- Carga ----------

  if (pedidoId && pedido.isPending) return <ComandaCargando />;
  if (pedidoId && falloLaCarga(pedido))
    return <ErrorDeCarga error={pedido.error} onReintentar={() => void pedido.refetch()} />;
  if (mesaId && mesa.isPending) return <ComandaCargando />;
  if (mesaId && falloLaCarga(mesa))
    return <ErrorDeCarga error={mesa.error} onReintentar={() => void mesa.refetch()} />;

  // Llegó a "nuevo" en una mesa que ya se ocupó (otra pestaña, otro mesero): a su pedido si lo puede ver (RN-32).
  if (mesa.data?.pedidoActivoId) {
    return mesa.data.pedidoActivo ? (
      <Navigate to={`/salon/pedidos/${mesa.data.pedidoActivo.id}`} replace />
    ) : (
      <ErrorDeCarga
        error={
          new ErrorApi(409, {
            detail: `La mesa ${mesa.data.numero} ya tiene un pedido de otro mesero.`,
          })
        }
      />
    );
  }

  const datos = pedido.data;
  const estado = datos?.estado;
  const activo = !datos || estado === 'Abierto' || estado === 'PorCobrar';
  const editable = puedeCrear && (!datos || estado === 'Abierto');
  // PA-13: solo un pedido de Salón (RN-27) que sigue en la mesa.
  const puedeCambiarMesa = puedeCrear && !!datos && activo && datos.tipo === 'Salon';
  const platosActivos = datos?.detalles.filter((d) => d.estadoCocina !== 'Cancelado') ?? [];

  const permisosDelPlato: PermisosDelPlato = {
    entregar: (d) => puedeCrear && activo && d.estadoCocina === 'Listo',
    quitar: (d) => {
      if (!activo) return null;
      if (d.estadoCocina === 'Pendiente' && (puedeCrear || puedeCancelar)) return 'sin-motivo';
      if ((d.estadoCocina === 'EnPreparacion' || d.estadoCocina === 'Listo') && puedeCancelar) {
        return 'con-motivo';
      }
      return null;
    },
  };

  const titulo = datos
    ? `Pedido n.º ${datos.numero}`
    : mesa.data
      ? `Mesa ${mesa.data.numero}`
      : 'Para llevar';
  const subtitulo = datos
    ? [
        datos.tipo === 'Salon' ? `Mesa ${datos.mesaNumero}` : 'Para llevar',
        datos.mesero,
        formatearHora(datos.creadoEn),
      ].join(' · ')
    : 'Comanda nueva: el pedido se crea al enviar a cocina.';

  const panelComanda = (
    <div className="space-y-6">
      {datos && (
        <PlatosEnviados
          detalles={datos.detalles}
          permisos={permisosDelPlato}
          ocupado={ocupado}
          onEntregar={(d) =>
            entregar.mutate(
              { id: datos.id, detalleId: d.id },
              { onSuccess: guardado, onError: (e) => fallo(e, 'modificar') },
            )
          }
          onQuitar={(d) =>
            setDialogo({
              tipo: 'quitar',
              detalle: d,
              conMotivo: permisosDelPlato.quitar(d) === 'con-motivo',
            })
          }
        />
      )}

      {editable && <PorEnviar borrador={borrador} agotados={agotados} deshabilitado={ocupado} />}

      {estado === 'PorCobrar' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-advertencia bg-card p-3 text-sm">
          <p role="status" className="flex items-center gap-2">
            <Clock className="size-4 shrink-0" aria-hidden />
            Cuenta pedida: el pedido espera el cobro en caja.
          </p>
          {datos && puedeCrear && (
            <Button variant="outline" disabled={ocupado} onClick={() => reabrirPedido(datos.id)}>
              {reabrir.isPending ? 'Reabriendo…' : 'Reabrir pedido'}
            </Button>
          )}
        </div>
      )}

      {/* Totales y acciones pegados abajo: la acción principal siempre a la vista, aunque la comanda sea larga
          (bottom-19 deja libre la barra inferior de tablet; desde xl no hay barra). */}
      <div className="sticky bottom-19 z-10 space-y-3 border-t bg-background pt-3 pb-2 xl:bottom-0">
        <Totales pedido={datos} borrador={editable ? borrador : null} />

        <div className="space-y-2">
          {editable && (
            <Button
              size="lg"
              className="w-full"
              disabled={ocupado || borrador.cantidad === 0}
              onClick={enviar}
            >
              {crear.isPending || agregar.isPending
                ? 'Enviando…'
                : `Enviar a cocina (${borrador.cantidad})`}
            </Button>
          )}
          {datos && estado === 'Abierto' && puedeCrear && (
            <>
              <Button
                variant="outline"
                className="w-full"
                disabled={ocupado || platosActivos.length === 0 || borrador.cantidad > 0}
                onClick={() => setDialogo({ tipo: 'pedir-cuenta' })}
              >
                Pedir la cuenta
              </Button>
              {platosActivos.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Sin platos no se puede pedir la cuenta.
                </p>
              ) : (
                borrador.cantidad > 0 && (
                  <p className="text-sm text-muted-foreground">
                    Envía o quita los platos por enviar antes de pedir la cuenta.
                  </p>
                )
              )}
            </>
          )}
          {datos && activo && puedeCancelar && (
            <Button
              variant="ghost"
              className="w-full text-destructive"
              disabled={ocupado}
              onClick={() => setDialogo({ tipo: 'cancelar-pedido' })}
            >
              Cancelar pedido
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-start gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver al salón">
          <Link to="/salon">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{titulo}</h1>
            {estado && (
              <Badge variant={ESTADO_PEDIDO[estado].variante}>{ESTADO_PEDIDO[estado].texto}</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{subtitulo}</p>
        </div>
        {puedeCambiarMesa && (
          <Button
            variant="outline"
            disabled={ocupado}
            onClick={() => setDialogo({ tipo: 'cambiar-mesa' })}
          >
            <ArrowRightLeft aria-hidden />
            Cambiar de mesa
          </Button>
        )}
      </header>

      {aviso && <AvisoDeLaComanda aviso={aviso} ocupado={ocupado} onReintentar={enviar} />}

      {editable ? (
        <>
          {/* Tablet vertical: una columna con el selector Carta | Comanda. Horizontal (lg): las dos a la vez. */}
          <div className="grid grid-cols-2 gap-2 lg:hidden" role="group" aria-label="Vista">
            <Button
              variant={vista === 'carta' ? 'secondary' : 'outline'}
              aria-pressed={vista === 'carta'}
              onClick={() => setVista('carta')}
            >
              Carta
            </Button>
            <Button
              variant={vista === 'comanda' ? 'secondary' : 'outline'}
              aria-pressed={vista === 'comanda'}
              onClick={() => setVista('comanda')}
            >
              Comanda ({borrador.cantidad + platosActivos.length})
            </Button>
          </div>
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6">
            <section aria-label="Carta" className={cn(vista !== 'carta' && 'hidden lg:block')}>
              <CartaDelDia onElegir={borrador.agregar} />
            </section>
            <section aria-label="Comanda" className={cn(vista !== 'comanda' && 'hidden lg:block')}>
              {panelComanda}
            </section>
          </div>
        </>
      ) : (
        <section aria-label="Comanda" className="max-w-2xl">
          {panelComanda}
        </section>
      )}

      {avisoAlSalir}

      {datos && (
        <DialogoCambiarMesa
          abierto={puedeCambiarMesa && dialogo?.tipo === 'cambiar-mesa'}
          pedido={datos}
          onCerrar={() => setDialogo(null)}
          onCambiado={(p) => {
            guardado(p);
            toast.success(`Pedido pasado a la mesa ${p.mesaNumero}.`);
          }}
          onRechazado={(e) => fallo(e, 'modificar')}
        />
      )}

      {datos && (
        <Dialogos
          dialogo={dialogo}
          pedido={datos}
          pendiente={ocupado}
          onCerrar={() => setDialogo(null)}
          onPedirCuenta={() =>
            pedirCuenta.mutate(
              { id: datos.id },
              {
                onSuccess: (p) => {
                  guardado(p);
                  toast.success('Cuenta pedida.');
                },
                onError: (e) => fallo(e, 'modificar'),
              },
            )
          }
          onCancelarPedido={(motivo) =>
            cancelar.mutate(
              { id: datos.id, data: { motivo } },
              {
                onSuccess: (p) => {
                  guardado(p);
                  borrador.vaciar();
                  toast.success(`Pedido n.º ${p.numero} cancelado.`);
                },
                onError: (e) => fallo(e, 'modificar'),
              },
            )
          }
          onQuitar={(detalle, motivo) =>
            quitar.mutate(
              { id: datos.id, detalleId: detalle.id, data: { motivo: motivo ?? null } },
              { onSuccess: guardado, onError: (e) => fallo(e, 'modificar') },
            )
          }
        />
      )}
    </main>
  );
}

/** Subtotal, descuento y total los calcula el backend (RN-31); el borrador suma un estimado aparte. */
function Totales({ pedido, borrador }: { pedido?: PedidoDto; borrador: Borrador | null }) {
  if (!pedido && !borrador?.cantidad) return null;
  return (
    <dl className="space-y-1 rounded-lg border bg-card p-3 text-sm">
      {pedido && (
        <>
          <Fila etiqueta="Subtotal" valor={formatearSoles(pedido.subtotal)} />
          {pedido.descuento > 0 && (
            <Fila
              etiqueta={pedido.promocion ? `Promoción: ${pedido.promocion.nombre}` : 'Descuento'}
              valor={`-${formatearSoles(pedido.descuento)}`}
            />
          )}
          <Fila etiqueta="Total" valor={formatearSoles(pedido.total)} fuerte />
        </>
      )}
      {borrador && borrador.cantidad > 0 && (
        <Fila etiqueta="Por enviar (estimado)" valor={formatearSoles(borrador.estimado)} />
      )}
    </dl>
  );
}

function Fila({
  etiqueta,
  valor,
  fuerte = false,
}: {
  etiqueta: string;
  valor: string;
  fuerte?: boolean;
}) {
  return (
    <div className={cn('flex justify-between gap-3', fuerte && 'text-base font-semibold')}>
      <dt>{etiqueta}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}

function AvisoDeLaComanda({
  aviso,
  ocupado,
  onReintentar,
}: {
  aviso: Aviso;
  ocupado: boolean;
  onReintentar: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
    >
      <span className="flex items-center gap-2">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        {aviso.mensaje}
      </span>
      {aviso.reintentarEnvio && (
        <Button
          variant="outline"
          className="text-foreground"
          disabled={ocupado}
          onClick={onReintentar}
        >
          Reintentar
        </Button>
      )}
      {aviso.volverAlSalon && (
        <Button asChild variant="outline" className="text-foreground">
          <Link to="/salon">Volver al salón</Link>
        </Button>
      )}
    </div>
  );
}

interface DialogosProps {
  dialogo: Dialogo | null;
  pedido: PedidoDto;
  pendiente: boolean;
  onCerrar: () => void;
  onPedirCuenta: () => void;
  onCancelarPedido: (motivo: string) => void;
  onQuitar: (detalle: PedidoDetalleDto, motivo?: string) => void;
}

function Dialogos({
  dialogo,
  pedido,
  pendiente,
  onCerrar,
  onPedirCuenta,
  onCancelarPedido,
  onQuitar,
}: DialogosProps) {
  return (
    <>
      <DialogoConfirmacion
        abierto={dialogo?.tipo === 'pedir-cuenta'}
        onCerrar={onCerrar}
        titulo={`¿Pedir la cuenta del pedido n.º ${pedido.numero}?`}
        descripcion={`Total: ${formatearSoles(pedido.total)}. Ya no se podrán agregar platos; los que están en cocina se siguen entregando.`}
        accion="Pedir la cuenta"
        accionEnCurso="Pidiendo…"
        pendiente={pendiente}
        onConfirmar={onPedirCuenta}
      />
      <DialogoConfirmacion
        abierto={dialogo?.tipo === 'cancelar-pedido'}
        onCerrar={onCerrar}
        titulo={`¿Cancelar el pedido n.º ${pedido.numero}?`}
        descripcion="Se cancelan todos sus platos y la mesa queda libre."
        accion="Cancelar pedido"
        accionEnCurso="Cancelando…"
        destructiva
        conMotivo
        pendiente={pendiente}
        onConfirmar={(motivo) => onCancelarPedido(motivo!)}
      />
      <DialogoConfirmacion
        abierto={dialogo?.tipo === 'quitar'}
        onCerrar={onCerrar}
        titulo={
          dialogo?.tipo === 'quitar'
            ? `¿Quitar ${dialogo.detalle.cantidad} × ${dialogo.detalle.producto}?`
            : ''
        }
        descripcion={
          dialogo?.tipo === 'quitar' && dialogo.conMotivo
            ? 'Cocina ya empezó este plato.'
            : 'Aún no se empieza en cocina.'
        }
        accion="Quitar plato"
        accionEnCurso="Quitando…"
        destructiva
        conMotivo={dialogo?.tipo === 'quitar' && dialogo.conMotivo}
        pendiente={pendiente}
        onConfirmar={(motivo) => dialogo?.tipo === 'quitar' && onQuitar(dialogo.detalle, motivo)}
      />
    </>
  );
}

/**
 * RF-07: salir con platos sin enviar pide confirmación. Dentro de la app, con useBlocker (consulta la referencia del
 * borrador al navegar); al cerrar o recargar la pestaña, el aviso del navegador.
 */
function useAvisoAlSalir(borrador: Borrador) {
  const bloqueo = useBlocker(
    ({ currentLocation, nextLocation }) =>
      borrador.hayPorEnviar() && currentLocation.pathname !== nextLocation.pathname,
  );
  const hay = borrador.cantidad > 0;
  useEffect(() => {
    if (!hay) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [hay]);

  return (
    <AlertDialog open={bloqueo.state === 'blocked'}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Tienes {borrador.cantidad} {borrador.cantidad === 1 ? 'plato' : 'platos'} sin enviar
          </AlertDialogTitle>
          <AlertDialogDescription>Si sales ahora, se pierden.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => bloqueo.reset?.()}>Seguir aquí</AlertDialogCancel>
          <Button variant="destructive" onClick={() => bloqueo.proceed?.()}>
            Salir sin enviar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ComandaCargando() {
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6" aria-busy="true">
      <span className="sr-only">Cargando la comanda…</span>
      <Skeleton className="h-10 w-64" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </main>
  );
}

/** El pedido (o la mesa) no se pudo cargar. 404: no existe o es de otro mesero (RN-32) → volver al salón. */
function ErrorDeCarga({ error, onReintentar }: { error: unknown; onReintentar?: () => void }) {
  const status = error instanceof ErrorApi ? error.status : undefined;
  if (status === 404 || status === 409 || !onReintentar) {
    const mensaje =
      status === 404
        ? 'Este pedido no existe o lo atiende otro mesero.'
        : (error instanceof ErrorApi && error.problema?.detail) || 'No se pudo abrir la comanda.';
    return (
      <main className="mx-auto max-w-lg p-6">
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
        >
          <CircleAlert className="size-8" aria-hidden />
          <p>{mensaje}</p>
          <Button asChild variant="outline" className="text-foreground">
            <Link to="/salon">Volver al salón</Link>
          </Button>
        </div>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-lg p-6">
      <EstadoDeError error={error} onReintentar={onReintentar} />
    </main>
  );
}
