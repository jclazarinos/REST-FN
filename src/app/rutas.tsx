import { Navigate, type RouteObject } from 'react-router';
import { LoginPagina } from '@/paginas/login-pagina';
import { NoEncontradoPagina } from '@/paginas/no-encontrado-pagina';

/**
 * Árbol de rutas. Se exporta como datos para que los tests lo monten en memoria.
 * PA-03 agregará el layout, las rutas protegidas (sesión, local y permiso) y las secciones.
 */
export const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPagina /> },
  { path: '/', element: <Navigate to="/login" replace /> },
  { path: '*', element: <NoEncontradoPagina /> },
];
