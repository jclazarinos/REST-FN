import { ArrowRight } from 'lucide-react';
import { useId } from 'react';
import type { AjusteDto, TurnoDto } from '@/api/generado/modelos';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { TEXTO_METODO } from '../estados';

/** Piezas del cuadre que comparten Mi turno (PA-08) y el detalle de un cierre (PA-39). */
export function Dato({
  etiqueta,
  valor,
  fuerte = false,
}: {
  etiqueta: string;
  valor: string;
  fuerte?: boolean;
}) {
  return (
    <div className="rounded-md border p-3">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className={fuerte ? 'text-xl font-semibold tabular-nums' : 'text-lg tabular-nums'}>
        {valor}
      </dd>
    </div>
  );
}

export function CobradoPorMetodo({ turno }: { turno: TurnoDto }) {
  if (turno.totalesPorMetodo.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {turno.abierto ? 'Aún no hay cobros en este turno.' : 'No hubo cobros en este turno.'}
      </p>
    );
  }
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Cobrado por método</caption>
      <thead className="text-left text-muted-foreground">
        <tr className="border-b">
          <th className="py-2">Método</th>
          <th className="py-2 text-right">Pagos</th>
          <th className="py-2 text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        {turno.totalesPorMetodo.map((t) => (
          <tr key={t.metodo} className="border-b last:border-0">
            <td className="py-2">{TEXTO_METODO[t.metodo]}</td>
            <td className="py-2 text-right tabular-nums">{t.pagos}</td>
            <td className="py-2 text-right tabular-nums">{formatearSoles(t.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * RF-25 · Lo atendido con esta caja (los pedidos que nacieron con ella abierta, RN-153) y dónde se cobraron, aparte de lo
 * cobrado. Se calcula en el momento: puede cambiar después del cierre. No toca el cuadre.
 */
export function Atendido({ turno }: { turno: TurnoDto }) {
  const id = useId();
  const a = turno.atendido;
  return (
    <section aria-labelledby={id} className="space-y-2 rounded-md border p-3 text-sm">
      <h3 id={id} className="font-medium">
        Atendido con esta caja
      </h3>
      <p className="text-muted-foreground">
        Pedidos que se abrieron durante el turno. No cambia el cuadre.
      </p>
      <dl className="space-y-1">
        <FilaAtendido
          etiqueta="Pedidos"
          valor={
            a.cancelados === 0
              ? String(a.pedidos)
              : `${a.pedidos} (${a.cancelados} ${a.cancelados === 1 ? 'cancelado' : 'cancelados'})`
          }
        />
        <FilaAtendido etiqueta="Total atendido" valor={formatearSoles(a.total)} />
        <FilaAtendido etiqueta="Cobrado en esta caja" valor={formatearSoles(a.cobradoAqui)} />
        <FilaAtendido etiqueta="Cobrado en otras cajas" valor={formatearSoles(a.cobradoEnOtras)} />
        <FilaAtendido etiqueta="Pendiente de cobro" valor={formatearSoles(a.pendiente)} />
      </dl>
      {a.cobradoDeOtros > 0 && (
        <p className="border-t pt-2">
          De lo cobrado en este turno, {formatearSoles(a.cobradoDeOtros)} es de pedidos que no se
          abrieron con esta caja.
        </p>
      )}
    </section>
  );
}

function FilaAtendido({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}

/**
 * PA-16 y PA-39 · Ajustes de método (CU-64) sobre pagos de turnos ya cerrados. No cambian el efectivo esperado ni lo
 * cobrado del turno (RN-132): nadie movió dinero; solo corrigen los reportes del día del pedido. Sin ajustes no aparece.
 */
export function ListaDeAjustes({
  titulo,
  ayuda,
  ajustes,
}: {
  titulo: string;
  ayuda: string;
  ajustes: AjusteDto[];
}) {
  const id = useId();
  if (ajustes.length === 0) return null;
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h3 id={id} className="text-sm font-medium">
        {titulo}
      </h3>
      <p className="text-sm text-muted-foreground">{ayuda}</p>
      <ul className="divide-y rounded-md border text-sm">
        {ajustes.map((a) => (
          <li key={a.id} className="space-y-1 p-3">
            <div className="flex justify-between gap-3">
              <span>
                {formatearFechaHora(a.creadoEn)} · {TEXTO_METODO[a.metodoOrigen]}{' '}
                <ArrowRight aria-hidden className="inline size-3" />
                <span className="sr-only"> a </span> {TEXTO_METODO[a.metodoDestino]}
              </span>
              <span className="tabular-nums">{formatearSoles(a.monto)}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {a.motivo} · por {a.registradoPor}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
