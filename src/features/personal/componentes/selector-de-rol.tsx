import type { ComponentProps } from 'react';
import type { RolAsignableDto } from '@/api/generado/modelos';
import { Campo } from '@/components/campo';
import { Selector } from '@/components/ui/selector';

interface Props extends Omit<ComponentProps<'select'>, 'id' | 'children'> {
  roles: RolAsignableDto[];
  error?: string;
  /** El rol que ya tiene, si quien mira no puede darlo (RN-07): se ve, pero no se puede elegir. */
  actual?: { id: string; nombre: string };
}

/** CU-66 · Solo los roles que se pueden dar, con la descripción del elegido debajo. */
export function SelectorDeRol({ roles, error, actual, ...select }: Props) {
  const elegido = roles.find((r) => r.id === select.value);
  const ajeno = actual && !roles.some((r) => r.id === actual.id) ? actual : null;
  return (
    <Campo etiqueta="Rol" error={error} ayuda={elegido?.descripcion ?? undefined}>
      {(control) => (
        <Selector {...control} {...select}>
          {!actual && <option value="">Elige un rol</option>}
          {ajeno && (
            <option value={ajeno.id} disabled>
              {ajeno.nombre}
            </option>
          )}
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nombre}
            </option>
          ))}
        </Selector>
      )}
    </Campo>
  );
}
