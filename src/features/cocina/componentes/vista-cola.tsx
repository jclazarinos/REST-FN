import { Clock } from 'lucide-react';
import { ESTADO_COCINA } from '@/compartido/estado-cocina';
import { Permisos } from '@/compartido/permisos';
import { useAhora } from '@/compartido/reloj';
import { Badge } from '@/components/ui/badge';
import { useTienePermiso } from '@/features/auth';
import { useCola } from '../consultas';
import { estaDemorado, formatearEsperaEnCola, minutosDesde } from '../espera';
import { BotonAvanzar } from './boton-avanzar';
import { ListaEnvios } from './lista-envios';
import { TarjetaEnvio } from './tarjeta-envio';

/** PA-17 · Lo que hay que preparar, del envío más antiguo al más nuevo. Sin cocina.actualizar, solo lectura. */
export function VistaCola() {
  const cola = useCola();
  const ahora = useAhora();
  const puedeAvanzar = useTienePermiso(Permisos.CocinaActualizar);

  return (
    <ListaEnvios consulta={cola} vacio="No hay platos por preparar.">
      {(envio) => {
        const minutos = minutosDesde(envio.creadoEn, ahora);
        const demorado = estaDemorado(minutos);
        return (
          <TarjetaEnvio
            key={envio.clave}
            envio={envio}
            ahora={ahora}
            destacada={demorado}
            lateral={
              <>
                <span className="text-lg font-medium tabular-nums">
                  {formatearEsperaEnCola(minutos)}
                </span>
                {demorado && (
                  <Badge variant="advertencia">
                    <Clock aria-hidden />
                    Demorado
                  </Badge>
                )}
              </>
            }
            pie={(plato) => (
              <>
                <Badge variant={ESTADO_COCINA[plato.estado].variante}>
                  {ESTADO_COCINA[plato.estado].texto}
                </Badge>
                {puedeAvanzar && <BotonAvanzar plato={plato} />}
              </>
            )}
          />
        );
      }}
    </ListaEnvios>
  );
}
