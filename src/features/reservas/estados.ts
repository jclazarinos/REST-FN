import type { ComponentProps } from 'react';
import type { EstadoReserva, ReservaDto } from '@/api/generado/modelos';
import type { Badge } from '@/components/ui/badge';

export const ESTADO_RESERVA: Record<
  EstadoReserva,
  { texto: string; variante: ComponentProps<typeof Badge>['variant'] }
> = {
  Pendiente: { texto: 'Pendiente', variante: 'advertencia' },
  Confirmada: { texto: 'Confirmada', variante: 'acento' },
  Atendida: { texto: 'Atendida', variante: 'exito' },
  Cancelada: { texto: 'Cancelada', variante: 'destructive' },
  NoAsistio: { texto: 'No asistió', variante: 'apagado' },
};

/** RN-109: Pendiente o Confirmada. Ocupa su mesa y todavía cambia. */
export const estaActiva = (r: ReservaDto) => r.estado === 'Pendiente' || r.estado === 'Confirmada';

/** Su hora ya llegó: no se edita (RN-110) y se puede marcar que no asistió (RN-109). */
export const yaEmpezo = (r: ReservaDto, ahora: Date) => ahora >= new Date(r.inicio);
