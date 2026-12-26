import { RefreshCw } from 'lucide-react';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { hoyEnLima } from '@/compartido/formato';
import { useAhora } from '@/compartido/reloj';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Cajas } from '../componentes/cajas';
import { Meseros } from '../componentes/meseros';
import { Productos } from '../componentes/productos';
import { RangoFechas } from '../componentes/rango-fechas';
import { Resumen } from '../componentes/resumen';
import { useActualizarReportes } from '../consultas';
import { esRango, leerRango, problemaDelRango, type Rango } from '../rango';

const VISTAS = ['resumen', 'productos', 'meseros', 'cajas'];

/**
 * Ruta /reportes (reportes.ver): las ventas del local de la sesión. El rango y la pestaña viven en la URL y el rango vale
 * para las cuatro. Sin fechas es "hoy", así un enlace guardado no se queda en un día viejo. Solo pide la pestaña abierta,
 * y nada si el rango no es válido.
 */
export function ReportesPagina() {
  const { leer, cambiar } = useFiltrosUrl<'desde' | 'hasta' | 'vista' | 'top'>();
  const { actualizando, actualizar } = useActualizarReportes();
  const hoy = hoyEnLima(useAhora());
  const rango = leerRango(leer('desde'), leer('hasta'), hoy);
  const problema = problemaDelRango(rango, hoy);
  const vista = VISTAS.find((v) => v === leer('vista')) ?? 'resumen';

  function cambiarRango(nuevo: Rango) {
    const esHoy = esRango(nuevo, { desde: hoy, hasta: hoy });
    cambiar('desde', esHoy ? '' : nuevo.desde);
    cambiar('hasta', esHoy ? '' : nuevo.hasta);
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Reportes</h1>
        <Button variant="outline" disabled={actualizando || !!problema} onClick={actualizar}>
          <RefreshCw aria-hidden />
          Actualizar
        </Button>
      </header>
      <RangoFechas rango={rango} hoy={hoy} problema={problema} onCambiar={cambiarRango} />
      <Tabs value={vista} onValueChange={(v) => cambiar('vista', v === 'resumen' ? '' : v)}>
        <TabsList aria-label="Reportes">
          <TabsTrigger value="resumen">Resumen</TabsTrigger>
          <TabsTrigger value="productos">Productos</TabsTrigger>
          <TabsTrigger value="meseros">Meseros</TabsTrigger>
          <TabsTrigger value="cajas">Cajas</TabsTrigger>
        </TabsList>
        <TabsContent value="resumen">{!problema && <Resumen rango={rango} />}</TabsContent>
        <TabsContent value="productos">
          {!problema && (
            <Productos
              rango={rango}
              cuantos={leer('top')}
              onCuantos={(top) => cambiar('top', top)}
            />
          )}
        </TabsContent>
        <TabsContent value="meseros">{!problema && <Meseros rango={rango} />}</TabsContent>
        <TabsContent value="cajas">{!problema && <Cajas rango={rango} />}</TabsContent>
      </Tabs>
    </main>
  );
}
