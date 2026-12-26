import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '@/api/error-api';
import { useObtenerProducto } from '@/api/generado/endpoints/productos/productos';
import type { ProductoDetalleDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { Permisos } from '@/compartido/permisos';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTienePermiso } from '@/features/auth';
import { FormularioProducto } from '../componentes/formulario-producto';
import { LocalesDelProducto } from '../componentes/locales-del-producto';
import { useCategorias } from '../consultas';

/** PA-29 · Rutas /carta/productos/nuevo y /carta/productos/{id} (carta.gestionar, CU-11); PA-30 al editar. */
export function ProductoPagina() {
  const { productoId } = useParams();
  if (!productoId) {
    return (
      <Pagina titulo="Nuevo producto">
        <ConCategorias producto={null} />
      </Pagina>
    );
  }
  return <EditarProducto key={productoId} productoId={productoId} />;
}

function EditarProducto({ productoId }: { productoId: string }) {
  // Como en Locales: el PUT envía todos los campos, así que se edita siempre sobre datos recién pedidos.
  const producto = useObtenerProducto(productoId, {
    query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false },
  });

  const armaRecetas = useTienePermiso(Permisos.InsumosGestionar);

  if (producto.isPending) {
    return (
      <Pagina titulo="Producto">
        <Skeleton className="h-128" />
      </Pagina>
    );
  }
  if (falloLaCarga(producto)) {
    const noExiste = producto.error instanceof ErrorApi && producto.error.status === 404;
    return (
      <Pagina titulo="Producto">
        {noExiste ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
          >
            <CircleAlert className="size-8" aria-hidden />
            <p>Este producto no existe.</p>
            <Button asChild variant="outline" className="text-foreground">
              <Link to="/carta">Ver la carta</Link>
            </Button>
          </div>
        ) : (
          <EstadoDeError error={producto.error} onReintentar={() => void producto.refetch()} />
        )}
      </Pagina>
    );
  }
  return (
    <Pagina titulo={producto.data.nombre}>
      <ConCategorias producto={producto.data} />
      {armaRecetas && <EnlaceReceta productoId={productoId} />}
      <LocalesDelProducto producto={producto.data} />
    </Pagina>
  );
}

/** PA-56: la receta vive en Inventario; desde aquí solo se llega a ella. */
function EnlaceReceta({ productoId }: { productoId: string }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-6">
      <div className="min-w-0">
        <h2 className="text-lg font-medium">Receta</h2>
        <p className="text-sm text-muted-foreground">
          Los insumos que gasta al venderse, para descontarlos del inventario.
        </p>
      </div>
      <Button asChild variant="outline">
        <Link to={`/carta/productos/${productoId}/receta`}>Ver la receta</Link>
      </Button>
    </section>
  );
}

/** El formulario necesita las categorías. RN-58: se ofrecen las activas y, al editar, la que el producto ya tiene. */
function ConCategorias({ producto }: { producto: ProductoDetalleDto | null }) {
  const categorias = useCategorias();
  if (categorias.isPending) return <Skeleton className="h-128" />;
  if (falloLaCarga(categorias)) {
    return (
      <EstadoDeError error={categorias.error} onReintentar={() => void categorias.refetch()} />
    );
  }
  const opciones = categorias.data.items
    .filter((c) => c.activa || c.id === producto?.categoriaId)
    .map((c) => ({ id: c.id, nombre: c.activa ? c.nombre : `${c.nombre} (inactiva)` }));

  if (opciones.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border bg-card p-6 text-center">
        <p className="text-muted-foreground">
          Un producto va dentro de una categoría y aún no hay ninguna activa.
        </p>
        <Button asChild>
          <Link to="/carta/categorias">Ir a Categorías</Link>
        </Button>
      </div>
    );
  }
  return <FormularioProducto producto={producto} categorias={opciones} />;
}

function Pagina({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a la carta">
          <Link to="/carta">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="min-w-0 text-2xl font-semibold break-words">{titulo}</h1>
      </header>
      {children}
    </main>
  );
}
