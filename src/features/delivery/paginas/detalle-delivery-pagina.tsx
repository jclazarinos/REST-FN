import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CircleAlert, Phone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ErrorApi } from '@/api/error-api';
import {
  getObtenerDeliveryQueryKey,
  usePostApiDeliveryPedidoIdEntregado,
  usePostApiDeliveryPedidoIdFallido,
} from '@/api/generado/endpoints/delivery/delivery';
import {
  usePostApiPedidosIdCancelar,
  usePostApiPedidosIdPedirCuenta,
} from '@/api/generado/endpoints/pedidos/pedidos';
import type { EntregaDto, PedidoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSesion, useTienePermiso } from '@/features/auth';
import { DialogoConfirmacion, PlatosEnviados, ReimprimirComandas } from '@/features/salon';
import { DialogoCorregir } from '../componentes/dialogo-corregir';
import { DialogoDespachar } from '../componentes/dialogo-despachar';
import { useDetalle, useInvalidarDelivery } from '../consultas';
import { useErroresDelivery } from '../errores-delivery';
import { ESTADO_COBRO, ESTADO_ENTREGA } from '../estados';

/**
 * PA-22 · Ruta /delivery/{id} (delivery.gestionar). El pedido con sus platos, su entrega y su cobro. Entrega y cobro son
 * dos ciclos aparte: se paga antes de salir o después de entregar. Se actualiza cada 15 s (RF-21).
 * La entrega avanza aquí: despachar (PA-23) y, en camino, entregado o no se pudo entregar (PA-24).
 */
export function DetalleDeliveryPagina() {
  const { pedidoId } = useParams();
  return <Detalle key={pedidoId} pedidoId={pedidoId!} />;
}

function Detalle({ pedidoId }: { pedidoId: string }) {
  const consulta = useDetalle(pedidoId);

  if (consulta.isPending) {
    return (
      <Pagina titulo="Delivery">
        <div className="grid gap-6 lg:grid-cols-2" aria-busy="true">
          <span className="sr-only">Cargando el delivery…</span>
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </Pagina>
    );
  }
  if (falloLaCarga(consulta)) {
    const noExiste = consulta.error instanceof ErrorApi && consulta.error.status === 404;
    return (
      <Pagina titulo="Delivery">
        {noExiste ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
          >
            <CircleAlert className="size-8" aria-hidden />
            <p>Este delivery no existe en este local.</p>
            <Button asChild variant="outline" className="text-foreground">
              <Link to="/delivery">Ir al panel</Link>
            </Button>
          </div>
        ) : (
          <EstadoDeError error={consulta.error} onReintentar={() => void consulta.refetch()} />
        )}
      </Pagina>
    );
  }
  return <Contenido pedido={consulta.data} entrega={consulta.data.entrega!} />;
}

type Dialogo = 'corregir' | 'despachar' | 'entregado' | 'fallido' | 'cobro' | 'cancelar';
const SIN_ERROR_GLOBAL = { mutation: { meta: { errorEnPantalla: true } } } as const;
/** Aquí los platos no se entregan uno por uno: salen todos al despachar (RN-76). */
const SOLO_VER = { entregar: () => false, anular: () => false };
const nada = () => undefined;

