import { useId, type ReactNode } from 'react';
import { Label } from '@/components/ui/label';

interface Props {
  etiqueta: string;
  error?: string;
  ayuda?: string;
  /** Dibuja el control con estos atributos, que lo enlazan a su etiqueta, su ayuda y su error. */
  children: (control: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}

/** Etiqueta visible, control, ayuda y error, enlazados para el lector de pantalla (/diseno-ui). */
export function Campo({ etiqueta, error, ayuda, children }: Props) {
  const id = useId();
  const descripcion = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': descripcion || undefined })}
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-sm text-muted-foreground">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
