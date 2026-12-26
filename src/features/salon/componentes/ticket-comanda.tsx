import { formatearHora } from '@/compartido/formato';
import { describirTipo } from '@/compartido/pedido';
import { CentroTicket, FilaTicket, SeparadorTicket } from '@/components/ticket';
import type { ComandaImpresa } from '../comandas';

/** PA-61 · La comanda en 80 mm. Sin precios: es para cocina. Platos y notas en grande, se leen de lejos. */
export function TicketComanda({ comanda: c, local }: { comanda: ComandaImpresa; local: string }) {
  return (
    <article aria-label={`Comanda del pedido n.º ${c.pedido.numero}`}>
      <CentroTicket>{local}</CentroTicket>
      {c.reimpresion && (
        <p className="my-1 border-2 border-current text-center text-base font-bold">REIMPRESIÓN</p>
      )}
      <p className="text-center text-xl font-bold">{describirTipo(c.pedido)}</p>
      <CentroTicket fuerte>Pedido n.º {c.pedido.numero}</CentroTicket>
      <SeparadorTicket />
      <FilaTicket izquierda="Enviado" derecha={formatearHora(c.enviadoEn)} />
      <FilaTicket izquierda="Atiende" derecha={c.pedido.mesero} />
      <SeparadorTicket />
      <ul className="space-y-2">
        {c.platos.map((p) => (
          <li key={p.id} className="break-inside-avoid">
            <p className="flex gap-2 text-lg leading-tight font-bold">
              <span className="shrink-0">{p.cantidad} x</span>
              <span className="min-w-0 break-words">{p.producto}</span>
            </p>
            {p.nota && <p className="text-base font-bold break-words">** {p.nota}</p>}
          </li>
        ))}
      </ul>
      {c.pedido.observaciones && (
        <>
          <SeparadorTicket />
          <p className="break-words">Obs.: {c.pedido.observaciones}</p>
        </>
      )}
    </article>
  );
}
