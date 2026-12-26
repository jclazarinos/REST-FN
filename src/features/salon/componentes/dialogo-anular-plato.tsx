import { useId, useState } from 'react';
import { postApiPedidosIdDetallesDetalleIdCancelarBodyMotivoMax as MOTIVO_MAXIMO } from '@/api/generado/zod/pedidos/pedidos.zod';
import type { PedidoDetalleDto } from '@/api/generado/modelos';
import { FiltroOpciones } from '@/components/filtro-opciones';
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

interface Props {
  /** null: cerrado. */
  detalle: PedidoDetalleDto | null;
  pendiente: boolean;
  onCerrar: () => void;
  onAnular: (motivo: string, preparado: boolean) => void;
}

/**
 * PA-62 y RN-161 · Anular un plato enviado: motivo y si ya se preparó. No hay respuesta por defecto: de ella depende que los
 * insumos vuelvan al stock o se cuenten como merma, y un toque de más no debe decidirlo.
 */
export function DialogoAnularPlato(props: Props) {
  // Montado solo mientras está abierto: empieza vacío cada vez.
  return (
    <AlertDialog
      open={props.detalle !== null}
      onOpenChange={(abierto) => !abierto && props.onCerrar()}
    >
      {props.detalle && <Contenido {...props} detalle={props.detalle} />}
    </AlertDialog>
  );
}

function Contenido({ detalle, pendiente, onAnular }: Props & { detalle: PedidoDetalleDto }) {
  const [motivo, setMotivo] = useState('');
  const [preparado, setPreparado] = useState<'' | 'si' | 'no'>('');
  const idMotivo = useId();

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          ¿Anular {detalle.cantidad} × {detalle.producto}?
        </AlertDialogTitle>
        <AlertDialogDescription>
          Se descuenta de la cuenta. No se puede deshacer.
        </AlertDialogDescription>
      </AlertDialogHeader>

      <div className="space-y-2">
        <p className="text-sm font-medium">¿Cocina ya lo preparó?</p>
        <FiltroOpciones
          etiqueta="¿Cocina ya lo preparó?"
          opciones={[
            { valor: 'si', texto: 'Sí, va a merma' },
            { valor: 'no', texto: 'No, vuelve al stock' },
          ]}
          valor={preparado}
          onCambiar={setPreparado}
        />
      </div>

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
          Obligatorio: queda registrado en el pedido y en el inventario.
        </p>
      </div>

      <AlertDialogFooter>
        <AlertDialogCancel disabled={pendiente}>Volver</AlertDialogCancel>
        <Button
          variant="destructive"
          disabled={pendiente || !motivo.trim() || preparado === ''}
          onClick={() => onAnular(motivo.trim(), preparado === 'si')}
        >
          {pendiente ? 'Anulando…' : 'Anular plato'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
