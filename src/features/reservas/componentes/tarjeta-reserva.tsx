import { Armchair, NotebookPen, Phone, Users } from 'lucide-react';
import { Link } from 'react-router';
import type { ReservaDto } from '@/api/generado/modelos';
import { contarPersonas, formatearHora } from '@/compartido/formato';
import { Permisos } from '@/compartido/permisos';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTienePermiso } from '@/features/auth';
import { ESTADO_RESERVA, estaActiva, yaEmpezo } from '../estados';

export type Accion = 'confirmar' | 'llegada' | 'cancelar' | 'no-asistio';

interface Props {
  reserva: ReservaDto;
  hoy: string;
  ahora: Date;
  ocupada: boolean;
  onAccion: (accion: Accion, reserva: ReservaDto) => void;
}

/**
 * PA-46 · Una reserva de la agenda. La acción principal depende del momento: "Llegó" desde su día (RN-145, y abre un
 * pedido: exige pedidos.crear) y, si no, "Confirmar" mientras esté pendiente.
 */
export function TarjetaReserva({ reserva: r, hoy, ahora, ocupada, onAccion }: Props) {
  const abrePedidos = useTienePermiso(Permisos.PedidosCrear);
  const veTodosLosPedidos = useTienePermiso(Permisos.PedidosVerTodos);
  const activa = estaActiva(r);
  const empezo = yaEmpezo(r, ahora);
  const puedeLlegar = activa && abrePedidos && r.fecha <= hoy;
  const estado = ESTADO_RESERVA[r.estado];
  const horario = `${formatearHora(r.inicio)} – ${formatearHora(r.fin)}`;

  return (
    <li
      aria-label={`${formatearHora(r.inicio)}, ${r.cliente}`}
      className="flex min-w-0 flex-col gap-3 rounded-lg border bg-card p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="text-lg font-semibold tabular-nums">{horario}</span>
        <span className="flex flex-wrap gap-1.5">
          {activa && empezo && <Badge variant="destructive">Atrasada</Badge>}{' '}
          <Badge variant={estado.variante}>{estado.texto}</Badge>
        </span>
      </div>

      <div className="space-y-1 text-sm">
        <p className="text-base font-medium break-words">{r.cliente}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" aria-hidden />
            {contarPersonas(r.personas)}
          </span>{' '}
          <span className="flex items-center gap-2">
            <Armchair className="size-4 text-muted-foreground" aria-hidden />
            {r.mesaNumero === null ? 'Sin mesa' : `Mesa ${r.mesaNumero}`}
          </span>
        </p>
        {r.clienteTelefono && (
          <a
            href={`tel:${r.clienteTelefono.replace(/\s/g, '')}`}
            aria-label={`Llamar a ${r.cliente}, ${r.clienteTelefono}`}
            className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline-offset-4 hover:underline"
          >
            <Phone className="size-4" aria-hidden />
            {r.clienteTelefono}
          </a>
        )}
        {r.nota && (
          <p className="flex items-start gap-2">
            <NotebookPen className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 break-words">{r.nota}</span>
          </p>
        )}
        {r.motivoCancelacion && (
          <p className="break-words text-muted-foreground">Motivo: {r.motivoCancelacion}</p>
        )}
      </div>

      {activa && (
        <div className="mt-auto flex flex-wrap gap-2">
          {puedeLlegar && (
            <Button disabled={ocupada} onClick={() => onAccion('llegada', r)}>
              Llegó
            </Button>
          )}
          {r.estado === 'Pendiente' && (
            <Button
              variant={puedeLlegar ? 'outline' : 'default'}
              disabled={ocupada}
              onClick={() => onAccion('confirmar', r)}
            >
              Confirmar
            </Button>
          )}
          {empezo ? (
            <Button variant="outline" disabled={ocupada} onClick={() => onAccion('no-asistio', r)}>
              No asistió
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link to={`/reservas/${r.id}`}>Editar</Link>
            </Button>
          )}
          <Button
            variant="ghost"
            className="text-destructive"
            disabled={ocupada}
            onClick={() => onAccion('cancelar', r)}
          >
            Cancelar
          </Button>
        </div>
      )}
      {r.pedidoId && veTodosLosPedidos && (
        <Button asChild variant="outline" className="mt-auto self-start">
          <Link to={`/salon/pedidos/${r.pedidoId}`}>Ver el pedido</Link>
        </Button>
      )}
    </li>
  );
}
