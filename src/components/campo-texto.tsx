import type { ComponentProps } from 'react';
import { Campo } from '@/components/campo';
import { Input } from '@/components/ui/input';

/** Un campo de texto con su etiqueta visible y su error debajo, enlazados para el lector de pantalla (/diseno-ui). */
export function CampoTexto({
  etiqueta,
  error,
  ...input
}: { etiqueta: string; error?: string } & Omit<ComponentProps<typeof Input>, 'id'>) {
  return (
    <Campo etiqueta={etiqueta} error={error}>
      {(control) => <Input autoComplete="off" {...control} {...input} />}
    </Campo>
  );
}