function Contenido({ pedido, entrega }: { pedido: PedidoDto; entrega: EntregaDto }) {
  const queryClient = useQueryClient();
  const invalidar = useInvalidarDelivery();
  const traducir = useErroresDelivery(pedido.id);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const yo = useSesion()?.usuario.id;
  const creaPedidos = useTienePermiso(Permisos.PedidosCrear);
  const cancelaPedidos = useTienePermiso(Permisos.PedidosCancelar);
  const verTodos = useTienePermiso(Permisos.PedidosVerTodos);
  const registraPagos = useTienePermiso(Permisos.PagosRegistrar);
  const corrigePagos = useTienePermiso(Permisos.PagosAnular);

  const pedirCuenta = usePostApiPedidosIdPedirCuenta(SIN_ERROR_GLOBAL);
  const cancelar = usePostApiPedidosIdCancelar(SIN_ERROR_GLOBAL);
  const entregado = usePostApiDeliveryPedidoIdEntregado(SIN_ERROR_GLOBAL);
  const fallido = usePostApiDeliveryPedidoIdFallido(SIN_ERROR_GLOBAL);
  const ocupado = [pedirCuenta, cancelar, entregado, fallido].some((m) => m.isPending);

  // Delivery muestra los de todo el local (RN-80), pero cobrar y cancelar van por /api/pedidos, donde sin
  // pedidos.ver_todos solo se alcanza lo propio (RN-32: 404).
  const alcanza = verTodos || pedido.meseroId === yo;
  const conPlatos = pedido.detalles.some((d) => d.estadoCocina !== 'Cancelado');
  // RN-75: sale con todo listo. La misma cuenta que hace el backend (platosEnCocina).
  const enCocina = pedido.detalles.filter(
    (d) => d.estadoCocina === 'Pendiente' || d.estadoCocina === 'EnPreparacion',
  ).length;
  const pasaACobro = pedido.estado === 'Abierto' && creaPedidos && alcanza;
  const veCobro =
    (pedido.estado === 'PorCobrar' || pedido.estado === 'Pagado') &&
    (registraPagos || corrigePagos);
  // RN-77: con la entrega en camino o entregada ya no se cancela; tras un fallo, sí.
  const seCancela =
    (pedido.estado === 'Abierto' || pedido.estado === 'PorCobrar') &&
    (entrega.estado === 'Pendiente' || entrega.estado === 'Fallido') &&
    cancelaPedidos &&
    alcanza;

  function hecho(actualizado: PedidoDto, mensaje: string) {
    queryClient.setQueryData(getObtenerDeliveryQueryKey(pedido.id), actualizado);
    invalidar();
    setAviso(null);
    setDialogo(null);
    toast.success(mensaje);
  }

  function fallo(error: unknown) {
    setDialogo(null);
    setAviso(traducir(error));
  }

  return (
    <Pagina
      titulo={`Delivery n.º ${pedido.numero}`}
      subtitulo={`${formatearFechaHora(pedido.creadoEn)} · ${pedido.mesero}`}
    >
      {aviso && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
        >
          <CircleAlert className="size-4 shrink-0" aria-hidden />
          {aviso}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <PlatosEnviados
            titulo="Platos"
            textoEntregado="Despachado"
            detalles={pedido.detalles}
            permisos={SOLO_VER}
            ocupado={ocupado}
            onEntregar={nada}
            onAnular={nada}
          />
          <ReimprimirComandas pedido={pedido} />
          <dl className="space-y-1 rounded-lg border bg-card p-3 text-sm">
            {pedido.descuento > 0 && (
              <>
                <Monto etiqueta="Subtotal" valor={formatearSoles(pedido.subtotal)} />
                <Monto etiqueta="Descuento" valor={`-${formatearSoles(pedido.descuento)}`} />
              </>
            )}
            <Monto etiqueta="Total" valor={formatearSoles(pedido.total)} fuerte />
          </dl>
          {entrega.costoEnvio !== null && (
            // RF-22 · RN-79: nunca se suma al total; el cliente se lo paga al repartidor.
            <p className="text-sm text-muted-foreground">
              Envío {formatearSoles(entrega.costoEnvio)}, lo cobra el repartidor.
            </p>
          )}
          {pedido.observaciones && (
            <p className="text-sm">
              <span className="font-medium">Observaciones:</span> {pedido.observaciones}
            </p>
          )}
        </div>

        <div className="space-y-4">
          <Tarjeta titulo="Entrega" estado={ESTADO_ENTREGA[entrega.estado]}>
            <DatosDeEntrega entrega={entrega} />
            {entrega.estado === 'Pendiente' && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={ocupado || !conPlatos || enCocina > 0}
                    onClick={() => setDialogo('despachar')}
                  >
                    Despachar
                  </Button>
                  <Button
                    variant="outline"
                    disabled={ocupado}
                    onClick={() => setDialogo('corregir')}
                  >
                    Corregir datos
                  </Button>
                </div>
                {!conPlatos ? (
                  <p className="text-sm text-muted-foreground">
                    Sin platos no hay nada que despachar.
                  </p>
                ) : (
                  enCocina > 0 && (
                    <p className="text-sm text-muted-foreground">
                      {enCocina === 1 ? 'Falta 1 plato' : `Faltan ${enCocina} platos`} por salir de
                      cocina.
                    </p>
                  )
                )}
              </div>
            )}
            {entrega.estado === 'EnCamino' && (
              <div className="flex flex-wrap gap-2">
                <Button disabled={ocupado} onClick={() => setDialogo('entregado')}>
                  Entregado
                </Button>
                <Button variant="outline" disabled={ocupado} onClick={() => setDialogo('fallido')}>
                  No se pudo entregar
                </Button>
              </div>
            )}
          </Tarjeta>

          <Tarjeta titulo="Cobro" estado={ESTADO_COBRO[pedido.estado]}>
            {pasaACobro && (
              <Button
                variant="outline"
                disabled={ocupado || !conPlatos}
                onClick={() => setDialogo('cobro')}
              >
                Pasar a cobro
              </Button>
            )}
            {veCobro && (
              <Button asChild variant="outline">
                <Link to={`/caja/pedidos/${pedido.id}`}>Ver cobro</Link>
              </Button>
            )}
          </Tarjeta>

          {seCancela && (
            <Button
              variant="ghost"
              className="w-full text-destructive"
              disabled={ocupado}
              onClick={() => setDialogo('cancelar')}
            >
              Cancelar pedido
            </Button>
          )}
        </div>
      </div>

      <DialogoCorregir
        // Si sale mientras se corrige, se cierra solo: ya no hay nada que corregir (RN-74).
        abierto={dialogo === 'corregir' && entrega.estado === 'Pendiente'}
        pedidoId={pedido.id}
        entrega={entrega}
        onCerrar={() => setDialogo(null)}
        onCorregido={(p) => hecho(p, 'Datos de la entrega corregidos.')}
        onRechazado={fallo}
      />
      <DialogoDespachar
        abierto={dialogo === 'despachar' && entrega.estado === 'Pendiente'}
        pedido={pedido}
        entrega={entrega}
        onCerrar={() => setDialogo(null)}
        onDespachado={(p) => hecho(p, `Delivery n.º ${p.numero} en camino.`)}
        onRechazado={fallo}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'entregado' && entrega.estado === 'EnCamino'}
        onCerrar={() => setDialogo(null)}
        titulo={`¿El delivery n.º ${pedido.numero} llegó a ${entrega.nombreContacto}?`}
        descripcion="No se puede deshacer. El cobro sigue por su cuenta."
        accion="Sí, entregado"
        accionEnCurso="Guardando…"
        pendiente={ocupado}
        onConfirmar={() =>
          entregado.mutate(
            { pedidoId: pedido.id },
            { onSuccess: (p) => hecho(p, `Delivery n.º ${p.numero} entregado.`), onError: fallo },
          )
        }
      />
      <DialogoConfirmacion
        abierto={dialogo === 'fallido' && entrega.estado === 'EnCamino'}
        onCerrar={() => setDialogo(null)}
        titulo={`¿No se pudo entregar el delivery n.º ${pedido.numero}?`}
        descripcion="No se puede deshacer. Después podrás cancelar el pedido o cobrarlo."
        accion="Marcar como no entregado"
        accionEnCurso="Guardando…"
        destructiva
        conMotivo
        pendiente={ocupado}
        onConfirmar={(motivo) =>
          fallido.mutate(
            { pedidoId: pedido.id, data: { motivo: motivo! } },
            {
              onSuccess: (p) => hecho(p, `Delivery n.º ${p.numero}: no se entregó.`),
              onError: fallo,
            },
          )
        }
      />
      <DialogoConfirmacion
        abierto={dialogo === 'cobro'}
        onCerrar={() => setDialogo(null)}
        titulo={`¿Pasar a cobro el delivery n.º ${pedido.numero}?`}
        descripcion={`Total: ${formatearSoles(pedido.total)}. Aparecerá en Por cobrar de Caja y ya no se podrán agregar platos. La entrega sigue su curso.`}
        accion="Pasar a cobro"
        accionEnCurso="Pasando…"
        pendiente={ocupado}
        onConfirmar={() =>
          pedirCuenta.mutate(
            { id: pedido.id },
            { onSuccess: (p) => hecho(p, 'El pedido ya está en Por cobrar.'), onError: fallo },
          )
        }
      />
      <DialogoConfirmacion
        abierto={dialogo === 'cancelar'}
        onCerrar={() => setDialogo(null)}
        titulo={`¿Cancelar el delivery n.º ${pedido.numero}?`}
        descripcion={
          entrega.estado === 'Fallido'
            ? 'No se entregó: se cancela el pedido, no se cobra y sus insumos se cuentan como merma.'
            : 'Se cancelan todos sus platos y la entrega. Sus insumos se cuentan como merma.'
        }
        accion="Cancelar pedido"
        accionEnCurso="Cancelando…"
        destructiva
        conMotivo
        pendiente={ocupado}
        onConfirmar={(motivo) =>
          cancelar.mutate(
            { id: pedido.id, data: { motivo: motivo! } },
            { onSuccess: (p) => hecho(p, `Delivery n.º ${p.numero} cancelado.`), onError: fallo },
          )
        }
      />
    </Pagina>
  );
}

