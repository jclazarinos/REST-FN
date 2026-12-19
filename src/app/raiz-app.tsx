import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Outlet } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { vigilarCacheDeLaSesion } from './cache-de-sesion';

/**
 * Ruta raíz de la app: lo que vale para todas las pantallas y necesita el QueryClient del árbol de React. Al ser una
 * ruta (y no código en main.tsx), los tests que montan las rutas reales lo tienen igual que el navegador: también los
 * toasts de error de RF-04.
 */
export function RaizApp() {
  const queryClient = useQueryClient();
  useEffect(() => vigilarCacheDeLaSesion(queryClient), [queryClient]);
  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
}
