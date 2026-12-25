import type { ReactNode } from 'react';
import { falloLaCarga } from '@/compartido/consulta';
import { formatearNumero, formatearPorcentaje, formatearSoles } from '@/compartido/formato';
import { describirTipo } from '@/compartido/pedido';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { useVentas } from '../consultas';
import { completarDias, type Rango } from '../rango';
import { contarPagos, contarPedidos } from '../textos';
import { BarrasPorDia } from './barras-por-dia';
import { Cargando, Nota, SinVentas } from './estados';

/** PA-49 · CU-35: cuánto vendió el local en esas fechas. */
export function Resumen({ rango }: { rango: Rango }) {
  const ventas = useVentas(rango);
  if (ventas.isPending) return <Cargando />;
  if (falloLaCarga(ventas))
    return <EstadoDeError error={ventas.error} onReintentar={() => void ventas.refetch()} />;
  const v = ventas.data;
  // Las fechas de la respuesta y no las pedidas: mientras llega un rango nuevo se ve el anterior.
  const dias = completarDias(v.porDia, v);

  return (
    <div
      aria-busy={ventas.isPlaceholderData}
      className={cn('space-y-4 transition-opacity', ventas.isPlaceholderData && 'opacity-60')}
    >
      <dl aria-label="Cifras" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra etiqueta="Vendido" valor={formatearSoles(v.total)}>
          {v.descuentos > 0 &&
            `${formatearSoles(v.bruto)} menos ${formatearSoles(v.descuentos)} de descuentos`}
        </Cifra>
        <Cifra etiqueta="Pedidos" valor={formatearNumero(v.pedidos)} />
        <Cifra etiqueta="Ticket promedio" valor={formatearSoles(v.ticketPromedio)} />
        <Cifra etiqueta="Cancelados" valor={formatearNumero(v.cancelados)} />
      </dl>
      <Nota>
        Cuentan los pedidos ya pagados, en el día en que se abrieron. Por eso el total puede no
        coincidir con el cierre de caja.
      </Nota>
      {v.pedidos === 0 ? (
        <SinVentas />
      ) : (
        <>
          {dias.length > 1 && <BarrasPorDia dias={dias} />}
          <div className="grid gap-4 md:grid-cols-2">
            <Desglose
              titulo="Por tipo de pedido"
              total={v.total}
              partes={v.porTipo.map((t) => ({
                nombre: describirTipo({ tipo: t.tipo, mesaNumero: null }),
                detalle: contarPedidos(t.pedidos),
                monto: t.total,
              }))}
            />
            <Desglose
              titulo="Por método de pago"
              total={v.total}
              partes={v.porMetodo.map((m) => ({
                nombre: m.metodo,
                detalle: contarPagos(m.pagos),
                monto: m.total,
              }))}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Cifra({
  etiqueta,
  valor,
  children,
}: {
  etiqueta: string;
  valor: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd>
        <span className="text-2xl font-semibold">{valor}</span>
        {children && <span className="block text-sm text-muted-foreground">{children}</span>}
      </dd>
    </div>
  );
}

function Desglose({
  titulo,
  total,
  partes,
}: {
  titulo: string;
  total: number;
  partes: { nombre: string; detalle: string; monto: number }[];
}) {
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="text-lg font-medium">{titulo}</h2>
      <ul aria-label={titulo} className="space-y-3">
        {partes.map((p) => {
          const parte = total > 0 ? p.monto / total : 0;
          return (
            <li key={p.nombre} className="space-y-1 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span>
                  <span className="font-medium">{p.nombre}</span>{' '}
                  <span className="text-muted-foreground">{p.detalle}</span>
                </span>{' '}
                <span className="tabular-nums">
                  <span className="font-medium">{formatearSoles(p.monto)}</span>{' '}
                  <span className="text-muted-foreground">{formatearPorcentaje(parte)}</span>
                </span>
              </div>
              <div aria-hidden className="h-2 rounded bg-muted">
                <div className="h-full rounded bg-primary" style={{ width: `${parte * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
