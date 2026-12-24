import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CircleAlert, Printer, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ErrorApi } from '@/api/error-api';
import {
  getGetApiPedidosPedidoIdCuentasQueryKey,
  useDeleteApiPedidosPedidoIdDivision,
  useGetApiPedidosPedidoIdCuentas,
  usePutApiPedidosPedidoIdDivision,
} from '@/api/generado/endpoints/cobros/cobros';
import { useObtenerPedido } from '@/api/generado/endpoints/pedidos/pedidos';
import type { CuentaDto, CuentasDelPedidoDto, PagoDto, PedidoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { alDia } from '@/compartido/al-dia';
import { formatearHora, formatearSoles } from '@/compartido/formato';
import { describirTipo } from '@/compartido/pedido';
import { Permisos } from '@/compartido/permisos';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSesion, useTienePermiso } from '@/features/auth';
import { DialogoCliente, DialogoDescuento, DialogoPromocion } from '../componentes/ajustes-pedido';
import { DialogoAjustarPago } from '../componentes/dialogo-ajustar-pago';
import { DialogoAnularPago } from '../componentes/dialogo-anular-pago';
import { DialogoDivision } from '../componentes/dialogo-division';
import { DialogoPago, type CuentaACobrar } from '../componentes/dialogo-pago';
import { EmitirComprobante, ReimprimirComprobante } from '../componentes/emitir-comprobante';
import { ListaPagos } from '../componentes/lista-pagos';
import { INTERVALO_COBRO, useRecargarCobro } from '../consultas';
import { useErroresDelCobro, type AccionDeCobro } from '../errores-cobro';
import { nombreDeCuenta, TEXTO_METODO, TEXTO_TIPO_COMPROBANTE } from '../estados';
import { useTurnoActual } from '../turno';

/**
 * PA-10 · Ruta /caja/pedidos/{id}. Cobrar un pedido Por cobrar: sus cuentas (CU-47), dividir (CU-28), pagos mixtos con
 * vuelto (CU-32), descuento (CU-22), promoción (CU-54) y cliente (CU-53); con la cuenta pagada, su comprobante (PA-11).
 * Sin turno no se cobra (RF-10); un pago se registra una sola vez (RF-12).
 */
export function CobrarPagina() {
  const { pedidoId } = useParams();
  return <Cobro key={pedidoId} pedidoId={pedidoId!} />;
}

type Dialogo =
  | { tipo: 'pago'; cuenta: CuentaACobrar }
  | { tipo: 'division' }
  | { tipo: 'descuento' }
  | { tipo: 'promocion' }
  | { tipo: 'cliente' }
  | { tipo: 'comprobante'; cuenta: CuentaDto }
  | { tipo: 'reimprimir'; comprobanteId: string }
  | { tipo: 'anular'; pago: PagoDto }
  | { tipo: 'ajustar'; pago: PagoDto };

