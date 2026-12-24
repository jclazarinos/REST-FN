import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';

interface Volver {
  a: string;
  texto: string;
}

/** El marco de un detalle (PA-39 y PA-41): volver a su lista, título y etiqueta de estado. */
export function PaginaDeDetalle({
  titulo,
  volver,
  etiqueta,
  children,
}: {
  titulo: string;
  volver: Volver;
  etiqueta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label={volver.texto}>
          <Link to={volver.a}>
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 text-2xl font-semibold break-words">{titulo}</h1>
        {etiqueta}
      </header>
      {children}
    </main>
  );
}

/** Un 404 no se arregla reintentando: lo dice y lleva a la lista. Lo demás, el estado de error de siempre. */
export function ErrorDeDetalle({
  error,
  noExiste,
  volver,
  onReintentar,
}: {
  error: unknown;
  noExiste: string;
  volver: Volver;
  onReintentar: () => void;
}) {
  if (!(error instanceof ErrorApi && error.status === 404)) {
    return <EstadoDeError error={error} onReintentar={onReintentar} />;
  }
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
    >
      <CircleAlert className="size-8" aria-hidden />
      <p>{noExiste}</p>
      <Button asChild variant="outline" className="text-foreground">
        <Link to={volver.a}>{volver.texto}</Link>
      </Button>
    </div>
  );
}
