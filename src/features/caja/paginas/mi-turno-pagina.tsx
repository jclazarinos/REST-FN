import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Printer, ReceiptText, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  usePostApiCajaTurnos,
  usePostApiCajaTurnosActualCerrar,
} from '@/api/generado/endpoints/caja/caja';
import type { AjusteDto, TurnoDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { esConflicto, mostrarEnFormulario } from '@/compartido/errores';
import { formatearFechaHora, formatearHora, formatearSoles } from '@/compartido/formato';
import { imprimir } from '@/compartido/impresion';
import { esquemaMonto, restar } from '@/compartido/montos';
import { Permisos } from '@/compartido/permisos';
import { EstadoDeError } from '@/components/estado-de-error';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CampoSoles } from '@/components/ui/campo-soles';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ZonaDeImpresion } from '@/components/zona-de-impresion';
import { useSesion, useTienePermiso } from '@/features/auth';
import { TicketCierre } from '../componentes/ticket-cierre';
import { describirDiferencia, TEXTO_METODO } from '../estados';
import { claveTurnoActual, useTurnoActual } from '../turno';

/**
 * PA-08 · Ruta /caja. Mi turno de caja: abrirlo (CU-29), ver lo cobrado por método y el efectivo esperado (CU-46) y
 * cerrarlo con el cuadre (CU-30), que se imprime en un ticket de 80 mm (RF-13). Sin turno no se cobra (RF-10).
 */
export function MiTurnoPagina() {
  const operaCaja = useTienePermiso(Permisos.CajaOperar);
  const turno = useTurnoActual({ habilitado: operaCaja });
  const [cerrado, setCerrado] = useState<TurnoDto | null>(null);

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Caja</h1>
      {!operaCaja ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          Para cobrar hay que abrir un turno de caja, y tu rol no opera caja (permiso caja.operar).
        </p>
      ) : cerrado ? (
        <TurnoCerrado turno={cerrado} onAbrirOtro={() => setCerrado(null)} />
      ) : turno.isPending ? (
        <Skeleton className="h-64" />
      ) : falloLaCarga(turno) ? (
        <EstadoDeError error={turno.error} onReintentar={() => void turno.refetch()} />
      ) : turno.data ? (
        <TurnoAbierto turno={turno.data} onCerrado={setCerrado} />
      ) : (
        <AbrirTurno />
      )}
    </main>
  );
}

const esquemaAbrir = z.object({ montoInicial: esquemaMonto() });

