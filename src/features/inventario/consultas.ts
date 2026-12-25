import { useQueryClient } from '@tanstack/react-query';

/** Todo lo de /api/inventario (insumos, un insumo y movimientos) cambia junto: un movimiento mueve el stock y la alerta. */
export function useInvalidarInventario() {
  const queryClient = useQueryClient();
  return () =>
    void queryClient.invalidateQueries({
      predicate: ({ queryKey: [clave] }) =>
        typeof clave === 'string' && clave.startsWith('/api/inventario/'),
    });
}
