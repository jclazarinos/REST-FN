import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export function Cargando() {
  return (
    <div role="status" aria-label="Cargando el reporte" className="space-y-3">
      <Skeleton className="h-24" />
      <Skeleton className="h-64" />
    </div>
  );
}

export function SinVentas() {
  return (
    <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
      No hay ventas en esas fechas.
    </p>
  );
}

/** Qué cuenta la cifra que se ve: sin esto, una diferencia con la caja parece dinero perdido. */
export function Nota({ children }: { children: ReactNode }) {
  return (
    <p role="note" className="text-sm text-muted-foreground">
      {children}
    </p>
  );
}
