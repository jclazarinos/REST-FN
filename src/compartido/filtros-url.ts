import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Los filtros de un listado paginado viven en la URL: se comparten y sobreviven a una recarga. Cambiar uno reemplaza la
 * entrada del historial ("atrás" sale de la lista) y vuelve a la primera página.
 *
 * El router cambia la URL un instante antes de que la pantalla se vuelva a dibujar. Partir de los parámetros del último
 * dibujado perdería un filtro si se tocan dos seguidos (o si la búsqueda se dispara justo entonces), así que cada cambio
 * parte de lo último que se pidió.
 */
export function useFiltrosUrl<Clave extends string>() {
  const [parametros, setParametros] = useSearchParams();
  const ultimos = useRef(parametros);

  useEffect(() => {
    ultimos.current = parametros;
  }, [parametros]);

  /** Un valor vacío quita el filtro. */
  function cambiar(clave: Clave | 'pagina', valor: string) {
    const siguiente = new URLSearchParams(ultimos.current);
    if (valor) siguiente.set(clave, valor);
    else siguiente.delete(clave);
    if (clave !== 'pagina') siguiente.delete('pagina');
    ultimos.current = siguiente;
    setParametros(siguiente, { replace: true });
  }

  return {
    leer: (clave: Clave) => parametros.get(clave) ?? '',
    pagina: Math.max(1, Number.parseInt(parametros.get('pagina') ?? '', 10) || 1),
    cambiar,
    irAPagina: (n: number) => cambiar('pagina', n > 1 ? String(n) : ''),
  };
}
