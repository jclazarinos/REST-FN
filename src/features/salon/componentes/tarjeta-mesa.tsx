import { CalendarClock, ChefHat, Users } from 'lucide-react';
import { Link } from 'react-router';
import type { MesaDto } from '@/api/generado/modelos';
import { contarPersonas, formatearHora, formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { Badge } from '@/components/ui/badge';
import { usePantallaCocina } from '@/features/auth';

interface Props {
  mesa: MesaDto;
  /** Puede abrir una comanda en una mesa libre: tiene pedidos.crear y hay caja abierta (RF-24). */
  puedeCrear: boolean;
}

/**
 * Una mesa del plano (PA-05): tarjeta grande (≥ 96 px, toda tocable) con número, capacidad y estado en texto + color.
 *  - Libre (borde) → comanda en borrador (RF-07), si puede crear.
 *  - Ocupada con su pedido visible (marino claro): n.º, mesero, total y platos listos (con pantalla de cocina, RN-162) → entra al pedido.
 *  - Cuenta pedida (advertencia) → entra al pedido.
 *  - Reserva próxima (RN-146): un aviso con la hora y las personas, también si está ocupada. No impide abrir la mesa.
 *  - Ocupada sin resumen (RN-32: es de otro mesero y no tiene pedidos.ver_todos) → "otro mesero", no se abre.
 */
export function TarjetaMesa({ mesa, puedeCrear }: Props) {
  const pantallaCocina = usePantallaCocina();
  const pedido = mesa.pedidoActivo;
  const libre = mesa.pedidoActivoId === null;
  const ajena = !libre && pedido === null;
  const cuentaPedida = pedido?.estado === 'PorCobrar';

  const destino = pedido
    ? `/salon/pedidos/${pedido.id}`
    : libre && puedeCrear
      ? `/salon/mesas/${mesa.id}/nuevo`
      : null;

  const clase = cn(
    // min-w-0: en la cuadrícula, un nombre largo no estira la tarjeta (se corta el nombre, nunca el total)
    'flex min-h-28 min-w-0 flex-col gap-2 rounded-lg border p-4 text-left transition-colors',
    libre && 'bg-card',
    pedido && !cuentaPedida && 'border-primary/30 bg-accent text-accent-foreground',
    cuentaPedida && 'border-2 border-advertencia bg-card',
    ajena && 'bg-muted text-muted-foreground',
    destino &&
      'outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50',
  );

  const contenido = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="text-xl font-semibold">Mesa {mesa.numero}</span>
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <Users className="size-4" aria-hidden />
          <span>
            {mesa.capacidad} <span className="sr-only">personas</span>
          </span>
        </span>
      </span>

      <span className="flex flex-wrap gap-1.5">
        {libre && <Badge variant="outline">Libre</Badge>}
        {ajena && <Badge variant="apagado">Ocupada · otro mesero</Badge>}
        {pedido && !cuentaPedida && <Badge variant="default">Ocupada</Badge>}
        {cuentaPedida && <Badge variant="advertencia">Cuenta pedida</Badge>}
        {pantallaCocina && pedido && pedido.platosListos > 0 && (
          <Badge variant="exito">
            <ChefHat aria-hidden />
            Platos listos: {pedido.platosListos}
          </Badge>
        )}
        {mesa.proximaReserva && (
          <Badge variant="secondary" className="whitespace-normal">
            <CalendarClock aria-hidden />
            Reservada {formatearHora(mesa.proximaReserva.inicio)} ·{' '}
            {contarPersonas(mesa.proximaReserva.personas)}
          </Badge>
        )}
      </span>

      {pedido && (
        <span className="mt-auto flex items-end justify-between gap-2 text-sm">
          <span className="min-w-0">
            <span className="block font-medium">Pedido n.º {pedido.numero}</span>
            <span className="block truncate text-muted-foreground">{pedido.mesero}</span>
          </span>
          <span className="shrink-0 font-semibold tabular-nums">
            {formatearSoles(pedido.total)}
          </span>
        </span>
      )}
    </>
  );

  return destino ? (
    <Link to={destino} className={clase}>
      {contenido}
    </Link>
  ) : (
    <div className={clase} aria-disabled="true">
      {contenido}
    </div>
  );
}
