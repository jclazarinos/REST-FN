import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { CategoriaDto } from '@/api/generado/modelos';
import { postApiCategoriasBodyOrdenMax } from '@/api/generado/zod/categorias/categorias.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DialogoBorrarCategoria } from '../componentes/dialogo-borrar-categoria';
import { DialogoCategoria } from '../componentes/dialogo-categoria';
import { useCategorias } from '../consultas';

type Abierto = { que: 'nueva' } | { que: 'editar' | 'borrar'; categoria: CategoriaDto };

/** PA-31 · Ruta /carta/categorias (carta.gestionar). Las categorías en el orden de la carta (CU-10). */
export function CategoriasPagina() {
  const categorias = useCategorias();
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const cerrar = () => setAbierto(null);
  const ultima = Math.max(-1, ...(categorias.data?.items.map((c) => c.orden) ?? []));

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a la carta">
          <Link to="/carta">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="flex-1 text-2xl font-semibold">Categorías</h1>
        <Button disabled={!categorias.data} onClick={() => setAbierto({ que: 'nueva' })}>
          <Plus aria-hidden />
          Nueva categoría
        </Button>
      </header>

      {categorias.isPending ? (
        <div className="grid gap-3" aria-label="Cargando categorías" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-18" />
          ))}
        </div>
      ) : falloLaCarga(categorias) ? (
        <EstadoDeError error={categorias.error} onReintentar={() => void categorias.refetch()} />
      ) : categorias.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          Aún no hay categorías. Crea la primera para poder agregar productos.
        </p>
      ) : (
        <ol aria-label="Categorías" className="grid gap-3">
          {categorias.data.items.map((c) => (
            <li
              key={c.id}
              className="flex min-h-18 items-center gap-4 rounded-lg border bg-card p-4"
            >
              <span className="w-10 shrink-0 text-center text-sm text-muted-foreground tabular-nums">
                <span className="sr-only">Posición </span>
                {c.orden}
              </span>{' '}
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{c.nombre}</span>{' '}
                {c.descripcion && (
                  <span className="block text-sm text-muted-foreground">{c.descripcion}</span>
                )}
              </span>{' '}
              {!c.activa && <Badge variant="destructive">Inactiva</Badge>}
              <span className="flex shrink-0 gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Editar ${c.nombre}`}
                  onClick={() => setAbierto({ que: 'editar', categoria: c })}
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Borrar ${c.nombre}`}
                  onClick={() => setAbierto({ que: 'borrar', categoria: c })}
                >
                  <Trash2 aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ol>
      )}

      {abierto?.que === 'nueva' && (
        <DialogoCategoria
          categoria={null}
          posicionSugerida={Math.min(ultima + 1, postApiCategoriasBodyOrdenMax)}
          onCerrar={cerrar}
        />
      )}
      {abierto?.que === 'editar' && (
        <DialogoCategoria
          categoria={abierto.categoria}
          posicionSugerida={abierto.categoria.orden}
          onCerrar={cerrar}
        />
      )}
      {abierto?.que === 'borrar' && (
        <DialogoBorrarCategoria categoria={abierto.categoria} onCerrar={cerrar} />
      )}
    </main>
  );
}
