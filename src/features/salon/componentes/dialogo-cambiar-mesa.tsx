import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { ErrorApi } from '@/api/error-api';
import { useGetApiMesas } from '@/api/generado/endpoints/mesas/mesas';
import { usePutApiPedidosIdMesa } from '@/api/generado/endpoints/pedidos/pedidos';
import type { MesaDto, PedidoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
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
import { alDia, INTERVALO_PLANO } from '../consultas';
import { useErroresDelPedido } from '../errores-pedido';
import { MesasLibres } from './mesas-libres';

interface Props {
  abierto: boolean;
  pedido: PedidoDto;
  onCerrar: () => void;
  onCambiado: (pedido: PedidoDto) => void;
  /** 422: el pedido o la mesa ya no lo permiten. Se cierra y el motivo va al aviso de la comanda. */
  onRechazado: (error: unknown) => void;
}

/**
 * PA-13 · Cambiar de mesa un pedido de Salón (CU-61). Ofrece solo las mesas libres del local, por zona. Si la elegida se
 * ocupa mientras tanto (409, RN-64) o ya no existe (404), el diálogo sigue abierto con las mesas recargadas.
 */
export function DialogoCambiarMesa(props: Props) {
  // Montado solo mientras está abierto: cada vez empieza sin mesa elegida.
  return (
    <AlertDialog open={props.abierto} onOpenChange={(abierto) => !abierto && props.onCerrar()}>
      {props.abierto && <Contenido {...props} />}
    </AlertDialog>
  );
}

function Contenido({ pedido, onCambiado, onRechazado }: Props) {
  const mesas = useGetApiMesas(undefined, {
    // La misma caché que el plano, pero siempre se pide al abrir: elegir sobre datos de hace 30 s daría 409.
    query: { ...alDia(INTERVALO_PLANO), refetchOnMount: 'always' },
  });
  const cambiar = usePutApiPedidosIdMesa({ mutation: { meta: { errorEnPantalla: true } } });
  const traducir = useErroresDelPedido(pedido.id);
  const [elegidaId, setElegidaId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const libres = (mesas.data ?? []).filter((m) => m.activa && !m.ocupada && m.id !== pedido.mesaId);
  // Se busca entre las libres: si la elegida se ocupa al recargar, deja de estar elegida.
  const elegida = libres.find((m) => m.id === elegidaId);

  function confirmar(mesa: MesaDto) {
    setError(null);
    cambiar.mutate(
      { id: pedido.id, data: { mesaId: mesa.id } },
      {
        onSuccess: onCambiado,
        onError: (e) => {
          if (e instanceof ErrorApi && e.status === 422) onRechazado(e);
          else setError(traducir(e, 'cambiar-mesa').mensaje);
        },
      },
    );
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Cambiar de mesa el pedido n.º {pedido.numero}</AlertDialogTitle>
        <AlertDialogDescription>
          Ahora está en la mesa {pedido.mesaNumero}, que quedará libre.
        </AlertDialogDescription>
      </AlertDialogHeader>

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
        >
          <CircleAlert className="size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      {mesas.isPending ? (
        <div className="grid grid-cols-3 gap-2" aria-busy="true">
          <span className="sr-only">Cargando mesas…</span>
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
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
          deshabilitado={cambiar.isPending}
          onElegir={setElegidaId}
        />
      )}

      <AlertDialogFooter>
        <AlertDialogCancel disabled={cambiar.isPending}>Volver</AlertDialogCancel>
        <Button
          disabled={!elegida || cambiar.isPending}
          onClick={() => elegida && confirmar(elegida)}
        >
          {cambiar.isPending
            ? 'Cambiando…'
            : elegida
              ? `Pasar a la mesa ${elegida.numero}`
              : 'Elige una mesa'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
