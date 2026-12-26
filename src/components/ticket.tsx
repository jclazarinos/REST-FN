import type { ReactNode } from 'react';

/** Piezas del ticket de 80 mm (RF-13): filas a dos columnas y separadores de guiones, negro sobre blanco. */
export function FilaTicket({
  izquierda,
  derecha,
  fuerte = false,
}: {
  izquierda: ReactNode;
  derecha?: ReactNode;
  fuerte?: boolean;
}) {
  return (
    <p className={fuerte ? 'flex justify-between gap-2 font-bold' : 'flex justify-between gap-2'}>
      <span>{izquierda}</span>
      {derecha !== undefined && <span className="shrink-0 text-right">{derecha}</span>}
    </p>
  );
}

export function SeparadorTicket() {
  return <hr className="my-1 border-0 border-t border-dashed border-current" />;
}

export function CentroTicket({
  children,
  fuerte = false,
}: {
  children: ReactNode;
  fuerte?: boolean;
}) {
  return <p className={fuerte ? 'text-center font-bold' : 'text-center'}>{children}</p>;
}
