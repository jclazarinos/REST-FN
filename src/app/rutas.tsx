import type { RouteObject } from 'react-router';
import { ElegirLocalPagina } from '@/paginas/elegir-local-pagina';
import { InicioPagina } from '@/paginas/inicio-pagina';
import { LoginPagina } from '@/paginas/login-pagina';
import { NoEncontradoPagina } from '@/paginas/no-encontrado-pagina';

/**
 * Árbol de rutas. Se exporta como datos para que los tests lo monten en memoria.
 * PA-03 agregará el layout, el guard compartido (sesión, local y permiso) y las secciones.
 */
export const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPagina /> },
  { path: '/elegir-local', element: <ElegirLocalPagina /> },
  { path: '/', element: <InicioPagina /> },
  { path: '*', element: <NoEncontradoPagina /> },
];
