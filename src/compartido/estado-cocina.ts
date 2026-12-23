import type { VariantProps } from 'class-variance-authority';
import type { EstadoCocina } from '@/api/generado/modelos';
import type { badgeVariants } from '@/components/ui/badge';

type VarianteEtiqueta = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

/** Cómo se ve cada estado de un plato (Salón y Cocina): siempre texto + color (/diseno-ui). */
export const ESTADO_COCINA: Record<EstadoCocina, { texto: string; variante: VarianteEtiqueta }> = {
  Pendiente: { texto: 'Pendiente', variante: 'outline' },
  EnPreparacion: { texto: 'En preparación', variante: 'advertencia' },
  Listo: { texto: 'Listo', variante: 'exito' },
  Entregado: { texto: 'Entregado', variante: 'apagado' },
  Cancelado: { texto: 'Cancelado', variante: 'destructive' },
};
