import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import { useObtenerCliente } from '@/api/generado/endpoints/clientes/clientes';
import { falloLaCarga } from '@/compartido/consulta';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AnonimizarCliente } from '../componentes/anonimizar-cliente';
import { FormularioCliente } from '../componentes/formulario-cliente';

/** PA-45 · Rutas /clientes/nuevo y /clientes/{id} (clientes.gestionar, CU-39 y CU-52). */
export function ClientePagina() {
  const { clienteId } = useParams();
  if (!clienteId) {
    return (
      <Pagina titulo="Nuevo cliente">
        <FormularioCliente cliente={null} />
      </Pagina>
    );
  }
  return <EditarCliente key={clienteId} clienteId={clienteId} />;
}

function EditarCliente({ clienteId }: { clienteId: string }) {
  // El PUT reemplaza la ficha: se edita siempre sobre lo recién pedido, y volver a la pestaña no lo cambia.
  const cliente = useObtenerCliente(clienteId, {
    query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });

  if (cliente.isPending) {
    return (
      <Pagina titulo="Cliente">
        <Skeleton className="h-128" />
      </Pagina>
    );
  }
  if (falloLaCarga(cliente)) {
    const noExiste = cliente.error instanceof ErrorApi && cliente.error.status === 404;
    return (
      <Pagina titulo="Cliente">
        {noExiste ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
          >
            <CircleAlert className="size-8" aria-hidden />
            <p>Este cliente no existe.</p>
            <Button asChild variant="outline" className="text-foreground">
              <Link to="/clientes">Ver los clientes</Link>
            </Button>
          </div>
        ) : (
          <EstadoDeError error={cliente.error} onReintentar={() => void cliente.refetch()} />
        )}
      </Pagina>
    );
  }
  const c = cliente.data;
  if (c.anonimizado) {
    return (
      <Pagina titulo={c.nombres} etiqueta={<Badge variant="outline">Anonimizado</Badge>}>
        <p className="rounded-lg border bg-card p-6 text-muted-foreground">
          Esta ficha ya no tiene datos personales y no se puede editar. Se conserva para que los
          pedidos y las reservas que la usaron sigan cuadrando.
        </p>
      </Pagina>
    );
  }
  return (
    <Pagina titulo={c.nombres}>
      <FormularioCliente cliente={c} />
      <AnonimizarCliente cliente={c} />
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
        <Button asChild variant="ghost" size="icon" aria-label="Volver a los clientes">
          <Link to="/clientes">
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