function Cobro({ pedidoId }: { pedidoId: string }) {
  const queryClient = useQueryClient();
  const local = useSesion()?.local?.nombre ?? '';
  const operaCaja = useTienePermiso(Permisos.CajaOperar);
  const registraPagos = useTienePermiso(Permisos.PagosRegistrar);
  const divide = useTienePermiso(Permisos.CuentasDividir);
  const descuenta = useTienePermiso(Permisos.PedidosAplicarDescuento);
  const aplicaPromociones = useTienePermiso(Permisos.PromocionesAplicar);
  const gestionaClientes = useTienePermiso(Permisos.ClientesGestionar);
  const emite = useTienePermiso(Permisos.ComprobantesEmitir);
  const corrigePagos = useTienePermiso(Permisos.PagosAnular); // anular (PA-15) o ajustar (PA-16)

  const pedido = useObtenerPedido(pedidoId, { query: alDia(INTERVALO_COBRO) });
  const cuentas = useGetApiPedidosPedidoIdCuentas(pedidoId, { query: alDia(INTERVALO_COBRO) });
  const turno = useTurnoActual({ habilitado: operaCaja });
  const recargar = useRecargarCobro(pedidoId);
  const traducir = useErroresDelCobro(pedidoId);
  const [aviso, setAviso] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);

  const dividir = usePutApiPedidosPedidoIdDivision({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const deshacer = useDeleteApiPedidosPedidoIdDivision({
    mutation: { meta: { errorEnPantalla: true } },
  });

  function hecho(mensaje: string, nuevas?: CuentasDelPedidoDto) {
    if (nuevas) queryClient.setQueryData(getGetApiPedidosPedidoIdCuentasQueryKey(pedidoId), nuevas);
    recargar();
    setAviso(null);
    setDialogo(null);
    toast.success(mensaje);
  }

  function fallo(error: unknown, accion: AccionDeCobro = 'otra') {
    setDialogo(null);
    setAviso(traducir(error, accion));
  }

  function pagado(nuevas: CuentasDelPedidoDto, numero: number | null) {
    hecho(
      nuevas.estado === 'Pagado' ? 'Pago registrado. Pedido pagado.' : 'Pago registrado.',
      nuevas,
    );
    // Saldada la cuenta (RN-83), se pasa directo a su comprobante (PA-11).
    const cuenta =
      numero === null ? nuevas.cuentas[0] : nuevas.cuentas.find((c) => c.numero === numero);
    if (emite && cuenta?.estado === 'Pagada') setDialogo({ tipo: 'comprobante', cuenta });
  }

  function anulado(nuevas: CuentasDelPedidoDto) {
    // Si el pedido estaba Pagado, vuelve a Por cobrar (RN-83 sin el pago) y su mesa se ocupa otra vez.
    const volvio = pedido.data?.estado === 'Pagado' && nuevas.estado === 'PorCobrar';
    hecho(volvio ? 'Pago anulado. El pedido volvió a Por cobrar.' : 'Pago anulado.', nuevas);
  }

  // ---------- Carga ----------

  if (pedido.isPending || cuentas.isPending) return <CobroCargando />;
  if (falloLaCarga(pedido) || falloLaCarga(cuentas)) {
    const error = falloLaCarga(pedido) ? pedido.error : cuentas.error;
    return error instanceof ErrorApi && error.status === 404 ? (
      <main className="mx-auto max-w-lg p-6">
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
        >
          <CircleAlert className="size-8" aria-hidden />
          <p>Este pedido no existe en este local.</p>
          <Button asChild variant="outline" className="text-foreground">
            <Link to="/caja/por-cobrar">Volver a Por cobrar</Link>
          </Button>
        </div>
      </main>
    ) : (
      <main className="mx-auto max-w-lg p-6">
        <EstadoDeError
          error={error}
          onReintentar={() => {
            void pedido.refetch();
            void cuentas.refetch();
          }}
        />
      </main>
    );
  }

  const p = pedido.data;
  const c = cuentas.data;
  const porCobrar = p.estado === 'PorCobrar';
  const sinTurno = !operaCaja || turno.data === null;
  const puedeCobrar = registraPagos && porCobrar && !sinTurno;
  // Ningún pago, ni siquiera anulado: el rastro de un anulado no se borra y con él la división ya no cambia (RN-125,
  // RN-37: 422). Mirar `pagado` no basta: tras anular el único pago vuelve a 0.
  const sinPagos = c.cuentas.every((x) => x.pagos.length === 0);
  const dividido = c.cuentas.length > 1;
  const ocupado = dividir.isPending || deshacer.isPending;
  const platos = p.detalles.filter((d) => d.estadoCocina !== 'Cancelado');

  // Sin dividir y sin pagos no hay cuentas todavía: el primer pago crea la cuenta única (RN-39).
  const vista: (CuentaDto & { virtual?: boolean })[] =
    c.cuentas.length > 0
      ? c.cuentas
      : [
          {
            numero: 1,
            etiqueta: null,
            monto: c.total,
            pagado: 0,
            saldo: c.saldo,
            estado: 'Pendiente',
            items: [],
            pagos: [],
            comprobantes: [],
            virtual: true,
          },
        ];

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-start gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Por cobrar">
          <Link to="/caja/por-cobrar">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">Cobrar pedido n.º {p.numero}</h1>
            <EtiquetaEstado pedido={p} />
          </div>
          <p className="text-sm text-muted-foreground">
            {[describirTipo(p), p.mesero, formatearHora(p.creadoEn)].join(' · ')}
          </p>
        </div>
      </header>

      {sinTurno && porCobrar && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-advertencia bg-card px-3 py-2 text-sm"
        >
          <span className="flex items-center gap-2">
            <CircleAlert className="size-4 shrink-0" aria-hidden />
            Abre tu turno de caja para cobrar.
          </span>
          {operaCaja && (
            <Button asChild size="sm">
              <Link to="/caja">Abrir turno</Link>
            </Button>
          )}
        </div>
      )}
      {p.estado === 'Abierto' && (
        <p role="status" className="rounded-md border bg-card px-3 py-2 text-sm">
          Este pedido aún no pidió la cuenta: se cobra cuando el mesero la pida.
        </p>
      )}
      {aviso && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
        >
          <CircleAlert className="size-4 shrink-0" aria-hidden />
          {aviso}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* ---------- El pedido ---------- */}
        <section aria-labelledby="titulo-pedido" className="space-y-4">
          <h2 id="titulo-pedido" className="text-lg font-medium">
            Pedido
          </h2>
          <ul className="divide-y rounded-lg border bg-card">
            {platos.map((d) => (
              <li key={d.id} className="flex justify-between gap-3 p-3 text-sm">
                <span>
                  {d.cantidad} × {d.producto}
                </span>
                <span className="tabular-nums">{formatearSoles(d.importe)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 rounded-lg border bg-card p-3 text-sm">
            <Fila etiqueta="Subtotal" valor={formatearSoles(p.subtotal)} />
            {p.descuento > 0 && (
              <Fila
                etiqueta={p.promocion ? `Promoción: ${p.promocion.nombre}` : 'Descuento'}
                valor={`-${formatearSoles(p.descuento)}`}
              />
            )}
            <Fila etiqueta="Total" valor={formatearSoles(p.total)} fuerte />
            {p.cliente && <Fila etiqueta="Cliente" valor={p.cliente.nombres} />}
          </dl>
          {porCobrar && (descuenta || aplicaPromociones || gestionaClientes) && (
            <div className="flex flex-wrap gap-2">
              {descuenta && (
                <Button
                  variant="outline"
                  disabled={ocupado || dividido}
                  onClick={() => setDialogo({ tipo: 'descuento' })}
                >
                  Descuento
                </Button>
              )}
              {aplicaPromociones && (
                <Button
                  variant="outline"
                  disabled={ocupado || dividido}
                  onClick={() => setDialogo({ tipo: 'promocion' })}
                >
                  Promoción
                </Button>
              )}
              {gestionaClientes && (
                <Button
                  variant="outline"
                  disabled={ocupado}
                  onClick={() => setDialogo({ tipo: 'cliente' })}
                >
                  Cliente
                </Button>
              )}
              {dividido && (descuenta || aplicaPromociones) && (
                <p className="w-full text-sm text-muted-foreground">
                  Para cambiar el descuento o la promoción, primero deshaz la división.
                </p>
              )}
            </div>
          )}
        </section>

        {/* ---------- Las cuentas ---------- */}
        <section aria-labelledby="titulo-cuentas" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="titulo-cuentas" className="text-lg font-medium">
              Cuentas
            </h2>
            {porCobrar && divide && sinPagos && (
              <div className="flex gap-2">
                {dividido && (
                  <Button
                    variant="ghost"
                    disabled={ocupado}
                    onClick={() =>
                      deshacer.mutate(
                        { pedidoId },
                        {
                          onSuccess: (nuevas) => hecho('División deshecha.', nuevas),
                          onError: (e) => fallo(e),
                        },
                      )
                    }
                  >
                    Deshacer división
                  </Button>
                )}
                <Button
                  variant="outline"
                  disabled={ocupado || platos.length === 0}
                  onClick={() => setDialogo({ tipo: 'division' })}
                >
                  {dividido ? 'Dividir de otra forma' : 'Dividir cuenta'}
                </Button>
              </div>
            )}
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Resumen etiqueta="Total" valor={formatearSoles(c.total)} />
            <Resumen etiqueta="Pagado" valor={formatearSoles(c.pagado)} />
            <Resumen etiqueta="Saldo" valor={formatearSoles(c.saldo)} fuerte />
          </dl>
          {!sinPagos && porCobrar && divide && (
            <p className="text-sm text-muted-foreground">
              Con pagos registrados, la división ya no se puede cambiar.
            </p>
          )}
          <ul className="space-y-3">
            {vista.map((cuenta) => (
              <TarjetaCuenta
                key={cuenta.numero}
                cuenta={cuenta}
                puedeCobrar={puedeCobrar && !ocupado}
                puedeEmitir={emite}
                corrigePagos={corrigePagos}
                onAnular={(pago) => setDialogo({ tipo: 'anular', pago })}
                onAjustar={(pago) => setDialogo({ tipo: 'ajustar', pago })}
                onCobrar={() =>
                  setDialogo({
                    tipo: 'pago',
                    cuenta: {
                      numero: cuenta.virtual ? null : cuenta.numero,
                      nombre: cuenta.virtual ? 'el pedido' : `la ${nombreDeCuenta(cuenta)}`,
                      saldo: cuenta.saldo,
                    },
                  })
                }
                onEmitir={() => setDialogo({ tipo: 'comprobante', cuenta })}
                onReimprimir={(comprobanteId) => setDialogo({ tipo: 'reimprimir', comprobanteId })}
              />
            ))}
          </ul>
        </section>
      </div>

      <DialogoPago
        pedidoId={pedidoId}
        cuenta={dialogo?.tipo === 'pago' ? dialogo.cuenta : null}
        onCerrar={() => setDialogo(null)}
        onPagado={pagado}
        onError={(e) => fallo(e, 'pago')}
      />
      <DialogoAnularPago
        pedidoId={pedidoId}
        pago={dialogo?.tipo === 'anular' ? dialogo.pago : null}
        onCerrar={() => setDialogo(null)}
        onAnulado={anulado}
        onError={(e) => fallo(e, 'anulacion')}
      />
      <DialogoAjustarPago
        pedidoId={pedidoId}
        pago={dialogo?.tipo === 'ajustar' ? dialogo.pago : null}
        onCerrar={() => setDialogo(null)}
        onAjustado={(nuevas) => hecho('Ajuste registrado.', nuevas)}
        onError={(e) => fallo(e, 'ajuste')}
      />
      <DialogoDivision
        abierto={dialogo?.tipo === 'division'}
        onCerrar={() => setDialogo(null)}
        total={c.total}
        platos={platos}
        pendiente={dividir.isPending}
        onDividir={(division) =>
          dividir.mutate(
            { pedidoId, data: division },
            {
              onSuccess: (nuevas) => hecho(`Cuenta dividida en ${nuevas.cuentas.length}.`, nuevas),
              onError: (e) => fallo(e),
            },
          )
        }
      />
      {[
        { tipo: 'descuento', Dialogo: DialogoDescuento },
        { tipo: 'promocion', Dialogo: DialogoPromocion },
        { tipo: 'cliente', Dialogo: DialogoCliente },
      ].map(({ tipo, Dialogo }) => (
        <Dialogo
          key={tipo}
          abierto={dialogo?.tipo === tipo}
          pedido={p}
          onCerrar={() => setDialogo(null)}
          onHecho={(mensaje) => hecho(mensaje)}
          onError={(e) => fallo(e)}
        />
      ))}
      <EmitirComprobante
        pedidoId={pedidoId}
        cuenta={dialogo?.tipo === 'comprobante' ? dialogo.cuenta : null}
        local={local}
        onCerrar={() => setDialogo(null)}
        onEmitido={(comprobante) => {
          recargar(); // la cuenta trae ya su comprobante (CU-47): al cerrar el diálogo ofrece Reimprimir
          toast.success(`Comprobante ${comprobante.numero} emitido.`);
        }}
      />
      <ReimprimirComprobante
        comprobanteId={dialogo?.tipo === 'reimprimir' ? dialogo.comprobanteId : null}
        local={local}
        onCerrar={() => setDialogo(null)}
      />
    </main>
  );
}

function TarjetaCuenta({
  cuenta,
  puedeCobrar,
  puedeEmitir,
  corrigePagos,
  onAnular,
  onAjustar,
  onCobrar,
  onEmitir,
  onReimprimir,
}: {
  cuenta: CuentaDto & { virtual?: boolean };
  puedeCobrar: boolean;
  puedeEmitir: boolean;
  /** pagos.anular: "Anular o ajustar un pago mal registrado" (PA-15, PA-16). */
  corrigePagos: boolean;
  onAnular: (pago: PagoDto) => void;
  onAjustar: (pago: PagoDto) => void;
  onCobrar: () => void;
  onEmitir: () => void;
  onReimprimir: (comprobanteId: string) => void;
}) {
  const pagada = cuenta.estado === 'Pagada';
  // RN-45: con una boleta o factura vigente no se emite otra (el backend respondería 409); una nota de venta no lo impide.
  const conBoletaOFactura = cuenta.comprobantes.some((c) => c.tipo !== 'NotaVenta');
  const nombre = cuenta.virtual ? 'Cuenta única' : nombreDeCuenta(cuenta).replace(/^c/, 'C');
  return (
    <li
      aria-label={nombre}
      className={cn('space-y-3 rounded-lg border bg-card p-4', pagada && 'border-exito')}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{nombre}</p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatearSoles(cuenta.monto)} · pagado {formatearSoles(cuenta.pagado)}
          </p>
        </div>
        <div className="text-right">
          <Badge variant={pagada ? 'exito' : 'outline'}>{pagada ? 'Pagada' : 'Pendiente'}</Badge>
          {!pagada && (
            <p className="mt-1 text-lg font-semibold tabular-nums">
              Saldo {formatearSoles(cuenta.saldo)}
            </p>
          )}
        </div>
      </div>
      {cuenta.items.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {cuenta.items.map((i) => `${i.cantidad} × ${i.producto}`).join(', ')}
        </p>
      )}
      <ListaPagos
        pagos={cuenta.pagos}
        etiqueta={`Pagos de ${nombre}`}
        acciones={
          corrigePagos
            ? (pago) => (
                <AccionesDelPago
                  pago={pago}
                  comprobantes={cuenta.comprobantes}
                  onAnular={() => onAnular(pago)}
                  onAjustar={() => onAjustar(pago)}
                />
              )
            : undefined
        }
      />
      {!pagada && (
        <Button className="w-full" size="lg" disabled={!puedeCobrar} onClick={onCobrar}>
          Cobrar {formatearSoles(cuenta.saldo)}
        </Button>
      )}
      {pagada && puedeEmitir && (
        <div className="space-y-2">
          {cuenta.comprobantes.map((c) => (
            <Button
              key={c.id}
              className="w-full"
              variant="outline"
              onClick={() => onReimprimir(c.id)}
            >
              <Printer aria-hidden />
              Reimprimir {TEXTO_TIPO_COMPROBANTE[c.tipo].toLowerCase()} {c.numero}
            </Button>
          ))}
          {!conBoletaOFactura && (
            // Variante secundaria: una sola acción principal por vista (Cobrar).
            <Button className="w-full" variant="secondary" onClick={onEmitir}>
              <ReceiptText aria-hidden />
              Emitir comprobante
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * PA-15 y PA-16 · Corregir un pago VIGENTE mal registrado (pagos.anular; ListaPagos no llama esto para los anulados).
 *  - Turno del pago abierto (RN-133): se ANULA, sin comprobante vigente en la cuenta (RN-124; primero el comprobante,
 *    CU-34), y se registra de nuevo bien.
 *  - Turno ya cerrado (su cierre cuadró, RN-44): se AJUSTA el método, una sola vez por pago (RN-129, RN-130). El
 *    comprobante no importa: lo cobrado no cambia.
 */
function AccionesDelPago({
  pago,
  comprobantes,
  onAnular,
  onAjustar,
}: {
  pago: PagoDto;
  comprobantes: CuentaDto['comprobantes'];
  onAnular: () => void;
  onAjustar: () => void;
}) {
  const cual = `${formatearSoles(pago.monto)} en ${TEXTO_METODO[pago.metodo]}`;
  if (!pago.turnoAbierto) {
    if (pago.ajuste) return null; // ya ajustado: RF-14 lo muestra
    return (
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="outline"
          aria-label={`Ajustar método del pago de ${cual}`}
          onClick={onAjustar}
        >
          Ajustar método
        </Button>
      </div>
    );
  }
  if (comprobantes.length > 0) {
    const cuales = comprobantes
      .map((c) => `la ${TEXTO_TIPO_COMPROBANTE[c.tipo].toLowerCase()} ${c.numero}`)
      .join(' y ');
    return <p className="text-xs text-muted-foreground">Para anularlo, primero anula {cuales}.</p>;
  }
  return (
    <div className="flex justify-end">
      <Button
        size="sm"
        variant="outline"
        className="border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
        aria-label={`Anular pago de ${cual}`}
        onClick={onAnular}
      >
        Anular
      </Button>
    </div>
  );
}

function EtiquetaEstado({ pedido }: { pedido: PedidoDto }) {
  const estados = {
    Abierto: { texto: 'Abierto', variante: 'acento' },
    PorCobrar: { texto: 'Por cobrar', variante: 'advertencia' },
    Pagado: { texto: 'Pagado', variante: 'exito' },
    Cancelado: { texto: 'Cancelado', variante: 'destructive' },
  } as const;
  const e = estados[pedido.estado];
  return <Badge variant={e.variante}>{e.texto}</Badge>;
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

function Resumen({
  etiqueta,
  valor,
  fuerte = false,
}: {
  etiqueta: string;
  valor: string;
  fuerte?: boolean;
}) {
  return (
    <div className="rounded-md border bg-card p-2">
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className={cn('tabular-nums', fuerte ? 'text-lg font-semibold' : 'text-base')}>
        {valor}
      </dd>
    </div>
  );
}

function CobroCargando() {
  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6" aria-busy="true">
      <span className="sr-only">Cargando el cobro…</span>
      <Skeleton className="h-10 w-72" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </main>
  );
}
