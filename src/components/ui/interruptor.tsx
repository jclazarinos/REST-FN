import { useId, type ComponentProps } from 'react';
import { cn } from '@/compartido/utils';

/**
 * Encendido o apagado, con su etiqueta y una ayuda. Es un checkbox nativo con role="switch": teclado, foco y formularios
 * (`form.register`) funcionan sin otra dependencia. Toda la fila es tocable (44 px o más) y el estado se lee también en
 * texto, no solo por el color (/diseno-ui).
 */
export function Interruptor({
  etiqueta,
  ayuda,
  className,
  ...input
}: { etiqueta: string; ayuda: string } & Omit<ComponentProps<'input'>, 'id' | 'type' | 'role'>) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={cn('flex min-h-14 cursor-pointer items-center gap-4 py-2', className)}
    >
      <span className="min-w-0 flex-1">
        <span id={`${id}-etiqueta`} className="block text-sm font-medium">
          {etiqueta}
        </span>
        <span id={`${id}-ayuda`} className="block text-sm text-muted-foreground">
          {ayuda}
        </span>
      </span>
      <span className="group relative flex shrink-0 items-center gap-2">
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-labelledby={`${id}-etiqueta`}
          aria-describedby={`${id}-ayuda`}
          className="peer absolute inset-0 size-full cursor-pointer opacity-0"
          {...input}
        />
        <span
          aria-hidden
          className="w-6 text-right text-sm text-muted-foreground group-has-checked:hidden"
        >
          No
        </span>
        <span aria-hidden className="hidden w-6 text-right text-sm group-has-checked:block">
          Sí
        </span>
        <span
          aria-hidden
          className="flex h-6 w-11 items-center rounded-full border border-muted-foreground bg-muted p-0.5 transition-colors peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50"
        >
          <span className="size-4.5 rounded-full bg-muted-foreground transition-transform group-has-checked:translate-x-5 group-has-checked:bg-primary-foreground" />
        </span>
      </span>
    </label>
  );
}
