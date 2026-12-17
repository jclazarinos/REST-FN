import type { RouteObject } from 'react-router';
import { ElegirLocalPagina, LoginPagina, RutaProtegida } from '@/features/auth';
import { InicioPagina } from './inicio-pagina';
import { NoEncontradoPagina } from './no-encontrado-pagina';

/**
 * Árbol de rutas. Se exporta como datos para que los tests lo monten en memoria.
 * Cada módulo de features/ aporta sus páginas por su index.ts.
 *
 * Acceso (PA-03 · RF-03): todo lo que no es /login va dentro de <RutaProtegida>. Una sección declara el permiso
 * que exige su endpoint en el backend, p. ej.:
 *   { path: 'cocina', element: <RutaProtegida permiso={Permisos.CocinaVer}><CocinaPagina /></RutaProtegida> }
 */
export const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPagina /> },
  {
    element: <RutaProtegida requiereLocal={false} />,
    children: [{ path: '/elegir-local', element: <ElegirLocalPagina /> }],
  },
  {
    element: <RutaProtegida />,
    children: [{ path: '/', element: <InicioPagina /> }],
  },
  { path: '*', element: <NoEncontradoPagina /> },
];
