import { useEffect } from 'react';
import { useBlocker } from 'react-router';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

interface Props {
  /** Hay algo que se perdería (lo pintado): activa el aviso del navegador al cerrar o recargar la pestaña. */
  hay: boolean;
  /**
   * Lo mismo, consultado EN EL MOMENTO de navegar (una referencia, no el estado): la navegación que sigue a un envío
   * exitoso ocurre antes de volver a pintar y no debe bloquearse.
   */
  hayAhora: () => boolean;
  titulo: string;
  /** El verbo de salir igual: "Salir sin enviar". */
  accion: string;
}

/** RF-07 · Salir de una pantalla con datos sin enviar pide confirmación. */
export function AvisoAlSalir({ hay, hayAhora, titulo, accion }: Props) {
  const bloqueo = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hayAhora() && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!hay) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [hay]);

  return (
    <AlertDialog open={bloqueo.state === 'blocked'}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>Si sales ahora, se pierden.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => bloqueo.reset?.()}>Seguir aquí</AlertDialogCancel>
          <Button variant="destructive" onClick={() => bloqueo.proceed?.()}>
            {accion}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
