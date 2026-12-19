import { Minus, Plus, Trash2 } from 'lucide-react';
import { formatearSoles } from '@/compartido/formato';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CANTIDAD_MAXIMA, NOTA_MAXIMA, type Borrador } from '../borrador';

interface Props {
  borrador: Borrador;
  /** Productos que la carta (recargada) marca agotados: avisan antes de reenviar (RN-24). */
  agotados: ReadonlySet<string>;
  deshabilitado: boolean;
}

/** RF-07: los platos elegidos y aún no enviados, con cantidad − / +, nota por plato y quitar. */
export function PorEnviar({ borrador, agotados, deshabilitado }: Props) {
  return (
    <section aria-labelledby="por-enviar" className="space-y-2">
      <h2 id="por-enviar" className="text-lg font-medium">
        Por enviar
      </h2>
      {borrador.platos.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Toca un plato de la carta para agregarlo.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {borrador.platos.map((p) => (
            <li key={p.clave} aria-label={`Por enviar: ${p.nombre}`} className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.nombre}</p>
                  {agotados.has(p.productoId) && <Badge variant="destructive">Agotado</Badge>}
                </div>
                <span className="shrink-0 tabular-nums">
                  {formatearSoles(p.precio * p.cantidad)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={`Uno menos de ${p.nombre}`}
                  disabled={deshabilitado || p.cantidad <= 1}
                  onClick={() => borrador.cambiarCantidad(p.clave, p.cantidad - 1)}
                >
                  <Minus aria-hidden />
                </Button>
                <span
                  className="w-8 text-center tabular-nums"
                  aria-label={`Cantidad de ${p.nombre}`}
                >
                  {p.cantidad}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={`Uno más de ${p.nombre}`}
                  disabled={deshabilitado || p.cantidad >= CANTIDAD_MAXIMA}
                  onClick={() => borrador.cambiarCantidad(p.clave, p.cantidad + 1)}
                >
                  <Plus aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto text-destructive"
                  aria-label={`Quitar ${p.nombre} de por enviar`}
                  disabled={deshabilitado}
                  onClick={() => borrador.quitar(p.clave)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor={`nota-${p.clave}`} className="shrink-0 text-muted-foreground">
                  Nota
                </Label>
                <Input
                  id={`nota-${p.clave}`}
                  value={p.nota}
                  maxLength={NOTA_MAXIMA}
                  placeholder="Sin cebolla, término medio…"
                  disabled={deshabilitado}
                  aria-label={`Nota para ${p.nombre}`}
                  onChange={(e) => borrador.cambiarNota(p.clave, e.target.value)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
