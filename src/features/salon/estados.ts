import type { EstadoCocina, EstadoPedido } from '@/api/generado/modelos';
import type { badgeVariants } from '@/components/ui/badge';
import type { VariantProps } from 'class-variance-authority';

type VarianteEtiqueta = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

/** Cómo se ve cada estado: siempre texto + color (/diseno-ui: el color nunca es la única señal). */
export const ESTADO_PEDIDO: Record<EstadoPedido, { texto: string; variante: VarianteEtiqueta }> = {
  Abierto: { texto: 'Abierto', variante: 'acento' },
  PorCobrar: { texto: 'Por cobrar', variante: 'advertencia' },
  Pagado: { texto: 'Pagado', variante: 'exito' },
  Cancelado: { texto: 'Cancelado', variante: 'destructive' },
};

export const ESTADO_COCINA: Record<EstadoCocina, { texto: string; variante: VarianteEtiqueta }> = {
  Pendiente: { texto: 'Pendiente', variante: 'outline' },
  EnPreparacion: { texto: 'En preparación', variante: 'advertencia' },
  Listo: { texto: 'Listo', variante: 'exito' },
  Entregado: { texto: 'Entregado', variante: 'apagado' },
  Cancelado: { texto: 'Cancelado', variante: 'destructive' },
};

export { describirTipo } from '@/compartido/pedido';
