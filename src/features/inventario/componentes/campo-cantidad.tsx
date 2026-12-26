import type { ComponentProps } from 'react';
import type { UnidadInsumo } from '@/api/generado/modelos';
import { Campo } from '@/components/campo';
import { Input } from '@/components/ui/input';
import { UNIDADES } from '../cantidades';

/** Una cantidad, con la unidad en la etiqueta: "Cantidad (g)". Teclado decimal en la tablet. */
export function CampoCantidad({
  etiqueta,
  unidad,
  ayuda,
  error,
  ...input
}: { etiqueta: string; unidad: UnidadInsumo; ayuda?: string; error?: string } & Omit<
  ComponentProps<typeof Input>,
  'id'
>) {
  return (
    <Campo etiqueta={`${etiqueta} (${UNIDADES[unidad].corta})`} ayuda={ayuda} error={error}>
      {(control) => (
        <Input
          inputMode="decimal"
          autoComplete="off"
          maxLength={11}
          className="tabular-nums"
          {...control}
          {...input}
        />
      )}
    </Campo>
  );
}
