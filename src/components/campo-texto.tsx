import { useId, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Un campo de texto con su etiqueta visible y su error debajo, enlazados para el lector de pantalla (/diseno-ui). */
export function CampoTexto({
  etiqueta,
  error,
  ...input
}: { etiqueta: string; error?: string } & Omit<ComponentProps<typeof Input>, 'id'>) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input
        id={id}
        autoComplete="off"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        {...input}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
