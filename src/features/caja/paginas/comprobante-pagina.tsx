import { useQueryClient } from '@tanstack/react-query';
import { Ban, Printer, RefreshCw } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { getGetApiPedidosPedidoIdCuentasQueryKey } from '@/api/generado/endpoints/cobros/cobros';
import {
  getObtenerComprobanteQueryKey,
  useObtenerComprobante,
  usePostApiComprobantesIdReenviar,
} from '@/api/generado/endpoints/comprobantes/comprobantes';
import type { ComprobanteDto, EnvioSunatDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { imprimir } from '@/compartido/impresion';
import { Permisos } from '@/compartido/permisos';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ZonaDeImpresion } from '@/components/zona-de-impresion';
import { useSesion, useTienePermiso } from '@/features/auth';
import { DialogoAnularComprobante } from '../componentes/dialogo-anular-comprobante';
import { ErrorDeDetalle, PaginaDeDetalle } from '../componentes/pagina-de-detalle';
import { TicketComprobante } from '../componentes/ticket-comprobante';
import { situacionDelComprobante, TEXTO_TIPO_COMPROBANTE, VARIANTE_SUNAT } from '../estados';

const VOLVER = { a: '/comprobantes', texto: 'Ver los comprobantes' };

/**
 * PA-41 · Ruta /comprobantes/{id} (comprobantes.emitir o comprobantes.anular). GET /api/comprobantes/{id} (CU-49): lo que
 * se imprimió y la bitácora de SUNAT. Es inmutable (RN-48): reimprimir, anular con motivo o reenviar lo pendiente.
 */
export function ComprobantePagina() {
  const { comprobanteId = '' } = useParams();
  const comprobante = useObtenerComprobante(comprobanteId, { query: { staleTime: 0 } });

  if (comprobante.isPending) {
    return (
      <PaginaDeDetalle titulo="Comprobante" volver={VOLVER}>
        <Skeleton className="h-96" />
      </PaginaDeDetalle>
    );
  }
  if (falloLaCarga(comprobante)) {
    return (
      <PaginaDeDetalle titulo="Comprobante" volver={VOLVER}>
        <ErrorDeDetalle
          error={comprobante.error}
          noExiste="Este comprobante no existe o es de otro local."
          volver={VOLVER}
          onReintentar={() => void comprobante.refetch()}
        />
      </PaginaDeDetalle>
    );
  }
  return <Detalle key={comprobanteId} comprobante={comprobante.data} />;
}

function Detalle({ comprobante: c }: { comprobante: ComprobanteDto }) {
  const queryClient = useQueryClient();
  const local = useSesion()?.local?.nombre ?? '';
  const anula = useTienePermiso(Permisos.ComprobantesAnular);
  const cobra = useTienePermiso(Permisos.PagosRegistrar);
  const [anulando, setAnulando] = useState(false);
  const situacion = situacionDelComprobante(c);

  /** Tras anular: lo que devolvió el servidor, y las cuentas del pedido dejan de tener este comprobante vigente. */
  function alAnular(anulado: ComprobanteDto) {
    queryClient.setQueryData(getObtenerComprobanteQueryKey(c.id), anulado);
    void queryClient.invalidateQueries({
      queryKey: getGetApiPedidosPedidoIdCuentasQueryKey(c.pedidoId),
    });
    setAnulando(false);
    if (anulado.bajaPendiente) {
      toast.warning(`${c.numero} quedó anulado, pero SUNAT aún no aceptó la baja.`);
    } else {
      toast.success(`${c.numero} quedó anulado.`);
    }
  }

  return (
    <PaginaDeDetalle
      titulo={`${TEXTO_TIPO_COMPROBANTE[c.tipo]} ${c.numero}`}
      volver={VOLVER}
      etiqueta={<Badge variant={situacion.variante}>{situacion.texto}</Badge>}
    >
      <LoPendiente comprobante={c} />

      <section className="space-y-4 rounded-lg border bg-card p-6">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Dato nombre="Emitido">{formatearFechaHora(c.creadoEn)}</Dato>
          <Dato nombre="Cliente">
            {c.clienteNombre ?? 'Sin nombre'}
            {c.clienteNumDoc && ` · ${c.clienteTipoDoc} ${c.clienteNumDoc}`}
          </Dato>
          {c.clienteDireccion && <Dato nombre="Dirección">{c.clienteDireccion}</Dato>}
          {c.motivoAnulacion && <Dato nombre="Motivo de la anulación">{c.motivoAnulacion}</Dato>}
        </dl>
        <Lineas comprobante={c} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" className="flex-1" onClick={imprimir}>
            <Printer aria-hidden />
            Reimprimir
          </Button>
          {cobra && (
            <Button asChild size="lg" variant="outline" className="flex-1">
              <Link to={`/caja/pedidos/${c.pedidoId}`}>Ver el cobro</Link>
            </Button>
          )}
          {anula && c.estado === 'Emitido' && (
            <Button
              size="lg"
              variant="outline"
              className="flex-1 border-destructive text-destructive hover:text-destructive"
              onClick={() => setAnulando(true)}
            >
              <Ban aria-hidden />
              Anular
            </Button>
          )}
        </div>
      </section>

      {c.envios.length > 0 && <Bitacora envios={c.envios} />}

      <DialogoAnularComprobante
        comprobante={c}
        abierto={anulando}
        onCerrar={() => setAnulando(false)}
        onAnulado={alAnular}
      />
      <ZonaDeImpresion>
        <TicketComprobante comprobante={c} local={local} />
      </ZonaDeImpresion>
    </PaginaDeDetalle>
  );
}

