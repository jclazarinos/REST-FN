import { ArrowLeft, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useGetApiMesas } from '@/api/generado/endpoints/mesas/mesas';
import type { MesaDto } from '@/api/generado/modelos';
import { falloLaCarga } from '@/compartido/consulta';
import { EstadoDeError } from '@/components/estado-de-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { agruparPorZona } from '@/features/salon';
import { DialogoMesa } from '../componentes/dialogo-mesa';

/** PA-34 · Ruta /administracion/mesas (mesas.gestionar). Las mesas del local por zona, también las inactivas (CU-15). */
export function MesasPagina() {
  const mesas = useGetApiMesas({ IncluirInactivas: true });
  const [abierta, setAbierta] = useState<MesaDto | 'nueva' | null>(null);

  const todas = mesas.data ?? [];
  const zonas = [...new Set(todas.map((m) => m.zona?.trim()).filter((z) => !!z))] as string[];
  const siguiente = Math.max(0, ...todas.map((m) => m.numero)) + 1;

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Administración">
          <Link to="/administracion">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <h1 className="flex-1 text-2xl font-semibold">Mesas</h1>
        <Button disabled={!mesas.data} onClick={() => setAbierta('nueva')}>
          <Plus aria-hidden />
          Nueva mesa
        </Button>
      </header>

      {mesas.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Cargando mesas" role="status">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-18" />
          ))}
        </div>
      ) : falloLaCarga(mesas) ? (
        <EstadoDeError error={mesas.error} onReintentar={() => void mesas.refetch()} />
      ) : todas.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          Aún no hay mesas en este local. Crea la primera con "Nueva mesa".
        </p>
      ) : (
        agruparPorZona(todas).map(([zona, suyas]) => (
          <section key={zona} className="space-y-3">
            <h2 className="text-lg font-medium">{zona}</h2>
            <ul aria-label={zona} className="grid gap-3 sm:grid-cols-2">
              {suyas.map((m) => (
                <li
                  key={m.id}
                  className="flex min-h-18 items-center gap-3 rounded-lg border bg-card p-4"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">Mesa {m.numero}</span>{' '}
                    <span className="block text-sm text-muted-foreground">
                      {m.capacidad === 1 ? '1 persona' : `${m.capacidad} personas`}
                    </span>
                  </span>{' '}
                  {!m.activa && <Badge variant="destructive">Inactiva</Badge>}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar mesa ${m.numero}`}
                    onClick={() => setAbierta(m)}
                  >
                    <Pencil aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {abierta && (
        <DialogoMesa
          mesa={abierta === 'nueva' ? null : (todas.find((m) => m.id === abierta.id) ?? abierta)}
          numeroSugerido={siguiente}
          zonas={zonas}
          onCerrar={() => setAbierta(null)}
        />
      )}
    </main>
  );
}