function DatosDeEntrega({ entrega }: { entrega: EntregaDto }) {
  return (
    <dl className="space-y-3 text-sm">
      <Dato etiqueta="Dirección">
        {entrega.direccion}
        {entrega.referencia && (
          <span className="block text-muted-foreground">{entrega.referencia}</span>
        )}
      </Dato>
      <Dato etiqueta="Contacto">
        {entrega.nombreContacto}
        <a
          href={`tel:${entrega.telefonoContacto.replace(/\s/g, '')}`}
          aria-label={`Llamar a ${entrega.nombreContacto}, ${entrega.telefonoContacto}`}
          className="flex min-h-11 w-fit items-center gap-2 font-medium text-primary underline-offset-4 hover:underline"
        >
          <Phone className="size-4" aria-hidden />
          {entrega.telefonoContacto}
        </a>
      </Dato>
      {entrega.despachadoEn && (
        <Dato etiqueta="Salió">
          {formatearFechaHora(entrega.despachadoEn)} con {entrega.proveedor}
        </Dato>
      )}
      {entrega.entregadoEn && (
        <Dato etiqueta="Llegó">{formatearFechaHora(entrega.entregadoEn)}</Dato>
      )}
      {entrega.motivoFallo && <Dato etiqueta="Motivo">{entrega.motivoFallo}</Dato>}
    </dl>
  );
}

function Pagina({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex items-start gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Delivery">
          <Link to="/delivery">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{titulo}</h1>
          {subtitulo && <p className="text-sm text-muted-foreground">{subtitulo}</p>}
        </div>
      </header>
      {children}
    </main>
  );
}

function Tarjeta({
  titulo,
  estado,
  children,
}: {
  titulo: string;
  estado: (typeof ESTADO_COBRO)[keyof typeof ESTADO_COBRO];
  children: ReactNode;
}) {
  return (
    <section aria-label={titulo} className="space-y-4 rounded-lg border bg-card p-4">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-medium">{titulo}</h2>
        <Badge variant={estado.variante}>{estado.texto}</Badge>
      </header>
      {children}
    </section>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

function Monto({
  etiqueta,
  valor,
  fuerte = false,
}: {
  etiqueta: string;
  valor: string;
  fuerte?: boolean;
}) {
  return (
    <div className={`flex justify-between gap-3 ${fuerte ? 'text-base font-semibold' : ''}`}>
      <dt>{etiqueta}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}
