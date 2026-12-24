import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import { useObtenerLocal } from '@/api/generado/endpoints/locales/locales';
import { falloLaCarga } from '@/compartido/consulta';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FormularioLocal } from '../componentes/formulario-local';
import { SeriesDelLocal } from '../componentes/series-del-local';

/** PA-26 · Rutas /administracion/locales/nuevo y /administracion/locales/{id} (locales.gestionar, CU-06); PA-27 al editar. */
export function LocalPagina() {
  const { localId } = useParams();
  if (!localId) {
    return (
      <Pagina titulo="Nuevo local">
        <FormularioLocal local={null} />
      </Pagina>
    );
  }
  return <EditarLocal key={localId} localId={localId} />;
}

function EditarLocal({ localId }: { localId: string }) {
  // El PUT envía TODOS los campos: editar sobre una copia vieja desharía lo que otro dueño guardó. gcTime 0: nada queda
  // en caché al salir y abrir siempre pide; al volver a la pestaña no se recarga, para no cambiar datos bajo el formulario.
  const local = useObtenerLocal(localId, {
    query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });

  if (local.isPending) {
    return (
      <Pagina titulo="Local">
        <Skeleton className="h-128" />
      </Pagina>
    );
  }
  if (falloLaCarga(local)) {
    const noExiste = local.error instanceof ErrorApi && local.error.status === 404;
    return (
      <Pagina titulo="Local">
        {noExiste ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
          >
            <CircleAlert className="size-8" aria-hidden />
            <p>Este local no existe.</p>
            <Button asChild variant="outline" className="text-foreground">
              <Link to="/administracion/locales">Ver los locales</Link>
            </Button>
          </div>
        ) : (
          <EstadoDeError error={local.error} onReintentar={() => void local.refetch()} />
        )}
      </Pagina>
    );
  }
  return (
    <Pagina titulo={local.data.nombre}>
      <FormularioLocal local={local.data} />
      <SeriesDelLocal localId={localId} />
    </Pagina>
  );
}

function Pagina({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Locales">
          <Link to="/administracion/locales">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="min-w-0 text-2xl font-semibold break-words">{titulo}</h1>
      </header>
      {children}
    </main>
  );
}
