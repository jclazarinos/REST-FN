import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useRef, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { usePostApiPedidosPedidoIdPagos } from '@/api/generado/endpoints/cobros/cobros';
import { MetodoPago, type CuentasDelPedidoDto } from '@/api/generado/modelos';
import { formatearSoles } from '@/compartido/formato';
import { aCentimos, esquemaMonto, leerMonto, restar } from '@/compartido/montos';
import { cn } from '@/compartido/utils';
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
import { CampoSoles } from '@/components/ui/campo-soles';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { METODOS } from '../estados';

/** La cuenta a cobrar. `numero` null = pedido sin dividir y sin pagos: el backend crea la cuenta única (RN-39). */
export interface CuentaACobrar {
  numero: number | null;
  nombre: string;
  saldo: number;
}

interface Props {
  pedidoId: string;
  cuenta: CuentaACobrar | null;
  onCerrar: () => void;
  onPagado: (cuentas: CuentasDelPedidoDto, numero: number | null) => void;
  onError: (error: unknown) => void;
}

/**
 * PA-10 · Cobrar una cuenta (CU-32). Pagos mixtos = varios pagos parciales. En efectivo, "Recibido" calcula el vuelto en
 * pantalla: al backend va el monto, nunca más que el saldo (RN-82). RF-12: un solo envío por pago.
 */
export function DialogoPago({ pedidoId, cuenta, onCerrar, onPagado, onError }: Props) {
  return (
    <AlertDialog open={!!cuenta} onOpenChange={(abierto) => !abierto && onCerrar()}>
      {cuenta && (
        <FormularioPago
          pedidoId={pedidoId}
          cuenta={cuenta}
          onCerrar={onCerrar}
          onPagado={onPagado}
          onError={onError}
        />
      )}
    </AlertDialog>
  );
}

function esquemaPago(saldo: number) {
  return z
    .object({
      metodo: z.enum(MetodoPago),
      monto: esquemaMonto({ minimo: 0.01 }).refine(
        (m) => aCentimos(m) <= aCentimos(saldo),
        `No puede superar el saldo (${formatearSoles(saldo)}).`,
      ),
      recibido: z.string().trim(),
      referencia: z.string().trim().max(100, 'Hasta 100 caracteres.'),
    })
    .superRefine((v, ctx) => {
      if (v.metodo !== 'Efectivo' || !v.recibido) return;
      const recibido = leerMonto(v.recibido);
      if (recibido === null) {
        ctx.addIssue({
          code: 'custom',
          path: ['recibido'],
          message: 'Escribe un monto válido, con hasta 2 decimales.',
        });
      } else if (aCentimos(recibido) < aCentimos(v.monto)) {
        ctx.addIssue({
          code: 'custom',
          path: ['recibido'],
          message: 'Lo recibido no alcanza para el monto.',
        });
      }
    });
}

function FormularioPago({
  pedidoId,
  cuenta,
  onPagado,
  onError,
}: Props & { cuenta: CuentaACobrar }) {
  const esquema = useMemo(() => esquemaPago(cuenta.saldo), [cuenta.saldo]);
  const form = useForm<z.input<typeof esquema>, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: {
      metodo: 'Efectivo',
      monto: cuenta.saldo.toFixed(2),
      recibido: '',
      referencia: '',
    },
  });
  const pagar = usePostApiPedidosPedidoIdPagos({ mutation: { meta: { errorEnPantalla: true } } });
  const enviando = useRef(false); // RF-12: un doble toque pasa dos veces la validación (asíncrona); solo envía uno
  const { errors } = form.formState;
  const [metodo, recibido, monto] = useWatch({
    control: form.control,
    name: ['metodo', 'recibido', 'monto'],
  });
  const vuelto = calcularVuelto(recibido, monto);

  function registrar(pago: z.output<typeof esquema>) {
    if (enviando.current) return;
    enviando.current = true;
    pagar.mutate(
      {
        pedidoId,
        data: {
          cuenta: cuenta.numero,
          metodo: pago.metodo,
          monto: pago.monto,
          referencia: pago.metodo === 'Efectivo' ? null : pago.referencia || null,
        },
      },
      {
        onSuccess: (cuentas) => onPagado(cuentas, cuenta.numero),
        onError,
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Cobrar {cuenta.nombre}</AlertDialogTitle>
        <AlertDialogDescription>Saldo: {formatearSoles(cuenta.saldo)}</AlertDialogDescription>
      </AlertDialogHeader>
      <form
        id="form-pago"
        onSubmit={(e) => void form.handleSubmit(registrar)(e)}
        noValidate
        className="space-y-4"
      >
        <div role="radiogroup" aria-label="Método de pago" className="grid grid-cols-3 gap-2">
          {METODOS.map((m) => (
            <button
              key={m.metodo}
              type="button"
              role="radio"
              aria-checked={metodo === m.metodo}
              onClick={() => form.setValue('metodo', m.metodo)}
              className={cn(
                'h-12 rounded-md border bg-card text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                metodo === m.metodo
                  ? 'border-secondary bg-secondary text-secondary-foreground'
                  : 'hover:bg-accent hover:text-accent-foreground',
              )}
            >
              {m.texto}
            </button>
          ))}
        </div>

        <Campo id="pago-monto" etiqueta="Monto a cobrar" error={errors.monto?.message}>
          <CampoSoles
            id="pago-monto"
            aria-invalid={!!errors.monto}
            aria-describedby={errors.monto ? 'pago-monto-error' : undefined}
            {...form.register('monto')}
          />
        </Campo>

        {metodo === 'Efectivo' ? (
          <Campo id="pago-recibido" etiqueta="Recibido (opcional)" error={errors.recibido?.message}>
            <CampoSoles
              id="pago-recibido"
              aria-invalid={!!errors.recibido}
              aria-describedby={errors.recibido ? 'pago-recibido-error' : 'pago-vuelto'}
              {...form.register('recibido')}
            />
            <p id="pago-vuelto" aria-live="polite" className="text-base font-semibold tabular-nums">
              {vuelto !== null && `Vuelto: ${formatearSoles(vuelto)}`}
            </p>
          </Campo>
        ) : (
          <Campo
            id="pago-referencia"
            etiqueta="N.º de operación (opcional)"
            error={errors.referencia?.message}
          >
            <Input
              id="pago-referencia"
              maxLength={100}
              autoComplete="off"
              {...form.register('referencia')}
            />
          </Campo>
        )}
      </form>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pagar.isPending}>Volver</AlertDialogCancel>
        <Button type="submit" form="form-pago" disabled={pagar.isPending}>
          {pagar.isPending ? 'Registrando…' : 'Registrar pago'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

/** Vuelto = recibido − monto, en céntimos (RF-11); null si falta un dato o no alcanza. */
function calcularVuelto(recibido: string, monto: string): number | null {
  const r = leerMonto(recibido);
  const m = leerMonto(monto);
  if (r === null || m === null || aCentimos(r) < aCentimos(m)) return null;
  return restar(r, m);
}

function Campo({
  id,
  etiqueta,
  error,
  children,
}: {
  id: string;
  etiqueta: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
