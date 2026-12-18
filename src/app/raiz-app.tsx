import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Outlet } from 'react-router';
import { vaciarCacheAlCambiarLocal } from './cache-por-local';

/**
 * Ruta raíz de la app: lo que vale para todas las pantallas y necesita el QueryClient del árbol de React. Al ser una
 * ruta (y no código en main.tsx), los tests que montan las rutas reales lo tienen igual que el navegador.
 */
export function RaizApp() {
  const queryClient = useQueryClient();
  useEffect(() => vaciarCacheAlCambiarLocal(queryClient), [queryClient]);
  return <Outlet />;
}
