import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useGetApiLocalesLocalIdSeries } from '@/api/generado/endpoints/series/series';
import { falloLaCarga } from '@/compartido/consulta';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { TIPOS_DE_SERIE, type TipoDeSerie } from '../series';
import { DialogoCrearSerie } from './dialogo-crear-serie';

/**
 * PA-27 · Las series del local (CU-48, RN-89): una por tipo de comprobante, con su último número. "Crear serie" solo
 * aparece en el tipo que falta: una serie ya creada no se edita ni se borra (es historia fiscal).
 */
export function SeriesDelLocal({ localId }: { localId: string }) {
  // El último número avanza con cada venta: al abrir se pide siempre.
  const series = useGetApiLocalesLocalIdSeries(localId, { query: { refetchOnMount: 'always' } });
  const [creando, setCreando] = useState<TipoDeSerie | null>(null);

  return (
    <section aria-labelledby="series-titulo" className="space-y-4 rounded-lg border bg-card p-6">
      <div>
        <h2 id="series-titulo" className="text-lg font-medium">
          Series de comprobantes
        </h2>
        <p className="text-sm text-muted-foreground">
          Sin su serie, este local no puede emitir ese tipo de comprobante.
        </p>
      </div>

      {series.isPending ? (
        <Skeleton className="h-48" />
      ) : falloLaCarga(series) ? (
        <EstadoDeError error={series.error} onReintentar={() => void series.refetch()} />
      ) : (
        <ul className="divide-y border-y">
          {TIPOS_DE_SERIE.map((t) => {
            const serie = series.data.find((s) => s.tipo === t.tipo);
            return (
              <li key={t.tipo} className="flex min-h-16 items-center gap-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{t.texto}</span>{' '}
                  <span className="block text-sm text-muted-foreground">
                    {serie ? `Último número: ${serie.ultimoCorrelativo}` : 'Sin configurar'}
                  </span>
                </span>{' '}
                {serie ? (
                  <span className="font-semibold tabular-nums">{serie.serie}</span>
                ) : (
                  <Button
                    variant="outline"
                    aria-label={`Crear serie de ${t.enFrase}`}
                    onClick={() => setCreando(t)}
                  >
                    <Plus aria-hidden />
                    Crear serie
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {creando && (
        <DialogoCrearSerie localId={localId} tipo={creando} onCerrar={() => setCreando(null)} />
      )}
    </section>
  );
}
