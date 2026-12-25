import { useState } from 'react';
import type { ProductoDetalleDto, ProductoSedeDto } from '@/api/generado/modelos';
import { formatearSoles } from '@/compartido/formato';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/features/auth';
import { DialogoPublicar } from './dialogo-publicar';
import { DialogoRetirar } from './dialogo-retirar';

interface Fila {
  localId: string;
  local: string;
  /** undefined: no está publicado allí (RN-20). */
  oferta: ProductoSedeDto | undefined;
}

/**
 * PA-30 · En qué locales se ofrece el producto y a qué precio (CU-12). Las filas son los locales de la sesión más
 * aquellos donde ya está publicado, aunque la sesión no los alcance.
 */
export function LocalesDelProducto({ producto }: { producto: ProductoDetalleDto }) {
  const disponibles = useSesion()?.localesDisponibles ?? [];
  const [abierto, setAbierto] = useState<{ que: 'publicar' | 'retirar'; fila: Fila } | null>(null);
  const cerrar = () => setAbierto(null);

  const filas: Fila[] = [
    ...producto.sedes.map((s) => ({ localId: s.localId, local: s.local, oferta: s })),
    ...disponibles
      .filter((l) => !producto.sedes.some((s) => s.localId === l.id))
      .map((l) => ({ localId: l.id, local: l.nombre, oferta: undefined })),
  ].sort((a, b) => a.local.localeCompare(b.local, 'es'));

  return (
    <section aria-labelledby="locales-titulo" className="space-y-4 rounded-lg border bg-card p-6">
      <div>
        <h2 id="locales-titulo" className="text-lg font-medium">
          Locales y precios
        </h2>
        <p className="text-sm text-muted-foreground">
          {producto.activo
            ? 'Cada local tiene su propio precio.'
            : 'El producto está inactivo: actívalo para publicarlo o cambiar su precio.'}
        </p>
      </div>
      <ul className="divide-y border-y">
        {filas.map((f) => (
          <li key={f.localId} className="flex min-h-16 flex-wrap items-center gap-3 py-3">
            <span className="min-w-40 flex-1">
              <span className="block text-sm font-medium">{f.local}</span>{' '}
              <span className="block text-sm text-muted-foreground">
                {f.oferta ? formatearSoles(f.oferta.precio) : 'Sin publicar'}
              </span>
            </span>{' '}
            {f.oferta && !f.oferta.visible && <Badge variant="advertencia">Oculto</Badge>}{' '}
            <span className="flex gap-2">
              {producto.activo && (
                <Button
                  variant="outline"
                  aria-label={f.oferta ? `Cambiar en ${f.local}` : `Publicar en ${f.local}`}
                  onClick={() => setAbierto({ que: 'publicar', fila: f })}
                >
                  {f.oferta ? 'Cambiar' : 'Publicar'}
                </Button>
              )}
              {f.oferta && (
                <Button
                  variant="outline"
                  aria-label={`Retirar de ${f.local}`}
                  onClick={() => setAbierto({ que: 'retirar', fila: f })}
                >
                  Retirar
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>

      {abierto?.que === 'publicar' && (
        <DialogoPublicar
          producto={producto}
          localId={abierto.fila.localId}
          local={abierto.fila.local}
          oferta={producto.sedes.find((s) => s.localId === abierto.fila.localId)}
          onCerrar={cerrar}
        />
      )}
      {abierto?.que === 'retirar' && (
        <DialogoRetirar
          producto={producto}
          localId={abierto.fila.localId}
          local={abierto.fila.local}
          onCerrar={cerrar}
        />
      )}
    </section>
  );
}
