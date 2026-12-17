import type { RouteObject } from 'react-router';
import { ElegirLocalPagina, LoginPagina } from '@/features/auth';
import { InicioPagina } from './inicio-pagina';
import { NoEncontradoPagina } from './no-encontrado-pagina';

/**
 * Árbol de rutas. Se exporta como datos para que los tests lo monten en memoria.
 * Cada módulo de features/ aporta sus páginas por su index.ts.
 * PA-03 agregará el layout, el guard compartido (sesión, local y permiso) y las secciones.
 */
export const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPagina /> },
  { path: '/elegir-local', element: <ElegirLocalPagina /> },
  { path: '/', element: <InicioPagina /> },
  { path: '*', element: <NoEncontradoPagina /> },
];
