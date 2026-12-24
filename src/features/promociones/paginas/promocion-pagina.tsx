import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import { useObtenerPromocion } from '@/api/generado/endpoints/promociones/promociones';
import { falloLaCarga } from '@/compartido/consulta';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BorrarPromocion } from '../componentes/borrar-promocion';
import { FormularioPromocion } from '../componentes/formulario-promocion';
import { VARIANTE_SITUACION } from '../textos';

/** PA-43 · Rutas /promociones/nueva y /promociones/{id} (promociones.gestionar, CU-40). */
export function PromocionPagina() {
  const { promocionId } = useParams();
  if (!promocionId) {
    return (
      <Pagina titulo="Nueva promoción">
        <FormularioPromocion promocion={null} />
      </Pagina>
    );
  }
  return <EditarPromocion key={promocionId} promocionId={promocionId} />;
}

function EditarPromocion({ promocionId }: { promocionId: string }) {
  // El PUT reemplaza todos los datos: se edita siempre sobre lo recién pedido, y volver a la pestaña no lo cambia.
  const promocion = useObtenerPromocion(promocionId, {
    query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });

  if (promocion.isPending) {
    return (
      <Pagina titulo="Promoción">
        <Skeleton className="h-128" />
      </Pagina>
    );
  }
  if (falloLaCarga(promocion)) {
    const noExiste = promocion.error instanceof ErrorApi && promocion.error.status === 404;
    return (
      <Pagina titulo="Promoción">
        {noExiste ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
          >
            <CircleAlert className="size-8" aria-hidden />
            <p>Esta promoción no existe.</p>
            <Button asChild variant="outline" className="text-foreground">
              <Link to="/promociones">Ver las promociones</Link>
            </Button>
          </div>
        ) : (
          <EstadoDeError error={promocion.error} onReintentar={() => void promocion.refetch()} />
        )}
      </Pagina>
    );
  }
  const p = promocion.data;
  return (
    <Pagina
      titulo={p.nombre}
      etiqueta={<Badge variant={VARIANTE_SITUACION[p.situacion]}>{p.situacion}</Badge>}
    >
      <FormularioPromocion promocion={p} />
      <BorrarPromocion promocion={p} />
    </Pagina>
  );
}

function Pagina({
  titulo,
  etiqueta,
  children,
}: {
  titulo: string;
  etiqueta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a las promociones">
          <Link to="/promociones">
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