/** Lo que falta con SUNAT: la emisión Pendiente (CU-37) o la baja (CU-67) se reenvían; un rechazado se anula (RN-90). */
function LoPendiente({ comprobante: c }: { comprobante: ComprobanteDto }) {
  const queryClient = useQueryClient();
  const emite = useTienePermiso(Permisos.ComprobantesEmitir);
  const reenviar = usePostApiComprobantesIdReenviar();
  const enviando = useRef(false);

  if (c.estado === 'Emitido' && c.estadoSunat === 'Rechazado') {
    return (
      <Aviso>
        SUNAT rechazó este comprobante. Reenviarlo no sirve: hay que anularlo y emitir otro.
      </Aviso>
    );
  }
  const emisionPendiente = c.estado === 'Emitido' && c.estadoSunat === 'Pendiente';
  if (!emisionPendiente && !c.bajaPendiente) return null;

  function enviar() {
    if (enviando.current) return;
    enviando.current = true;
    reenviar.mutate(
      { id: c.id },
      {
        onSuccess: (nuevo) => {
          queryClient.setQueryData(getObtenerComprobanteQueryKey(c.id), nuevo);
          const resultado = nuevo.envios.at(-1)?.resultado;
          const que = c.bajaPendiente ? 'la baja' : 'el comprobante';
          if (resultado === 'Aceptado') toast.success(`SUNAT aceptó ${que}.`);
          else if (resultado === 'Rechazado') toast.error(`SUNAT rechazó ${que}.`);
          else toast.warning('SUNAT sigue sin responder. Inténtalo más tarde.');
        },
        // El error lo avisa el toast global (RF-04). Otra persona pudo resolverlo: se vuelve a pedir.
        onError: () =>
          void queryClient.invalidateQueries({ queryKey: getObtenerComprobanteQueryKey(c.id) }),
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <Aviso>
      <span className="min-w-60 flex-1">
        {c.bajaPendiente
          ? 'Está anulado en el local, pero SUNAT aún no aceptó la baja: para SUNAT sigue vigente.'
          : 'SUNAT no respondió al emitirlo. La venta está guardada; falta que SUNAT lo reciba.'}
        {!emite && ' Lo reenvía quien emite comprobantes.'}
      </span>
      {emite && (
        <Button variant="outline" disabled={reenviar.isPending} onClick={enviar}>
          <RefreshCw aria-hidden />
          {reenviar.isPending ? 'Enviando…' : c.bajaPendiente ? 'Reenviar la baja' : 'Reenviar'}
        </Button>
      )}
    </Aviso>
  );
}

function Aviso({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-advertencia bg-card p-4 text-sm">
      {children}
    </div>
  );
}

function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{nombre}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

function Lineas({ comprobante: c }: { comprobante: ComprobanteDto }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Detalle del comprobante</caption>
      <thead className="text-left text-muted-foreground">
        <tr className="border-b">
          <th className="py-2">Descripción</th>
          <th className="py-2 text-right">Cant.</th>
          <th className="py-2 text-right">Precio</th>
          <th className="py-2 text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        {c.lineas.map((l, i) => (
          <tr key={i} className="border-b">
            <td className="py-2 pr-2 break-words">{l.descripcion}</td>
            <td className="py-2 text-right tabular-nums">{l.cantidad}</td>
            <td className="py-2 text-right tabular-nums">{formatearSoles(l.precioUnitario)}</td>
            <td className="py-2 text-right tabular-nums">{formatearSoles(l.total)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        {c.descuento > 0 && <Total nombre="Descuento" monto={-c.descuento} />}
        {c.tipo !== 'NotaVenta' && (
          <>
            <Total nombre="Op. gravada" monto={c.opGravada} />
            <Total nombre="IGV 18%" monto={c.igv} />
          </>
        )}
        <Total nombre="Total" monto={c.total} fuerte />
      </tfoot>
    </table>
  );
}

function Total({
  nombre,
  monto,
  fuerte = false,
}: {
  nombre: string;
  monto: number;
  fuerte?: boolean;
}) {
  return (
    <tr className={fuerte ? 'text-base font-semibold' : 'text-muted-foreground'}>
      <th
        scope="row"
        colSpan={3}
        className={fuerte ? 'pt-2 text-right' : 'pt-2 text-right font-normal'}
      >
        {nombre}
      </th>
      <td className="pt-2 text-right tabular-nums">{formatearSoles(monto)}</td>
    </tr>
  );
}

function Bitacora({ envios }: { envios: EnvioSunatDto[] }) {
  return (
    <section aria-labelledby="titulo-bitacora" className="space-y-3 rounded-lg border bg-card p-6">
      <h2 id="titulo-bitacora" className="text-lg font-medium">
        Envíos a SUNAT
      </h2>
      <ol className="divide-y text-sm">
        {envios.map((e) => (
          <li key={e.intento} className="space-y-1 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {e.intento}. {e.operacion === 'Baja' ? 'Baja' : 'Emisión'} ·{' '}
                {formatearFechaHora(e.enviadoEn)}
              </span>
              <Badge variant={e.resultado ? VARIANTE_SUNAT[e.resultado] : 'advertencia'}>
                {e.resultado ?? 'Sin respuesta'}
              </Badge>
            </div>
            {e.mensaje && (
              <p className="break-words text-muted-foreground">
                {e.codigo && `${e.codigo}: `}
                {e.mensaje}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
