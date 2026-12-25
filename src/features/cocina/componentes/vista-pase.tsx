import { Permisos } from '@/compartido/permisos';
import { useAhora } from '@/compartido/reloj';
import { useSesion, useTienePermiso } from '@/features/auth';
import { usePase } from '../consultas';
import type { Envio } from '../envios';
import { formatearEspera, minutosDesde } from '../espera';
import { BotonEntregar } from './boton-entregar';
import { ListaEnvios } from './lista-envios';
import { TarjetaEnvio } from './tarjeta-envio';

/**
 * Quién puede entregar (CU-43): pedidos.crear y un pedido propio, o cualquiera con pedidos.ver_todos (RN-32). Es solo para
 * no ofrecer un botón que fallaría: quien decide es el backend.
 */
function usePuedeEntregar() {
  const usuarioId = useSesion()?.usuario.id;
  const puedeCrear = useTienePermiso(Permisos.PedidosCrear);
  const verTodos = useTienePermiso(Permisos.PedidosVerTodos);
  return (envio: Envio) => puedeCrear && (verTodos || envio.meseroId === usuarioId);
}

/** PA-19 · Lo que está listo y falta llevar, con su mesero. Un Delivery no se entrega aquí: sale al despachar (RN-76). */
export function VistaPase() {
  const pase = usePase();
  const ahora = useAhora();
  const puedeEntregar = usePuedeEntregar();

  return (
    <ListaEnvios consulta={pase} vacio="No hay platos listos por llevar.">
      {(envio) => (
        <TarjetaEnvio
          key={envio.clave}
          envio={envio}
          ahora={ahora}
          lateral={<span className="max-w-full font-medium break-words">{envio.mesero}</span>}
          pie={(plato) => (
            <>
              <span className="text-muted-foreground tabular-nums">
                Listo hace {formatearEspera(minutosDesde(plato.listoEn ?? plato.creadoEn, ahora))}
              </span>
              {envio.tipo === 'Delivery' ? (
                <span className="font-medium">Sale al despachar</span>
              ) : (
                puedeEntregar(envio) && <BotonEntregar plato={plato} />
              )}
            </>
          )}
        />
      )}
    </ListaEnvios>
  );
}
