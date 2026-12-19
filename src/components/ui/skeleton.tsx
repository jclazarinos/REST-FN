import type { ComponentProps } from 'react';
import { cn } from '@/compartido/utils';

/** Forma del contenido mientras carga (/diseno-ui: nunca un spinner a pantalla completa). */
function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn('rounded-md bg-muted motion-safe:animate-pulse', className)}
      {...props}
    />
  );
}

export { Skeleton };
