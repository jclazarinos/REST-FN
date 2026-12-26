import { useSearchParams } from 'react-router';
import { Permisos } from '@/compartido/permisos';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePantallaCocina, useTienePermiso } from '@/features/auth';
import { VistaCola } from '../componentes/vista-cola';
import { VistaPase } from '../componentes/vista-pase';

/**
 * PA-17 y PA-19 · Ruta /cocina (cocina.ver), con dos vistas en la URL: ?vista=cola y ?vista=pase. Sin ella (o con otro valor), cada
 * quien entra a la suya: quien prepara (cocina.actualizar) a la cola; quien lleva los platos, al pase. Radix desmonta la
 * pestaña inactiva, así que solo se consulta la vista abierta (RF-15). Con la pantalla de cocina apagada (RN-162) la sección
 * no está en el menú; quien llega por la dirección ve por qué.
 */
export function CocinaPagina() {
  const puedeAvanzar = useTienePermiso(Permisos.CocinaActualizar);
  const pantallaCocina = usePantallaCocina();
  const [parametros, setParametros] = useSearchParams();
  const pedida = parametros.get('vista');
  const vista = pedida === 'cola' || pedida === 'pase' ? pedida : puedeAvanzar ? 'cola' : 'pase';

  if (!pantallaCocina) {
    return (
      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <h1 className="text-2xl font-semibold">Cocina</h1>
        <p role="note" className="rounded-md border bg-card px-3 py-2 text-sm">
          Este local trabaja sin pantalla de cocina: la comanda se imprime al enviarla. La enciende
          quien gestiona los locales.
        </p>
      </main>
    );
  }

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
          <VistaPase />
        </TabsContent>
      </Tabs>
    </main>
  );
}
