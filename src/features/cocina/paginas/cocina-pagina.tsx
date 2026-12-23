import { useSearchParams } from 'react-router';
import { Permisos } from '@/compartido/permisos';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTienePermiso } from '@/features/auth';
import { VistaCola } from '../componentes/vista-cola';

/**
 * PA-17 · Ruta /cocina (cocina.ver), con dos vistas en la URL: ?vista=cola y ?vista=pase. Sin ella (o con otro valor), cada
 * quien entra a la suya: quien prepara (cocina.actualizar) a la cola; quien lleva los platos, al pase. Radix desmonta la
 * pestaña inactiva, así que solo se consulta la vista abierta (RF-15).
 */
export function CocinaPagina() {
  const puedeAvanzar = useTienePermiso(Permisos.CocinaActualizar);
  const [parametros, setParametros] = useSearchParams();
  const pedida = parametros.get('vista');
  const vista = pedida === 'cola' || pedida === 'pase' ? pedida : puedeAvanzar ? 'cola' : 'pase';

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Cocina</h1>
      <Tabs
        value={vista}
        onValueChange={(nueva) => setParametros({ vista: nueva }, { replace: true })}
      >
        <TabsList aria-label="Vistas de cocina">
          <TabsTrigger value="cola">Cola</TabsTrigger>
          <TabsTrigger value="pase">Pase</TabsTrigger>
        </TabsList>
        <TabsContent value="cola">
          <VistaCola />
        </TabsContent>
        <TabsContent value="pase">
          <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
            Esta vista llega pronto.
          </p>
        </TabsContent>
      </Tabs>
    </main>
  );
}
