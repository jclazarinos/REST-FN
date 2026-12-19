import { Minus, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DividirCuentaRequest, PedidoDetalleDto } from '@/api/generado/modelos';
import { formatearSoles } from '@/compartido/formato';
import { aCentimos, leerMonto, restar, sumar } from '@/compartido/montos';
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

const MAXIMO_CUENTAS = 20;

type Modo = 'PartesIguales' | 'Montos' | 'PorItems';

const MODOS: { modo: Modo; texto: string }[] = [
  { modo: 'PartesIguales', texto: 'Partes iguales' },
  { modo: 'Montos', texto: 'Por montos' },
  { modo: 'PorItems', texto: 'Por platos' },
];

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  total: number;
  /** Los platos no cancelados del pedido (solo esos se reparten). */
  platos: PedidoDetalleDto[];
  pendiente: boolean;
  onDividir: (division: DividirCuentaRequest) => void;
}

/**
 * PA-10 · Dividir la cuenta (CU-28, cuentas.dividir; solo sin pagos). Todo se valida antes de enviar: los montos deben
 * sumar el total (en céntimos, RF-11) y, por platos, cada plato se reparte completo y cada cuenta lleva al menos uno.
 */
export function DialogoDivision(props: Props) {
  return (
    <AlertDialog open={props.abierto} onOpenChange={(abierto) => !abierto && props.onCerrar()}>
      {props.abierto && <Contenido {...props} />}
    </AlertDialog>
  );
}

