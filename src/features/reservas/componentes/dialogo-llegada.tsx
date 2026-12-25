import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { getGetApiCajaEstadoQueryKey } from '@/api/generado/endpoints/caja/caja';
import { useGetApiMesas } from '@/api/generado/endpoints/mesas/mesas';
import { usePostApiReservasIdLlegada } from '@/api/generado/endpoints/reservas/reservas';
import type { MesaDto, ReservaDto } from '@/api/generado/modelos';
import { alDia } from '@/compartido/al-dia';
import { useSinCaja } from '@/compartido/caja-abierta';
import { falloLaCarga } from '@/compartido/consulta';
import { mensajeDeError } from '@/compartido/errores';
import { contarPersonas } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { Aviso } from '@/components/aviso';
import { AvisoSinCaja } from '@/components/aviso-sin-caja';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { EstadoDeError } from '@/components/estado-de-error';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { MesasLibres } from '@/features/salon';
import { INTERVALO_AGENDA, useInvalidarReservas } from '../consultas';

/**
 * PA-48 · Registrar la llegada (CU-56): la reserva pasa a Atendida, se abre el pedido de su mesa (RN-111) y se sigue en la
 * comanda. Propone la mesa reservada; si está ocupada o no tiene, se elige una libre. Si la elegida se ocupa mientras
 * tanto (409), el diálogo sigue abierto con las mesas recargadas. Sin caja abierta no se puede sentar (RF-24).
 */
export function DialogoLlegada({
  reserva: r,
  onCerrar,
}: {
  reserva: ReservaDto;
  onCerrar: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const invalidar = useInvalidarReservas();
  const operaCaja = useTienePermiso(Permisos.CajaOperar);
  const sinCaja = useSinCaja();
  const mesas = useGetApiMesas(undefined, {
    query: { ...alDia(INTERVALO_AGENDA), refetchOnMount: 'always' },
  });
  const registrar = usePostApiReservasIdLlegada({ mutation: { meta: { errorEnPantalla: true } } });
  const enviando = useRef(false);
  const [elegidaId, setElegidaId] = useState(r.mesaId);
  const [error, setError] = useState<string | null>(null);

  const libres = (mesas.data ?? []).filter((m) => m.activa && !m.ocupada);
  // Se busca entre las libres: si la elegida se ocupa al recargar, deja de estar elegida.
  const elegida = libres.find((m) => m.id === elegidaId);
  const suMesaOcupada = r.mesaId !== null && !!mesas.data && !libres.some((m) => m.id === r.mesaId);

  function confirmar(mesa: MesaDto) {
    if (enviando.current) return;
    enviando.current = true;
    setError(null);
    registrar.mutate(
      { id: r.id, data: { mesaId: mesa.id } },
      {
        // El candado no se suelta al lograrlo: se pasa a la comanda.
        onSuccess: (atendida) => void navigate(`/salon/pedidos/${atendida.pedidoId}`),
        onError: (e) => {
          enviando.current = false;
          setError(mensajeDeError(e));
          void queryClient.invalidateQueries({ queryKey: getGetApiCajaEstadoQueryKey() });
        },
        onSettled: invalidar,
      },
    );
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Llegó {r.cliente}</AlertDialogTitle>
          <AlertDialogDescription>
            {contarPersonas(r.personas)}. Se abre el pedido de la mesa y pasas a la comanda.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {sinCaja && <AvisoSinCaja operaCaja={operaCaja} />}
        {suMesaOcupada && (
          <Aviso>La mesa {r.mesaNumero}, que tenía reservada, está ocupada. Elige otra.</Aviso>
        )}
        {r.mesaId === null && <Aviso>No tiene mesa reservada: elige dónde se sienta.</Aviso>}
        <ErrorDeFormulario mensaje={error ?? undefined} />

        {mesas.isPending ? (
          <div role="status" aria-label="Cargando mesas">
            <Skeleton className="h-16" />
          </div>
        ) : falloLaCarga(mesas) ? (
          <EstadoDeError error={mesas.error} onReintentar={() => void mesas.refetch()} />
        ) : libres.length === 0 ? (
          <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
            No hay mesas libres en este momento.
          </p>
        ) : (
          <MesasLibres
            mesas={libres}
            elegidaId={elegida?.id}
            mesaPropiaId={r.mesaId}
            deshabilitado={registrar.isPending}
            onElegir={setElegidaId}
          />
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={registrar.isPending}>Volver</AlertDialogCancel>
          <Button
            disabled={!elegida || sinCaja || registrar.isPending}
            onClick={() => elegida && confirmar(elegida)}
          >
            {registrar.isPending
              ? 'Abriendo el pedido…'
              : elegida
                ? `Sentar en la mesa ${elegida.numero}`
                : 'Elige una mesa'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
