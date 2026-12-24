import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  pagina: number;
  /** Cuántas filas hay en total (no páginas). */
  total: number;
  tamano: number;
  onIr: (pagina: number) => void;
}

/** Anterior y Siguiente de un listado paginado en el servidor. Con una sola página no aparece. */
export function Paginas({ pagina, total, tamano, onIr }: Props) {
  const paginas = Math.max(1, Math.ceil(total / tamano));
  if (paginas === 1 && pagina === 1) return null;
  return (
    <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
      <Button variant="outline" disabled={pagina <= 1} onClick={() => onIr(pagina - 1)}>
        <ChevronLeft aria-hidden />
        Anterior
      </Button>
      <span className="text-sm text-muted-foreground">
        Página {pagina} de {paginas}
      </span>
      <Button variant="outline" disabled={pagina >= paginas} onClick={() => onIr(pagina + 1)}>
        Siguiente
        <ChevronRight aria-hidden />
      </Button>
    </nav>
  );
}
