import type { ReactNode } from 'react';

/** Algo que conviene saber antes de guardar, pero que no lo impide. */
export function Aviso({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-lg border border-advertencia bg-card px-3 py-2 text-sm">
      {children}
    </p>
  );
}
