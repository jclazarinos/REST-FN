import type { ReactNode } from 'react';
import { mensajeDeError } from '@/compartido/errores';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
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
  titulo: string;
  descripcion: ReactNode;
  /** El verbo: "Quitar del local", nunca "Aceptar". */
  accion: string;
  pendiente: boolean;
  /** Lo que rechazó el backend: el motivo se lee aquí mismo (RN-126, RN-139). */
  error: unknown;
  onConfirmar: () => void;
  onCerrar: () => void;
}

/** Confirmación de una acción sobre una persona. No se cierra sola: espera la respuesta y, si falla, muestra por qué. */
export function Confirmacion({
  titulo,
  descripcion,
  accion,
  pendiente,
  error,
  onConfirmar,
  onCerrar,
}: Props) {
  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !pendiente && onCerrar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descripcion}</AlertDialogDescription>
        </AlertDialogHeader>
        <ErrorDeFormulario mensaje={error ? (mensajeDeError(error) ?? undefined) : undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pendiente}>Volver</AlertDialogCancel>
          <Button variant="destructive" disabled={pendiente} onClick={onConfirmar}>
            {pendiente ? 'Guardando…' : accion}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