function AbrirTurno() {
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof esquemaAbrir>, unknown, z.output<typeof esquemaAbrir>>({
    resolver: zodResolver(esquemaAbrir),
    defaultValues: { montoInicial: '' },
  });
  const abrir = usePostApiCajaTurnos({ mutation: { meta: { errorEnPantalla: true } } });
  const { errors } = form.formState;

  const enviar = form.handleSubmit(({ montoInicial }) =>
    abrir.mutate(
      { data: { montoInicial } },
      {
        onSuccess: (turno) => {
          queryClient.setQueryData<TurnoDto | null>(claveTurnoActual(), turno);
          toast.success('Turno abierto.');
        },
        onError: (error) => {
          // 409: ya tenía uno abierto (otra pestaña): se recarga y se muestra ese.
          if (esConflicto(error)) {
            void queryClient.invalidateQueries({ queryKey: claveTurnoActual() });
          }
          mostrarEnFormulario(error, form.setError, ['montoInicial']);
        },
      },
    ),
  );

  return (
    <section className="space-y-4 rounded-lg border bg-card p-6">
      <header className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg font-medium">
          <Wallet className="size-5 text-primary" aria-hidden />
          Abrir turno
        </h2>
        <p className="text-sm text-muted-foreground">
          No tienes un turno de caja abierto. Cuenta el efectivo con el que empiezas.
        </p>
      </header>
      <form onSubmit={enviar} noValidate className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="monto-inicial">Monto inicial en efectivo</Label>
          <CampoSoles
            id="monto-inicial"
            autoFocus
            aria-invalid={!!errors.montoInicial}
            aria-describedby={errors.montoInicial ? 'monto-inicial-error' : undefined}
            {...form.register('montoInicial')}
          />
          {errors.montoInicial && (
            <p id="monto-inicial-error" className="text-sm text-destructive">
              {errors.montoInicial.message}
            </p>
          )}
        </div>
        {errors.root && (
          <p
            role="alert"
            className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
          >
            {errors.root.message}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={abrir.isPending}>
          {abrir.isPending ? 'Abriendo…' : 'Abrir turno'}
        </Button>
      </form>
    </section>
  );
}

function TurnoAbierto({ turno, onCerrado }: { turno: TurnoDto; onCerrado: (t: TurnoDto) => void }) {
  return (
    <>
      <section className="space-y-4 rounded-lg border bg-card p-6">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-medium">Turno abierto</h2>
            <p className="text-sm text-muted-foreground">
              {turno.cajero} · desde {formatearFechaHora(turno.abiertoEn)}
            </p>
          </div>
          <Badge variant="exito">Abierto</Badge>
        </header>
        <dl className="grid gap-3 sm:grid-cols-3">
          <Dato etiqueta="Monto inicial" valor={formatearSoles(turno.montoInicial)} />
          <Dato etiqueta="Total cobrado" valor={formatearSoles(turno.totalCobrado)} />
          <Dato
            etiqueta="Efectivo esperado"
            valor={formatearSoles(turno.efectivoEsperado)}
            fuerte
          />
        </dl>
        <CobradoPorMetodo turno={turno} />
        <AjustesDelTurno ajustes={turno.ajustes} />
        <Button asChild size="lg" className="w-full">
          <Link to="/caja/por-cobrar">
            <ReceiptText aria-hidden />
            Por cobrar
          </Link>
        </Button>
      </section>
      <CerrarTurno turno={turno} onCerrado={onCerrado} />
    </>
  );
}

function CobradoPorMetodo({ turno }: { turno: TurnoDto }) {
  if (turno.totalesPorMetodo.length === 0) {
    return <p className="text-sm text-muted-foreground">Aún no hay cobros en este turno.</p>;
  }
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Cobrado por método</caption>
      <thead className="text-left text-muted-foreground">
        <tr className="border-b">
          <th className="py-2">Método</th>
          <th className="py-2 text-right">Pagos</th>
          <th className="py-2 text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        {turno.totalesPorMetodo.map((t) => (
          <tr key={t.metodo} className="border-b last:border-0">
            <td className="py-2">{TEXTO_METODO[t.metodo]}</td>
            <td className="py-2 text-right tabular-nums">{t.pagos}</td>
            <td className="py-2 text-right tabular-nums">{formatearSoles(t.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * PA-16 · Los ajustes de método anotados en este turno (CU-64) sobre pagos de turnos ya cerrados. No cambian el
 * efectivo esperado ni lo cobrado (RN-132): nadie movió dinero hoy; solo corrigen los reportes del día del pedido.
 */
function AjustesDelTurno({ ajustes }: { ajustes: AjusteDto[] }) {
  if (ajustes.length === 0) return null;
  return (
    <section aria-labelledby="titulo-ajustes" className="space-y-2">
      <h3 id="titulo-ajustes" className="text-sm font-medium">
        Ajustes anotados en este turno
      </h3>
      <p className="text-sm text-muted-foreground">No cambian tu efectivo esperado.</p>
      <ul className="divide-y rounded-md border text-sm">
        {ajustes.map((a) => (
          <li key={a.id} className="space-y-1 p-3">
            <div className="flex justify-between gap-3">
              <span>
                {formatearHora(a.creadoEn)} · {TEXTO_METODO[a.metodoOrigen]}{' '}
                <ArrowRight aria-hidden className="inline size-3" />
                <span className="sr-only"> a </span> {TEXTO_METODO[a.metodoDestino]}
              </span>
              <span className="tabular-nums">{formatearSoles(a.monto)}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {a.motivo} · por {a.registradoPor}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const esquemaCerrar = z.object({
  montoDeclarado: esquemaMonto(),
  observaciones: z.string().trim().max(300, 'Hasta 300 caracteres.'),
});
type Cierre = z.output<typeof esquemaCerrar>;

function CerrarTurno({ turno, onCerrado }: { turno: TurnoDto; onCerrado: (t: TurnoDto) => void }) {
  const queryClient = useQueryClient();
  const [porConfirmar, setPorConfirmar] = useState<Cierre | null>(null);
  const form = useForm<z.input<typeof esquemaCerrar>, unknown, Cierre>({
    resolver: zodResolver(esquemaCerrar),
    defaultValues: { montoDeclarado: '', observaciones: '' },
  });
  const cerrar = usePostApiCajaTurnosActualCerrar({
    mutation: { meta: { errorEnPantalla: true } },
  });
  const { errors } = form.formState;

  function confirmar(cierre: Cierre) {
    cerrar.mutate(
      {
        data: {
          montoDeclarado: cierre.montoDeclarado,
          observaciones: cierre.observaciones || null,
        },
      },
      {
        onSuccess: (cerradoAhora) => {
          setPorConfirmar(null);
          queryClient.setQueryData<TurnoDto | null>(claveTurnoActual(), null);
          toast.success('Turno cerrado.');
          onCerrado(cerradoAhora);
        },
        onError: (error) => {
          setPorConfirmar(null);
          void queryClient.invalidateQueries({ queryKey: claveTurnoActual() });
          mostrarEnFormulario(error, form.setError, ['montoDeclarado', 'observaciones']);
        },
      },
    );
  }

  const diferencia =
    porConfirmar &&
    describirDiferencia(restar(porConfirmar.montoDeclarado, turno.efectivoEsperado));

  return (
    <section className="space-y-4 rounded-lg border bg-card p-6">
      <header className="space-y-1">
        <h2 className="text-lg font-medium">Cerrar turno</h2>
        <p className="text-sm text-muted-foreground">
          Cuenta el efectivo de la caja. Antes de cerrar verás si cuadra con lo esperado.
        </p>
      </header>
      <form onSubmit={form.handleSubmit(setPorConfirmar)} noValidate className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="monto-declarado">Efectivo contado</Label>
          <CampoSoles
            id="monto-declarado"
            aria-invalid={!!errors.montoDeclarado}
            aria-describedby={errors.montoDeclarado ? 'monto-declarado-error' : undefined}
            {...form.register('montoDeclarado')}
          />
          {errors.montoDeclarado && (
            <p id="monto-declarado-error" className="text-sm text-destructive">
              {errors.montoDeclarado.message}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="observaciones">Observaciones (opcional)</Label>
          <Textarea
            id="observaciones"
            maxLength={300}
            aria-invalid={!!errors.observaciones}
            {...form.register('observaciones')}
          />
        </div>
        {errors.root && (
          <p
            role="alert"
            className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
          >
            {errors.root.message}
          </p>
        )}
        <Button type="submit" variant="outline" className="w-full" disabled={cerrar.isPending}>
          Cerrar turno
        </Button>
      </form>

      <AlertDialog
        open={!!porConfirmar}
        onOpenChange={(abierto) => !abierto && setPorConfirmar(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cerrar tu turno de caja?</AlertDialogTitle>
            <AlertDialogDescription>
              Después de cerrarlo ya no podrás cobrar en este turno.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {porConfirmar && diferencia && (
            <dl className="space-y-1 text-sm">
              <FilaCuadre
                etiqueta="Efectivo esperado"
                valor={formatearSoles(turno.efectivoEsperado)}
              />
              <FilaCuadre
                etiqueta="Efectivo contado"
                valor={formatearSoles(porConfirmar.montoDeclarado)}
              />
              <div className="flex items-center justify-between gap-3 pt-1">
                <dt className="font-medium">Diferencia</dt>
                <dd>
                  <Badge variant={diferencia.variante}>{diferencia.texto}</Badge>
                </dd>
              </div>
            </dl>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cerrar.isPending}>Volver</AlertDialogCancel>
            <Button
              disabled={cerrar.isPending}
              onClick={() => porConfirmar && confirmar(porConfirmar)}
            >
              {cerrar.isPending ? 'Cerrando…' : 'Cerrar turno'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function TurnoCerrado({ turno, onAbrirOtro }: { turno: TurnoDto; onAbrirOtro: () => void }) {
  const local = useSesion()?.local?.nombre ?? '';
  const diferencia = turno.diferencia !== null ? describirDiferencia(turno.diferencia) : null;
  return (
    <section className="space-y-4 rounded-lg border bg-card p-6">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-medium">Turno cerrado</h2>
          <p className="text-sm text-muted-foreground">
            {turno.cajero} · {formatearFechaHora(turno.abiertoEn)}
            {turno.cerradoEn && ` a ${formatearFechaHora(turno.cerradoEn)}`}
          </p>
        </div>
        {diferencia && <Badge variant={diferencia.variante}>{diferencia.texto}</Badge>}
      </header>
      <dl className="grid gap-3 sm:grid-cols-3">
        <Dato etiqueta="Total cobrado" valor={formatearSoles(turno.totalCobrado)} />
        <Dato etiqueta="Efectivo esperado" valor={formatearSoles(turno.efectivoEsperado)} />
        <Dato
          etiqueta="Efectivo contado"
          valor={formatearSoles(turno.montoDeclarado ?? 0)}
          fuerte
        />
      </dl>
      <CobradoPorMetodo turno={turno} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="flex-1" onClick={imprimir}>
          <Printer aria-hidden />
          Imprimir cierre
        </Button>
        <Button size="lg" variant="outline" className="flex-1" onClick={onAbrirOtro}>
          Abrir otro turno
        </Button>
      </div>
      <ZonaDeImpresion>
        <TicketCierre turno={turno} local={local} />
      </ZonaDeImpresion>
    </section>
  );
}

function Dato({
  etiqueta,
  valor,
  fuerte = false,
}: {
  etiqueta: string;
  valor: string;
  fuerte?: boolean;
}) {
  return (
    <div className="rounded-md border p-3">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className={fuerte ? 'text-xl font-semibold tabular-nums' : 'text-lg tabular-nums'}>
        {valor}
      </dd>
    </div>
  );
}

function FilaCuadre({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}
