import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

/** El armazón de las pantallas que cuelgan de otra: título y flecha para volver. */
export function Pagina({
  titulo,
  volverA,
  volver,
  children,
}: {
  titulo: string;
  volverA: string;
  /** A dónde lleva la flecha: "Volver al inventario". */
  volver: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label={volver}>
          <Link to={volverA}>
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 text-2xl font-semibold break-words">{titulo}</h1>
      </header>
      {children}
    </main>
  );
}