function Contenido({ total, platos, pendiente, onDividir }: Props) {
  const [modo, setModo] = useState<Modo>('PartesIguales');
  const [partes, setPartes] = useState(2);
  const [montos, setMontos] = useState([
    { etiqueta: '', monto: '' },
    { etiqueta: '', monto: '' },
  ]);
  // repartos[cuenta][plato] = cantidad de ese plato en esa cuenta
  const [repartos, setRepartos] = useState<number[][]>(() => [
    platos.map(() => 0),
    platos.map(() => 0),
  ]);

  // ---------- Por montos ----------
  const leidos = montos.map((m) => leerMonto(m.monto));
  const suma = sumar(...leidos.map((m) => m ?? 0));
  const diferencia = restar(total, suma);
  const montosValidos = leidos.every((m) => m !== null && m > 0) && aCentimos(diferencia) === 0;

  // ---------- Por platos ----------
  const sinRepartir = platos.map((p, i) => p.cantidad - repartos.reduce((s, c) => s + c[i]!, 0));
  const itemsValidos =
    sinRepartir.every((n) => n === 0) && repartos.every((c) => c.some((n) => n > 0));

  function cambiarReparto(cuenta: number, plato: number, delta: number) {
    setRepartos((antes) =>
      antes.map((c, ci) => (ci === cuenta ? c.map((n, pi) => (pi === plato ? n + delta : n)) : c)),
    );
  }

  const valido =
    modo === 'PartesIguales' ? partes >= 2 : modo === 'Montos' ? montosValidos : itemsValidos;

  function dividir() {
    if (!valido) return;
    if (modo === 'PartesIguales') {
      onDividir({ modo, partes });
    } else if (modo === 'Montos') {
      onDividir({
        modo,
        cuentas: montos.map((m, i) => ({ etiqueta: m.etiqueta.trim() || null, monto: leidos[i]! })),
      });
    } else {
      onDividir({
        modo,
        cuentas: repartos.map((c) => ({
          items: c
            .map((cantidad, i) => ({ detalleId: platos[i]!.id, cantidad }))
            .filter((item) => item.cantidad > 0),
        })),
      });
    }
  }

  return (
    <AlertDialogContent className="sm:max-w-2xl">
      <AlertDialogHeader>
        <AlertDialogTitle>Dividir la cuenta</AlertDialogTitle>
        <AlertDialogDescription>Total del pedido: {formatearSoles(total)}</AlertDialogDescription>
      </AlertDialogHeader>

      <div role="radiogroup" aria-label="Cómo dividir" className="grid grid-cols-3 gap-2">
        {MODOS.map((m) => (
          <Button
            key={m.modo}
            role="radio"
            aria-checked={modo === m.modo}
            variant={modo === m.modo ? 'secondary' : 'outline'}
            onClick={() => setModo(m.modo)}
          >
            {m.texto}
          </Button>
        ))}
      </div>

      <div className="max-h-[50dvh] space-y-3 overflow-y-auto">
        {modo === 'PartesIguales' && (
          <div className="flex items-center gap-3">
            <span className="text-sm">Partes</span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Una parte menos"
              disabled={partes <= 2}
              onClick={() => setPartes(partes - 1)}
            >
              <Minus aria-hidden />
            </Button>
            <span
              className="w-8 text-center text-lg font-semibold tabular-nums"
              aria-label="Número de partes"
            >
              {partes}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Una parte más"
              disabled={partes >= MAXIMO_CUENTAS}
              onClick={() => setPartes(partes + 1)}
            >
              <Plus aria-hidden />
            </Button>
          </div>
        )}

        {modo === 'Montos' && (
          <>
            {montos.map((m, i) => (
              <div key={i} className="grid grid-cols-[1fr_140px_auto] items-center gap-2">
                <Input
                  aria-label={`Nombre de la cuenta ${i + 1} (opcional)`}
                  placeholder={`Cuenta ${i + 1}`}
                  maxLength={50}
                  value={m.etiqueta}
                  onChange={(e) =>
                    setMontos(
                      montos.map((x, j) => (j === i ? { ...x, etiqueta: e.target.value } : x)),
                    )
                  }
                />
                <CampoSoles
                  aria-label={`Monto de la cuenta ${i + 1}`}
                  value={m.monto}
                  onChange={(e) =>
                    setMontos(montos.map((x, j) => (j === i ? { ...x, monto: e.target.value } : x)))
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive"
                  aria-label={`Quitar la cuenta ${i + 1}`}
                  disabled={montos.length <= 2}
                  onClick={() => setMontos(montos.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                disabled={montos.length >= MAXIMO_CUENTAS}
                onClick={() => setMontos([...montos, { etiqueta: '', monto: '' }])}
              >
                <Plus aria-hidden />
                Otra cuenta
              </Button>
              <p role="status" className="text-sm font-medium tabular-nums">
                {aCentimos(diferencia) === 0
                  ? 'Suman el total.'
                  : diferencia > 0
                    ? `Faltan ${formatearSoles(diferencia)}.`
                    : `Sobran ${formatearSoles(-diferencia)}.`}
              </p>
            </div>
          </>
        )}

        {modo === 'PorItems' && (
          <>
            <table className="w-full text-sm">
              <caption className="sr-only">Reparto de platos por cuenta</caption>
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2">Plato</th>
                  {repartos.map((_, c) => (
                    <th key={c} className="py-2 text-center">
                      Cuenta {c + 1}
                    </th>
                  ))}
                  <th className="py-2 text-right">Sin repartir</th>
                </tr>
              </thead>
              <tbody>
                {platos.map((p, pi) => (
                  <tr key={p.id} className="border-t">
                    <td className="py-2">
                      {p.cantidad} × {p.producto}
                    </td>
                    {repartos.map((cuenta, ci) => (
                      <td key={ci} className="py-2">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`Uno menos de ${p.producto} en la cuenta ${ci + 1}`}
                            disabled={cuenta[pi]! <= 0}
                            onClick={() => cambiarReparto(ci, pi, -1)}
                          >
                            <Minus aria-hidden />
                          </Button>
                          <span className="w-6 text-center tabular-nums">{cuenta[pi]}</span>
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`Uno más de ${p.producto} en la cuenta ${ci + 1}`}
                            disabled={sinRepartir[pi]! <= 0}
                            onClick={() => cambiarReparto(ci, pi, 1)}
                          >
                            <Plus aria-hidden />
                          </Button>
                        </div>
                      </td>
                    ))}
                    <td className="py-2 text-right tabular-nums">{sinRepartir[pi]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={repartos.length >= MAXIMO_CUENTAS}
                  onClick={() => setRepartos([...repartos, platos.map(() => 0)])}
                >
                  <Plus aria-hidden />
                  Otra cuenta
                </Button>
                <Button
                  variant="ghost"
                  disabled={repartos.length <= 2}
                  onClick={() => setRepartos(repartos.slice(0, -1))}
                >
                  Quitar la última
                </Button>
              </div>
              <p role="status" className="text-sm font-medium">
                {itemsValidos
                  ? 'Todo repartido.'
                  : sinRepartir.some((n) => n > 0)
                    ? 'Faltan platos por repartir.'
                    : 'Cada cuenta lleva al menos un plato.'}
              </p>
            </div>
          </>
        )}
      </div>

      <AlertDialogFooter>
        <AlertDialogCancel disabled={pendiente}>Volver</AlertDialogCancel>
        <Button disabled={pendiente || !valido} onClick={dividir}>
          {pendiente ? 'Dividiendo…' : 'Dividir'}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
