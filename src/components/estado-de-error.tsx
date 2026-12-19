import { CircleAlert } from 'lucide-react';
import { ErrorApi } from '@/api/error-api';
import { mensajeDeError } from '@/compartido/errores';
import { Button } from '@/components/ui/button';

interface Props {
  error: unknown;
  onReintentar: () => void;
}

/**
 * Estado "Error" de una pantalla con datos (/diseno-ui, sección 5): el mensaje de RF-04 y "Reintentar". Un 403 dice
 * "sin permiso" y no ofrece reintentar (no cambiaría); un 401 no muestra nada (la sesión ya se cerró).
 */
export function EstadoDeError({ error, onReintentar }: Props) {
  const sinPermiso = error instanceof ErrorApi && error.status === 403;
  const mensaje = mensajeDeError(error, {
    porCodigo: { 403: 'No tienes permiso para ver esta sección.' },
    generico: 'No se pudieron cargar los datos. Inténtalo de nuevo.',
  });
  if (!mensaje) return null;

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-lg border border-destructive bg-card p-6 text-center text-destructive"
    >
      <CircleAlert className="size-8" aria-hidden />
      <p>{mensaje}</p>
      {!sinPermiso && (
        <Button variant="outline" className="text-foreground" onClick={onReintentar}>
          Reintentar
        </Button>
      )}
    </div>
  );
}
