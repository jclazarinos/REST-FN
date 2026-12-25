import { CalendarClock, Users } from 'lucide-react';
import { useId } from 'react';
import type { MesaDto } from '@/api/generado/modelos';
import { formatearHora } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { agruparPorZona } from '../zonas';

interface Props {
  mesas: MesaDto[];
  elegidaId?: string;
  deshabilitado: boolean;
  onElegir: (id: string) => void;
  /** Al registrar una llegada (PA-48), la mesa de esa misma reserva: su aviso (RN-146) sobra. */
  mesaPropiaId?: string | null;
}

/**
 * Elegir una mesa libre, por zona: cambiar de mesa (PA-13) y registrar una llegada (PA-48). Con muchas mesas la lista se
 * desplaza por dentro: el título y los botones del diálogo siguen a la vista.
 */
export function MesasLibres({ mesas, elegidaId, deshabilitado, onElegir, mesaPropiaId }: Props) {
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
                  'flex min-h-16 flex-wrap items-center justify-between gap-x-2 rounded-md border bg-card px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50',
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
                {m.proximaReserva && m.id !== mesaPropiaId && (
                  <>
                    {' '}
                    <span className="flex w-full items-center gap-1 text-xs">
                      <CalendarClock className="size-3 shrink-0" aria-hidden />
                      Reservada {formatearHora(m.proximaReserva.inicio)}
                    </span>
                  </>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
