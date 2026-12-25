import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { usePostApiReservasIdConfirmar } from '@/api/generado/endpoints/reservas/reservas';
import type { EstadoReserva, ReservaDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { hoyEnLima, leerDia } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { useAhora } from '@/compartido/reloj';
import { cn } from '@/compartido/utils';
import { EstadoDeError } from '@/components/estado-de-error';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSesion, useTienePermiso } from '@/features/auth';
import { CampoDia } from '../componentes/campo-dia';
import { DialogoCierre } from '../componentes/dialogo-cierre';
import { DialogoLlegada } from '../componentes/dialogo-llegada';
import { TarjetaReserva, type Accion } from '../componentes/tarjeta-reserva';
import { useAgenda, useInvalidarReservas } from '../consultas';

const ESTADOS: { valor: string; texto: string; estado?: EstadoReserva }[] = [
  { valor: '', texto: 'Todas' },
  { valor: 'pendientes', texto: 'Pendientes', estado: 'Pendiente' },
  { valor: 'confirmadas', texto: 'Confirmadas', estado: 'Confirmada' },
  { valor: 'atendidas', texto: 'Atendidas', estado: 'Atendida' },
  { valor: 'canceladas', texto: 'Canceladas', estado: 'Cancelada' },
  { valor: 'no-asistieron', texto: 'No asistieron', estado: 'NoAsistio' },
];

/**
 * PA-46 · Ruta /reservas (reservas.gestionar). La agenda de un día del local (CU-41), con el día y el estado en la URL.
 * "Nueva reserva" se ofrece si el local tiene las reservas habilitadas (RN-56); lo ya reservado se atiende igual, porque
 * apagarlas no lo anula. También exige clientes.gestionar: sin él no se puede elegir a quién.
 */
export function AgendaPagina() {
  const habilitadas = useSesion()?.local?.reservasHabilitadas ?? false;
  const eligeClientes = useTienePermiso(Permisos.ClientesGestionar);
  const { leer, cambiar } = useFiltrosUrl<'fecha' | 'estado'>();
  const ahora = useAhora();
  const hoy = hoyEnLima(ahora); // la agenda queda abierta toda la noche y el día cambia
  const dia = leerDia(leer('fecha'), hoy);
  const opcion = ESTADOS.find((e) => e.valor === leer('estado')) ?? ESTADOS[0]!;
  const agenda = useAgenda(dia, opcion.estado);

  const invalidar = useInvalidarReservas();
  const confirmar = usePostApiReservasIdConfirmar();
  const confirmando = useRef(false);
  // El diálogo vive aquí y no en la tarjeta: si la reserva sale de la lista al recargar, su mensaje no se pierde.
  const [dialogo, setDialogo] = useState<{ accion: Accion; reserva: ReservaDto } | null>(null);
  const cerrar = () => setDialogo(null);

  function alTocar(accion: Accion, reserva: ReservaDto) {
    if (accion !== 'confirmar') return setDialogo({ accion, reserva });
    if (confirmando.current) return;
    confirmando.current = true;
    confirmar.mutate(
      { id: reserva.id },
      {
        onSuccess: () => toast.success(`Reserva de ${reserva.cliente} confirmada.`),
        onSettled: () => {
          confirmando.current = false;
          invalidar();
        },
      },
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Reservas</h1>
        {habilitadas && eligeClientes && (
          <Button asChild>
            <Link to={dia > hoy ? `/reservas/nueva?fecha=${dia}` : '/reservas/nueva'}>
              <Plus aria-hidden />
              Nueva reserva
            </Link>
          </Button>
        )}
      </header>
      {!habilitadas && (
        <p role="note" className="rounded-md border bg-card px-3 py-2 text-sm">
          Este local no tiene las reservas habilitadas: no se registran nuevas. Las activa quien
          gestiona los locales.
        </p>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <CampoDia
          dia={dia}
          hoy={hoy}
          onCambiar={(nuevo) => cambiar('fecha', nuevo === hoy ? '' : nuevo)}
        />
        <FiltroOpciones
          etiqueta="Filtrar por estado"
          opciones={ESTADOS}
          valor={opcion.valor}
          onCambiar={(valor) => cambiar('estado', valor)}
        />
      </div>

      {agenda.isPending ? (
        <div
          role="status"
          aria-label="Cargando reservas"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-52" />
          ))}
        </div>
      ) : falloLaCarga(agenda) ? (
        <EstadoDeError error={agenda.error} onReintentar={() => void agenda.refetch()} />
      ) : agenda.data.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {opcion.estado
            ? 'Ninguna reserva de ese día está en ese estado.'
            : 'No hay reservas para ese día.'}
        </p>
      ) : (
        <ul
          aria-label="Reservas"
          aria-busy={agenda.isPlaceholderData}
          className={cn(
            'grid gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3',
            agenda.isPlaceholderData && 'opacity-60',
          )}
        >
          {agenda.data.map((r) => (
            <TarjetaReserva
              key={r.id}
              reserva={r}
              hoy={hoy}
              ahora={ahora}
              ocupada={confirmar.isPending}
              onAccion={alTocar}
            />
          ))}
        </ul>
      )}

      {dialogo?.accion === 'llegada' && (
        <DialogoLlegada reserva={dialogo.reserva} onCerrar={cerrar} />
      )}
      {(dialogo?.accion === 'cancelar' || dialogo?.accion === 'no-asistio') && (
        <DialogoCierre
          tipo={dialogo.accion}
          reserva={dialogo.reserva}
          onCerrar={cerrar}
          onHecho={(mensaje) => {
            cerrar();
            toast.success(mensaje);
          }}
        />
      )}
    </main>
  );
}
