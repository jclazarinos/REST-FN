import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * RF-13 · Lo que se imprime en el ticket de 80 mm. Se monta fuera de la app (portal en <body>): en pantalla no se ve, y
 * al imprimir es lo único que sale (estilos @media print de src/index.css). Monta solo un ticket a la vez; se imprime con
 * imprimir() de @/compartido/impresion.
 */
export function ZonaDeImpresion({ children }: { children: ReactNode }) {
  return createPortal(
    <div className="zona-impresion" data-testid="zona-impresion">
      {children}
    </div>,
    document.body,
  );
}
