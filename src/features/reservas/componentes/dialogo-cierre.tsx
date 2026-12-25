import { useId, useRef, useState } from 'react';
import {
  usePostApiReservasIdCancelar,
  usePostApiReservasIdNoAsistio,
} from '@/api/generado/endpoints/reservas/reservas';
import type { ReservaDto } from '@/api/generado/modelos';
import { postApiReservasIdCancelarBodyMotivoMax as MOTIVO_MAXIMO } from '@/api/generado/zod/reservas/reservas.zod';
import { mensajeDeError } from '@/compartido/errores';
import { formatearDia, formatearHora } from '@/compartido/formato';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useInvalidarReservas } from '../consultas';

const META = { meta: { errorEnPantalla: true } };

interface Props {
  tipo: 'cancelar' | 'no-asistio';
  reserva: ReservaDto;
  onCerrar: () => void;
  onHecho: (mensaje: string) => void;
}

/** PA-46 · Cancelar o "No asistió" (CU-55). Los dos son finales (RN-109) y liberan la mesa: por eso se confirman. */
export function DialogoCierre({ tipo, reserva: r, onCerrar, onHecho }: Props) {
  const id = useId();
  const invalidar = useInvalidarReservas();
  const cancelar = usePostApiReservasIdCancelar({ mutation: META });
  const noAsistio = usePostApiReservasIdNoAsistio({ mutation: META });
  const enviando = useRef(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const guardando = cancelar.isPending || noAsistio.isPending;

  function confirmar() {
    if (enviando.current) return;
    enviando.current = true;
    setError(null);
    const opciones = {
      onSuccess: () =>
        onHecho(
          tipo === 'cancelar' ? 'Reserva cancelada.' : `Se anotó que ${r.cliente} no asistió.`,
        ),
      onError: (e: unknown) => {
        enviando.current = false;
        setError(mensajeDeError(e));
      },
      onSettled: invalidar, // también si falla: quizá otra persona ya la cerró
    };
    if (tipo === 'cancelar') {
      cancelar.mutate({ id: r.id, data: { motivo: motivo.trim() || null } }, opciones);
    } else {
      noAsistio.mutate({ id: r.id }, opciones);
    }
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {tipo === 'cancelar'
              ? `¿Cancelar la reserva de ${r.cliente}?`
              : `¿${r.cliente} no asistió?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            Es la del {formatearDia(r.fecha)} a las {formatearHora(r.inicio)}. Su mesa queda libre y
            la reserva ya no se podrá cambiar.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {tipo === 'cancelar' && (
          <div className="space-y-2">
            <Label htmlFor={id}>Motivo (opcional)</Label>
            <Input
              id={id}
              autoComplete="off"
              maxLength={MOTIVO_MAXIMO}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </div>
        )}
        <ErrorDeFormulario mensaje={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={guardando}>Volver</AlertDialogCancel>
          <Button variant="destructive" disabled={guardando} onClick={confirmar}>
            {guardando ? 'Guardando…' : tipo === 'cancelar' ? 'Cancelar reserva' : 'No asistió'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
