import type { VariantProps } from 'class-variance-authority';
import type { EstadoEntrega, EstadoPedido } from '@/api/generado/modelos';
import type { badgeVariants } from '@/components/ui/badge';

type Etiqueta = {
  texto: string;
  variante: NonNullable<VariantProps<typeof badgeVariants>['variant']>;
};

/** El ciclo de la entrega (RN-74). */
export const ESTADO_ENTREGA: Record<EstadoEntrega, Etiqueta> = {
  Pendiente: { texto: 'Por despachar', variante: 'outline' },
  EnCamino: { texto: 'En camino', variante: 'acento' },
  Entregado: { texto: 'Entregado', variante: 'exito' },
  Fallido: { texto: 'No se entregó', variante: 'destructive' },
  Cancelada: { texto: 'Cancelado', variante: 'apagado' },
};

/** El cobro va por su cuenta: un delivery se paga antes de salir o después de entregarse. */
export const ESTADO_COBRO: Record<EstadoPedido, Etiqueta> = {
  Abierto: { texto: 'Sin cobrar', variante: 'outline' },
  PorCobrar: { texto: 'Por cobrar', variante: 'advertencia' },
  Pagado: { texto: 'Pagado', variante: 'exito' },
  Cancelado: { texto: 'Sin cobro', variante: 'apagado' },
};
