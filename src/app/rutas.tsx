import type { RouteObject } from 'react-router';
import { ElegirLocalPagina, LoginPagina, RutaProtegida } from '@/features/auth';
import { InicioPagina } from './inicio-pagina';
import { Layout } from './layout';
import { NoEncontradoPagina } from './no-encontrado-pagina';
import { ProximamentePagina } from './proximamente-pagina';
import { SECCIONES } from './secciones';

/**
 * Árbol de rutas. Se exporta como datos para que los tests lo monten en memoria.
 *
 * Acceso (PA-03 · RF-03): todo lo que no es /login va dentro de <RutaProtegida>. Cada sección usa la MISMA lista
 * de permisos que su ítem de menú (app/secciones.ts), así el menú y la ruta no se desincronizan. Cuando un módulo
 * exista, su sección cambia ProximamentePagina por la página que exporta su index.ts.
 */
export const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPagina /> },
  {
    element: <RutaProtegida requiereLocal={false} />,
    children: [{ path: '/elegir-local', element: <ElegirLocalPagina /> }],
  },
  {
    element: <RutaProtegida />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: '/', element: <InicioPagina /> },
          ...SECCIONES.filter((s) => s.ruta !== '/').map((s) => ({
            path: s.ruta,
            element: (
              <RutaProtegida permiso={s.permisos}>
                <ProximamentePagina seccion={s} />
              </RutaProtegida>
            ),
          })),
        ],
      },
    ],
  },
  { path: '*', element: <NoEncontradoPagina /> },
];
