import { Printer } from 'lucide-react';
import { useParams } from 'react-router';
import { useObtenerTurno } from '@/api/generado/endpoints/caja/caja';
import type { TurnoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { formatearFechaHora, formatearSoles } from '@/compartido/formato';
import { imprimir } from '@/compartido/impresion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ZonaDeImpresion } from '@/components/zona-de-impresion';
import { useSesion } from '@/features/auth';
import { Atendido, CobradoPorMetodo, Dato, ListaDeAjustes } from '../componentes/cuadre-del-turno';
import { ErrorDeDetalle, PaginaDeDetalle } from '../componentes/pagina-de-detalle';
import { TicketCierre } from '../componentes/ticket-cierre';
import { describirDiferencia } from '../estados';

const VOLVER = { a: '/caja/cierres', texto: 'Ver los cierres' };

/**
 * PA-39 · Ruta /caja/cierres/{id} (caja.ver_cierres). GET /api/caja/turnos/{id} (CU-31): el cuadre, lo cobrado por método
 * y los ajustes. Es de solo lectura: un turno abierto lo cierra su cajero, que es quien cuenta el efectivo (CU-30).
 */
export function CierrePagina() {
  const { turnoId = '' } = useParams();
  const turno = useObtenerTurno(turnoId, { query: { staleTime: 0 } });

  if (turno.isPending) {
    return (
      <PaginaDeDetalle titulo="Turno de caja" volver={VOLVER}>
        <Skeleton className="h-96" />
      </PaginaDeDetalle>
    );
  }
  if (falloLaCarga(turno)) {
    return (
      <PaginaDeDetalle titulo="Turno de caja" volver={VOLVER}>
        <ErrorDeDetalle
          error={turno.error}
          noExiste="Este turno no existe o es de otro local."
          volver={VOLVER}
          onReintentar={() => void turno.refetch()}
        />
      </PaginaDeDetalle>
    );
  }
  return <Cierre turno={turno.data} />;
}

function Cierre({ turno }: { turno: TurnoDto }) {
  const local = useSesion()?.local?.nombre ?? '';
  const diferencia = turno.diferencia !== null ? describirDiferencia(turno.diferencia) : null;

  return (
    <PaginaDeDetalle
      titulo={`Turno de ${turno.cajero}`}
      volver={VOLVER}
      etiqueta={
        diferencia ? (
          <Badge variant={diferencia.variante}>{diferencia.texto}</Badge>
        ) : (
          <Badge variant="acento">Abierto</Badge>
        )
      }
    >
      <section className="space-y-4 rounded-lg border bg-card p-6">
        <p className="text-sm text-muted-foreground">
          {turno.cerradoEn
            ? `De ${formatearFechaHora(turno.abiertoEn)} a ${formatearFechaHora(turno.cerradoEn)}`
            : `Abierto desde ${formatearFechaHora(turno.abiertoEn)}. Lo cierra ${turno.cajero} al contar su efectivo.`}
        </p>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Dato etiqueta="Monto inicial" valor={formatearSoles(turno.montoInicial)} />
          <Dato etiqueta="Total cobrado" valor={formatearSoles(turno.totalCobrado)} />
          <Dato etiqueta="Efectivo esperado" valor={formatearSoles(turno.efectivoEsperado)} />
          {turno.montoDeclarado !== null && (
            <Dato etiqueta="Efectivo contado" valor={formatearSoles(turno.montoDeclarado)} fuerte />
          )}
        </dl>
        <CobradoPorMetodo turno={turno} />
        <Atendido turno={turno} />
        {turno.observaciones && (
          <div className="text-sm">
            <h2 className="font-medium">Observaciones</h2>
            <p className="break-words text-muted-foreground">{turno.observaciones}</p>
          </div>
        )}
        <ListaDeAjustes
          titulo="Ajustes hechos después sobre pagos de este turno"
          ayuda="No cambian el cuadre; pueden explicar su diferencia."
          ajustes={turno.ajustesPosteriores}
        />
        <ListaDeAjustes
          titulo="Ajustes anotados en este turno"
          ayuda="Corrigen pagos de turnos anteriores; no cambian este cuadre."
          ajustes={turno.ajustes}
        />
        {!turno.abierto && (
          <>
            <Button size="lg" className="w-full" onClick={imprimir}>
              <Printer aria-hidden />
              Reimprimir cierre
            </Button>
            <ZonaDeImpresion>
              <TicketCierre turno={turno} local={local} />
            </ZonaDeImpresion>
          </>
        )}
      </section>
    </PaginaDeDetalle>
  );
}
