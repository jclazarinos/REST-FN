import { useState } from 'react';
import type { VentaPorDiaDto } from '@/api/generado/modelos';
import { formatearDia, formatearSoles } from '@/compartido/formato';
import { cn } from '@/compartido/utils';
import { Button } from '@/components/ui/button';
import { contarPedidos } from '../textos';
import { Tabla } from './tabla';

/** Hasta aquí cabe la fecha bajo cada barra; con más días, solo la primera y la última. */
const DIAS_CON_FECHA = 14;

/**
 * Las ventas de cada día, sin librería: es un solo gráfico de una sola serie. Al pasar o tocar un día, la línea de arriba
 * dice sus cifras; si no, las del mejor día, que es la barra más alta. La tabla dice lo mismo: con 92 días una barra es
 * más fina que un dedo, y el lector de pantalla no lee barras.
 */
export function BarrasPorDia({ dias }: { dias: VentaPorDiaDto[] }) {
  const [enTabla, setEnTabla] = useState(false);
  const [tocado, setTocado] = useState<string | null>(null);
  const mejor = dias.reduce((a, b) => (b.total > a.total ? b : a));
  const leido = dias.find((d) => d.fecha === tocado) ?? mejor;
  const describir = (d: VentaPorDiaDto) =>
    `${formatearDia(d.fecha)}: ${formatearSoles(d.total)} en ${contarPedidos(d.pedidos)}`;
  const primero = dias[0]!;
  const ultimo = dias.at(-1)!;

  return (
    <section aria-labelledby="ventas-por-dia" className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ventas-por-dia" className="text-lg font-medium">
          Ventas por día
        </h2>
        <Button variant="outline" aria-pressed={enTabla} onClick={() => setEnTabla(!enTabla)}>
          {enTabla ? 'Ver como gráfico' : 'Ver como tabla'}
        </Button>
      </div>
      {enTabla ? (
        <Tabla
          titulo="Ventas por día"
          columnas={['Día', 'Pedidos', 'Vendido']}
          filas={dias.map((d) => ({
            clave: d.fecha,
            celdas: [formatearDia(d.fecha), String(d.pedidos), formatearSoles(d.total)],
          }))}
        />
      ) : (
        <>
          <p className="text-sm">
            <span className="text-muted-foreground">
              {leido === mejor ? 'Mejor día' : 'Día elegido'}
            </span>{' '}
            <span className="font-medium tabular-nums">{describir(leido)}</span>
          </p>
          <div
            role="img"
            aria-label={`Ventas del ${formatearDia(primero.fecha)} al ${formatearDia(ultimo.fecha)}. Mejor día, ${describir(mejor)}.`}
            onPointerLeave={() => setTocado(null)}
          >
            <div className="flex h-44 gap-0.5 border-b">
              {dias.map((d) => (
                // Se toca toda la columna, no solo la barra: un día en cero también se puede leer.
                <div
                  key={d.fecha}
                  data-dia={d.fecha}
                  className="flex min-w-0 flex-1 items-end justify-center"
                  onPointerEnter={() => setTocado(d.fecha)}
                  onPointerDown={() => setTocado(d.fecha)}
                >
                  <div
                    className={cn(
                      'w-full max-w-10 rounded-t bg-primary transition-opacity',
                      tocado && d !== leido && 'opacity-50',
                    )}
                    style={{ height: `${mejor.total > 0 ? (d.total / mejor.total) * 100 : 0}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between gap-0.5 text-xs text-muted-foreground tabular-nums">
              {(dias.length <= DIAS_CON_FECHA ? dias : [primero, ultimo]).map((d) => (
                <span
                  key={d.fecha}
                  className={cn(dias.length <= DIAS_CON_FECHA && 'flex-1 text-center')}
                >
                  {formatearDia(d.fecha).slice(0, 5)}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
