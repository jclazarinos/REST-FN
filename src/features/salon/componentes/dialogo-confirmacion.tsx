import { useId, useState, type ReactNode } from 'react';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export const MOTIVO_MAXIMO = 200;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  /** Nombra el objeto: "¿Cancelar el pedido n.º 12?". */
  titulo: string;
  descripcion: ReactNode;
  /** El verbo: "Cancelar pedido", nunca "Aceptar". */
  accion: string;
  accionEnCurso: string;
  destructiva?: boolean;
  pendiente: boolean;
  /** Pide un motivo obligatorio (RN-30, RN-71) y lo entrega a onConfirmar. */
  conMotivo?: boolean;
  onConfirmar: (motivo?: string) => void;
}

/**
 * Confirmación de una acción del pedido (/diseno-ui). El botón no cierra solo: espera la respuesta (`pendiente`); quien
 * lo usa cierra al terminar, con éxito o con error (el error va al aviso de la comanda).
 */
export function DialogoConfirmacion(props: Props) {
  // Montado solo mientras está abierto: el motivo empieza vacío cada vez.
  return (
    <AlertDialog open={props.abierto} onOpenChange={(abierto) => !abierto && props.onCerrar()}>
      {props.abierto && <Contenido {...props} />}
    </AlertDialog>
  );
}

function Contenido({
  titulo,
  descripcion,
  accion,
  accionEnCurso,
  destructiva = false,
  pendiente,
  conMotivo = false,
  onConfirmar,
}: Props) {
  const [motivo, setMotivo] = useState('');
  const idMotivo = useId();
  const falta = conMotivo && !motivo.trim();

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{titulo}</AlertDialogTitle>
        <AlertDialogDescription>{descripcion}</AlertDialogDescription>
      </AlertDialogHeader>

      {conMotivo && (
        <div className="space-y-2">
          <Label htmlFor={idMotivo}>Motivo</Label>
          <Textarea
            id={idMotivo}
            value={motivo}
            maxLength={MOTIVO_MAXIMO}
            onChange={(e) => setMotivo(e.target.value)}
            aria-describedby={`${idMotivo}-ayuda`}
          />
          <p id={`${idMotivo}-ayuda`} className="text-sm text-muted-foreground">
            Obligatorio: queda registrado en el pedido.
          </p>
        </div>
      )}

      <AlertDialogFooter>
        <AlertDialogCancel disabled={pendiente}>Volver</AlertDialogCancel>
        <Button
          variant={destructiva ? 'destructive' : 'default'}
          disabled={pendiente || falta}
          onClick={() => onConfirmar(conMotivo ? motivo.trim() : undefined)}
        >
          {pendiente ? accionEnCurso : accion}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
