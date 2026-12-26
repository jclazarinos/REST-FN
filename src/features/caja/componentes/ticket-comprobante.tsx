import type { ComprobanteDto, EmisorDto } from '@/api/generado/modelos';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { TEXTO_SUNAT, TITULO_COMPROBANTE } from '../estados';
import { CentroTicket, FilaTicket, SeparadorTicket } from '@/components/ticket';

/**
 * RF-13 · Ticket de 80 mm de un comprobante (CU-33). Arriba, el emisor tal como se copió al emitir (RN-127): nombre
 * comercial, razón social, RUC, domicilio fiscal y, si es otra, la dirección del establecimiento. Un comprobante emitido
 * sin empresa configurada (emisor null) lleva solo el nombre del local.
 */
export function TicketComprobante({
  comprobante: c,
  local,
}: {
  comprobante: ComprobanteDto;
  local: string;
}) {
  const anulado = c.estado === 'Anulado';
  const conDocumento = c.clienteTipoDoc !== 'Ninguno' && c.clienteNumDoc;
  return (
    <article aria-label={`Ticket de ${c.numero}`}>
      {anulado && <MarcaAnulado />}
      {c.emisor ? (
        <CabeceraEmisor emisor={c.emisor} />
      ) : (
        <CentroTicket fuerte>{local}</CentroTicket>
      )}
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
          {c.estadoSunat && !anulado && <CentroTicket>{TEXTO_SUNAT[c.estadoSunat]}</CentroTicket>}
          {c.hash && <p className="break-all">Hash: {c.hash}</p>}
          <CentroTicket>Representación impresa del comprobante electrónico.</CentroTicket>
        </>
      )}
      {anulado ? <MarcaAnulado /> : <CentroTicket>¡Gracias por su visita!</CentroTicket>}
    </article>
  );
}

/** PA-41 · Arriba y abajo: un papel cortado o doblado no puede pasar por válido. */
function MarcaAnulado() {
  return (
    <p className="my-1 border-2 border-current text-center text-lg font-bold">
      ANULADO - SIN VALIDEZ
    </p>
  );
}

function CabeceraEmisor({ emisor }: { emisor: EmisorDto }) {
  const otroLocal =
    emisor.direccionEstablecimiento && emisor.direccionEstablecimiento !== emisor.domicilioFiscal;
  return (
    <>
      {emisor.nombreComercial && <CentroTicket fuerte>{emisor.nombreComercial}</CentroTicket>}
      <CentroTicket fuerte={!emisor.nombreComercial}>{emisor.razonSocial}</CentroTicket>
      <CentroTicket>RUC {emisor.ruc}</CentroTicket>
      <CentroTicket>{emisor.domicilioFiscal}</CentroTicket>
      {otroLocal && <CentroTicket>Establecimiento: {emisor.direccionEstablecimiento}</CentroTicket>}
    </>
  );
}
