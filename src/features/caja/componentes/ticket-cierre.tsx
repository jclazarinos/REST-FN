import type { TurnoDto } from '@/api/generado/modelos';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { describirDiferencia, TEXTO_METODO } from '../estados';
import { CentroTicket, FilaTicket, SeparadorTicket } from '@/components/ticket';

/** RF-13 · Ticket de 80 mm del cierre de turno (CU-30). */
export function TicketCierre({ turno, local }: { turno: TurnoDto; local: string }) {
  return (
    <article aria-label="Ticket del cierre de caja">
      <CentroTicket fuerte>{local}</CentroTicket>
      <CentroTicket fuerte>CIERRE DE CAJA</CentroTicket>
      <SeparadorTicket />
      <FilaTicket izquierda="Cajero" derecha={turno.cajero} />
      <FilaTicket izquierda="Apertura" derecha={formatearFechaHora(turno.abiertoEn)} />
      {turno.cerradoEn && (
        <FilaTicket izquierda="Cierre" derecha={formatearFechaHora(turno.cerradoEn)} />
      )}
      <SeparadorTicket />
      <FilaTicket izquierda="Monto inicial" derecha={formatearSoles(turno.montoInicial)} />
      {turno.totalesPorMetodo.map((t) => (
        <FilaTicket
          key={t.metodo}
          izquierda={`${TEXTO_METODO[t.metodo]} (${t.pagos})`}
          derecha={formatearSoles(t.total)}
        />
      ))}
      <FilaTicket izquierda="Total cobrado" derecha={formatearSoles(turno.totalCobrado)} fuerte />
      <SeparadorTicket />
      <FilaTicket izquierda="Efectivo esperado" derecha={formatearSoles(turno.efectivoEsperado)} />
      {turno.montoDeclarado !== null && (
        <FilaTicket izquierda="Efectivo contado" derecha={formatearSoles(turno.montoDeclarado)} />
      )}
      {turno.diferencia !== null && (
        <FilaTicket
          izquierda="Diferencia"
          derecha={describirDiferencia(turno.diferencia).texto}
          fuerte
        />
      )}
      <SeparadorTicket />
      <FilaTicket
        izquierda="Pedidos abiertos en el turno"
        derecha={String(turno.atendido.pedidos)}
      />
      {turno.observaciones && (
        <>
          <SeparadorTicket />
          <p>Obs.: {turno.observaciones}</p>
        </>
      )}
    </article>
  );
}
