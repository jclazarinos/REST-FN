import { CircleAlert, Users } from 'lucide-react';
import { useId, useState } from 'react';
import { ErrorApi } from '@/api/error-api';
import { useGetApiMesas } from '@/api/generado/endpoints/mesas/mesas';
import { usePutApiPedidosIdMesa } from '@/api/generado/endpoints/pedidos/pedidos';
import type { MesaDto, PedidoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { cn } from '@/compartido/utils';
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
import { agruparPorZona } from '../zonas';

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

/** Con muchas mesas la lista se desplaza por dentro: el título y los botones siguen a la vista. */
function MesasLibres({
  mesas,
  elegidaId,
  deshabilitado,
  onElegir,
}: {
  mesas: MesaDto[];
  elegidaId?: string;
  deshabilitado: boolean;
  onElegir: (id: string) => void;
}) {
  const id = useId();
  const zonas = agruparPorZona(mesas);
  return (
    <div
      role="radiogroup"
      aria-label="Mesas libres"
      className="-mx-1 max-h-80 space-y-4 overflow-y-auto p-1"
    >
      {zonas.map(([zona, deLaZona], i) => (
        <div
          key={zona}
          role="group"
          aria-labelledby={zonas.length > 1 ? `${id}-${i}` : undefined}
          className="space-y-2"
        >
          {zonas.length > 1 && (
            <h3 id={`${id}-${i}`} className="text-sm font-medium">
              {zona}
            </h3>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {deLaZona.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={m.id === elegidaId}
                disabled={deshabilitado}
                onClick={() => onElegir(m.id)}
                className={cn(
                  'flex min-h-16 items-center justify-between gap-2 rounded-md border bg-card px-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50',
                  m.id === elegidaId
                    ? 'border-secondary-foreground bg-secondary text-secondary-foreground'
                    : 'hover:bg-accent hover:text-accent-foreground',
                )}
              >
                <span className="font-semibold">Mesa {m.numero}</span>{' '}
                <span className="flex items-center gap-1 text-sm">
                  <Users className="size-4" aria-hidden />
                  {m.capacidad} <span className="sr-only">personas</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
