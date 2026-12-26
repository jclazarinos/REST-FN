import { CircleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

/** RF-24 · Por qué no se puede abrir un pedido y qué hacer: quien opera caja la abre; los demás avisan. */
export function AvisoSinCaja({ operaCaja }: { operaCaja: boolean }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-advertencia bg-card px-3 py-2 text-sm"
    >
      <span className="flex items-center gap-2">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        No hay caja abierta: no se pueden abrir pedidos nuevos.{!operaCaja && ' Avisa a caja.'}
      </span>
      {operaCaja && (
        <Button asChild size="sm">
          <Link to="/caja">Abrir turno</Link>
        </Button>
      )}
    </div>
  );
}
