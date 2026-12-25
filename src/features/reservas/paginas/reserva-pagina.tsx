import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import { useObtenerReserva } from '@/api/generado/endpoints/reservas/reservas';
import type { ReservaDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import {
  contarPersonas,
  formatearDia,
  formatearHora,
  hoyEnLima,
  leerDia,
} from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { useAhora } from '@/compartido/reloj';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSesion, useTienePermiso } from '@/features/auth';
import { FormularioReserva } from '../componentes/formulario-reserva';
import { ESTADO_RESERVA, estaActiva, yaEmpezo } from '../estados';

/** PA-47 · Rutas /reservas/nueva (?fecha= desde la agenda) y /reservas/{id} (reservas.gestionar, CU-41). */
export function ReservaPagina() {
  const { reservaId } = useParams();
  return reservaId ? <EditarReserva key={reservaId} reservaId={reservaId} /> : <NuevaReserva />;
}

function NuevaReserva() {
  const habilitadas = useSesion()?.local?.reservasHabilitadas ?? false;
  const eligeClientes = useTienePermiso(Permisos.ClientesGestionar);
  const [parametros] = useSearchParams();
  const hoy = hoyEnLima();
  const pedida = leerDia(parametros.get('fecha'), hoy);

  return (
    <Pagina titulo="Nueva reserva">
      {!habilitadas ? (
        <Nota>
          Este local no tiene las reservas habilitadas. Las activa quien gestiona los locales.
        </Nota>
      ) : !eligeClientes ? (
        <Nota>Para reservar necesitas también el permiso de gestionar clientes.</Nota>
      ) : (
        <FormularioReserva reserva={null} dia={pedida < hoy ? hoy : pedida} />
      )}
    </Pagina>
  );
}

function EditarReserva({ reservaId }: { reservaId: string }) {
  // El PUT reemplaza los datos: se edita siempre sobre lo recién pedido, y volver a la pestaña no lo cambia.
  const consulta = useObtenerReserva(reservaId, {
    query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });
  const ahora = useAhora();

  if (consulta.isPending) {
    return (
      <Pagina titulo="Reserva">
        <Skeleton className="h-128" />
      </Pagina>
    );
  }
  if (falloLaCarga(consulta)) {
    const noExiste = consulta.error instanceof ErrorApi && consulta.error.status === 404;
    return (
      <Pagina titulo="Reserva">
        {noExiste ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
          >
            <CircleAlert className="size-8" aria-hidden />
            <p>Esta reserva no existe en este local.</p>
            <Button asChild variant="outline" className="text-foreground">
              <Link to="/reservas">Ver la agenda</Link>
            </Button>
          </div>
        ) : (
          <EstadoDeError error={consulta.error} onReintentar={() => void consulta.refetch()} />
        )}
      </Pagina>
    );
  }
  const r = consulta.data;
  const estado = ESTADO_RESERVA[r.estado];
  return (
    <Pagina
      titulo={`Reserva de ${r.cliente}`}
      dia={r.fecha}
      etiqueta={<Badge variant={estado.variante}>{estado.texto}</Badge>}
    >
      {estaActiva(r) && !yaEmpezo(r, ahora) ? <FormularioReserva reserva={r} /> : <Resumen r={r} />}
    </Pagina>
  );
}

/** RN-109 y RN-110: cerrada, o pasada su hora, ya no se edita. */
function Resumen({ r }: { r: ReservaDto }) {
  const datos: [string, string | null][] = [
    ['Día', formatearDia(r.fecha)],
    ['Hora', `${formatearHora(r.inicio)} – ${formatearHora(r.fin)}`],
    ['Personas', contarPersonas(r.personas)],
    ['Mesa', r.mesaNumero === null ? 'Sin mesa' : `Mesa ${r.mesaNumero}`],
    ['Teléfono', r.clienteTelefono],
    ['Nota', r.nota],
    ['Motivo de la cancelación', r.motivoCancelacion],
  ];
  return (
    <>
      <Nota>
        {estaActiva(r)
          ? 'Su hora ya pasó: no se puede editar. Desde la agenda registra la llegada, donde puedes cambiar la mesa, o marca que no asistió.'
          : 'Esta reserva está cerrada y ya no se puede cambiar.'}
      </Nota>
      <dl className="grid gap-4 rounded-lg border bg-card p-6 sm:grid-cols-2">
        {datos
          .filter(([, valor]) => valor)
          .map(([nombre, valor]) => (
            <div key={nombre} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{nombre}</dt>
              <dd className="break-words">{valor}</dd>
            </div>
          ))}
      </dl>
    </>
  );
}

function Nota({ children }: { children: ReactNode }) {
  return (
    <p role="note" className="rounded-lg border bg-card p-6 text-muted-foreground">
      {children}
    </p>
  );
}

function Pagina({
  titulo,
  dia,
  etiqueta,
  children,
}: {
  titulo: string;
  /** El día de la reserva: volver lleva a su agenda. */
  dia?: string;
  etiqueta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a la agenda">
          <Link to={dia && dia !== hoyEnLima() ? `/reservas?fecha=${dia}` : '/reservas'}>
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 text-2xl font-semibold break-words">{titulo}</h1>
        {etiqueta}
      </header>
      {children}
    </main>
  );
}
