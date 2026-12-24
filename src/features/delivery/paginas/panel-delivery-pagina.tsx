import { Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { hoyEnLima, leerFecha } from '@/compartido/formato';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSesion } from '@/features/auth';
import { VistaEnCurso, VistaPorDia } from '../componentes/vistas';

const VISTAS = ['despachar', 'camino', 'dia'] as const;
type Vista = (typeof VISTAS)[number];

/**
 * PA-20 · Ruta /delivery (delivery.gestionar). Tres vistas en la URL (?vista=): Por despachar, En camino y Por día
 * (&fecha=&pagina=). Radix desmonta la pestaña inactiva: solo se consulta la abierta (RF-21). Registrar se ofrece si el
 * local tiene delivery (RN-135); el panel se ve igual, porque puede haber entregas en curso al apagarlo (RN-35).
 */
export function PanelDeliveryPagina() {
  const habilitado = useSesion()?.local?.deliveryHabilitado ?? false;
  const [parametros, setParametros] = useSearchParams();
  const hoy = hoyEnLima(); // en cada render: el panel queda abierto toda la noche y el día cambia
  const vista: Vista = VISTAS.find((v) => v === parametros.get('vista')) ?? 'despachar';
  const fecha = leerFecha(parametros.get('fecha'), hoy);
  const pagina = Math.max(1, Number.parseInt(parametros.get('pagina') ?? '', 10) || 1);

  function irADia(cambios: { fecha?: string; pagina?: number }) {
    const siguiente = new URLSearchParams({ vista: 'dia' });
    const nuevaFecha = leerFecha(cambios.fecha ?? fecha, hoy);
    if (nuevaFecha !== hoy) siguiente.set('fecha', nuevaFecha);
    // Otro día empieza en la primera página.
    if (cambios.fecha === undefined && (cambios.pagina ?? 1) > 1) {
      siguiente.set('pagina', String(cambios.pagina));
    }
    setParametros(siguiente);
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Delivery</h1>
        {habilitado && (
          <Button asChild>
            <Link to="/delivery/nuevo">
              <Plus aria-hidden />
              Registrar delivery
            </Link>
          </Button>
        )}
      </header>
      {!habilitado && (
        <p role="note" className="rounded-md border bg-card px-3 py-2 text-sm">
          Este local no tiene el delivery habilitado: no se registran nuevos. Lo activa quien
          gestiona los locales.
        </p>
      )}
      <Tabs
        value={vista}
        onValueChange={(nueva) => setParametros({ vista: nueva }, { replace: true })}
      >
        <TabsList aria-label="Vistas de delivery">
          <TabsTrigger value="despachar">Por despachar</TabsTrigger>
          <TabsTrigger value="camino">En camino</TabsTrigger>
          <TabsTrigger value="dia">Por día</TabsTrigger>
        </TabsList>
        <TabsContent value="despachar">
          <VistaEnCurso estado="Pendiente" hoy={hoy} />
        </TabsContent>
        <TabsContent value="camino">
          <VistaEnCurso estado="EnCamino" hoy={hoy} />
        </TabsContent>
        <TabsContent value="dia">
          <VistaPorDia fecha={fecha} pagina={pagina} hoy={hoy} onCambiar={irADia} />
        </TabsContent>
      </Tabs>
    </main>
  );
}
