import type { ComprobanteDto } from '@/api/generado/modelos';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { TEXTO_SUNAT, TITULO_COMPROBANTE } from '../estados';
import { CentroTicket, FilaTicket, SeparadorTicket } from './ticket';

/**
 * RF-13 · Ticket de 80 mm de un comprobante (CU-33). Límite conocido: la API aún no entrega los datos del emisor (RUC,
 * razón social, dirección del local), que la representación impresa de una boleta o factura debe llevar.
 */
export function TicketComprobante({
  comprobante: c,
  local,
}: {
  comprobante: ComprobanteDto;
  local: string;
}) {
  const conDocumento = c.clienteTipoDoc !== 'Ninguno' && c.clienteNumDoc;
  return (
    <article aria-label={`Ticket de ${c.numero}`}>
      <CentroTicket fuerte>{local}</CentroTicket>
      <SeparadorTicket />
      <CentroTicket fuerte>{TITULO_COMPROBANTE[c.tipo]}</CentroTicket>
      <CentroTicket fuerte>{c.numero}</CentroTicket>
      <FilaTicket izquierda="Fecha" derecha={formatearFechaHora(c.creadoEn)} />
      {(conDocumento || c.clienteNombre) && (
        <>
          <SeparadorTicket />
          {conDocumento && <p>{`${c.clienteTipoDoc}: ${c.clienteNumDoc}`}</p>}
          {c.clienteNombre && <p>{c.clienteNombre}</p>}
          {c.clienteDireccion && <p>{c.clienteDireccion}</p>}
        </>
      )}
      <SeparadorTicket />
      {c.lineas.map((l, i) => (
        <FilaTicket
          key={i}
          izquierda={`${l.cantidad} x ${l.descripcion}`}
          derecha={formatearSoles(l.total)}
        />
      ))}
      <SeparadorTicket />
      {c.descuento > 0 && (
        <FilaTicket izquierda="Descuento" derecha={`-${formatearSoles(c.descuento)}`} />
      )}
      {c.tipo !== 'NotaVenta' && (
        <>
          <FilaTicket izquierda="Op. gravada" derecha={formatearSoles(c.opGravada)} />
          <FilaTicket izquierda="IGV 18%" derecha={formatearSoles(c.igv)} />
        </>
      )}
      <FilaTicket izquierda="TOTAL" derecha={formatearSoles(c.total)} fuerte />
      <SeparadorTicket />
      {c.tipo === 'NotaVenta' ? (
        <CentroTicket>No es un comprobante de pago.</CentroTicket>
      ) : (
        <>
          {c.estadoSunat && <CentroTicket>{TEXTO_SUNAT[c.estadoSunat]}</CentroTicket>}
          {c.hash && <p className="break-all">Hash: {c.hash}</p>}
          <CentroTicket>Representación impresa del comprobante electrónico.</CentroTicket>
        </>
      )}
      <CentroTicket>¡Gracias por su visita!</CentroTicket>
    </article>
  );
}
