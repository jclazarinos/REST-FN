import type { ComponentProps } from 'react';
import { cn } from '@/compartido/utils';
import { Input } from './input';

/** Campo de monto (RF-11, /diseno-ui): prefijo S/, teclado decimal en tablet y cifras tabulares. */
function CampoSoles({ className, ...props }: ComponentProps<'input'>) {
  return (
    <div className="relative">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
      >
        S/
      </span>
      <Input
        inputMode="decimal"
        autoComplete="off"
        className={cn('pl-9 tabular-nums', className)}
        {...props}
      />
    </div>
  );
}

export { CampoSoles };
