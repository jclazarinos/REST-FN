import type { ReactNode } from 'react';
import type { RouteObject } from 'react-router';
import { ElegirLocalPagina, LoginPagina, MiCuentaPagina, RutaProtegida } from '@/features/auth';
import {
  CierrePagina,
  CierresPagina,
  CobrarPagina,
  ComprobantePagina,
  ComprobantesPagina,
  PorCobrarPagina,
} from '@/features/caja';
import { AgotadosPagina, CategoriasPagina, ProductoPagina } from '@/features/carta';
import { ClientePagina, ClientesPagina } from '@/features/clientes';
import { CocinaPagina } from '@/features/cocina';
import {
  DetalleDeliveryPagina,
  PanelDeliveryPagina,
  RegistrarDeliveryPagina,
} from '@/features/delivery';
import { EmpresaPagina } from '@/features/empresas';
import {
  CompraPagina,
  ConteoPagina,
  InsumosPagina,
  MovimientosPagina,
  RecetaPagina,
} from '@/features/inventario';
import { LocalesPagina, LocalPagina } from '@/features/locales';
import { MesasPagina } from '@/features/mesas';
import { PersonalPagina, PersonaPagina } from '@/features/personal';
import { PromocionesPagina, PromocionPagina } from '@/features/promociones';
import { ReportesPagina } from '@/features/reportes';
import { AgendaPagina, ReservaPagina } from '@/features/reservas';
import { RolesPagina, RolPagina } from '@/features/roles';
import { Permisos, type Permiso } from '@/compartido/permisos';
import { ComandaPagina, PedidosDeHoyPagina, PlanoSalonPagina } from '@/features/salon';
import { AdministracionPagina } from './administracion-pagina';
import { CajaSeccion } from './caja-seccion';
import { CartaSeccion } from './carta-seccion';
import { InicioPagina } from './inicio-pagina';
import { Layout } from './layout';
import { NoEncontradoPagina } from './no-encontrado-pagina';
import { RaizApp } from './raiz-app';
import { SECCIONES, type RutaDeSeccion } from './secciones';

/**
 * Árbol de rutas. Se exporta como datos para que los tests lo monten en memoria.
 *
 * Acceso (PA-03 · RF-03): todo lo que no es /login va dentro de <RutaProtegida>. Cada sección usa la MISMA lista
 * de permisos que su ítem de menú (app/secciones.ts), así el menú y la ruta no se desincronizan.
 * Todo cuelga de <RaizApp> (vaciar la caché al cambiar de local o cerrar la sesión, PA-02 y PA-04).
 */
/** La página de cada sección del menú: si a una le falta, no compila. */
const PAGINAS: Record<RutaDeSeccion, ReactNode> = {
  '/': <InicioPagina />,
  '/salon': <PlanoSalonPagina />,
  '/cocina': <CocinaPagina />,
  '/delivery': <PanelDeliveryPagina />,
  '/reservas': <AgendaPagina />,
  '/caja': <CajaSeccion />,
  '/comprobantes': <ComprobantesPagina />,
  '/carta': <CartaSeccion />,
  '/inventario': <InsumosPagina />,
  '/clientes': <ClientesPagina />,
  '/promociones': <PromocionesPagina />,
  '/reportes': <ReportesPagina />,
  '/administracion': <AdministracionPagina />,
};

/**
 * Salón (PA-05 a PA-07). Ver un pedido usa la MISMA lista que la sección (leer pedidos solo exige sesión en el backend;
 * cada acción se muestra según su permiso). Abrir una comanda nueva exige pedidos.crear, como POST /api/pedidos.
 */
function rutasDelSalon(): RouteObject[] {
  const salon = SECCIONES.find((s) => s.ruta === '/salon')!.permisos;
  const conPermiso = (permiso: Permiso | readonly Permiso[], pagina: ReactNode) => (
    <RutaProtegida permiso={permiso}>{pagina}</RutaProtegida>
  );
  return [
    { path: '/salon/pedidos', element: conPermiso(salon, <PedidosDeHoyPagina />) },
    { path: '/salon/pedidos/:pedidoId', element: conPermiso(salon, <ComandaPagina />) },
    {
      path: '/salon/mesas/:mesaId/nuevo',
      element: conPermiso(Permisos.PedidosCrear, <ComandaPagina />),
    },
    {
      path: '/salon/para-llevar/nuevo',
      element: conPermiso(Permisos.PedidosCrear, <ComandaPagina />),
    },
  ];
}

/** Caja (PA-08 a PA-11, PA-38, PA-39 y PA-41). Por cobrar es la única entrada al cobro (decisión del 2026-12-19). */
function rutasDeCaja(): RouteObject[] {
  const conPagos = (pagina: ReactNode) => (
    <RutaProtegida permiso={Permisos.PagosRegistrar}>{pagina}</RutaProtegida>
  );
  const conCierres = (pagina: ReactNode) => (
    <RutaProtegida permiso={Permisos.CajaVerCierres}>{pagina}</RutaProtegida>
  );
  return [
    { path: '/caja/cierres', element: conCierres(<CierresPagina />) },
    { path: '/caja/cierres/:turnoId', element: conCierres(<CierrePagina />) },
    {
      // PA-41: verlo exige lo mismo que la sección (emitir o anular); cada acción se muestra según su permiso.
      path: '/comprobantes/:comprobanteId',
      element: (
        <RutaProtegida permiso={SECCIONES.find((s) => s.ruta === '/comprobantes')!.permisos}>
          <ComprobantePagina />
        </RutaProtegida>
      ),
    },
    { path: '/caja/por-cobrar', element: conPagos(<PorCobrarPagina />) },
    {
      // PA-15: quien solo anula pagos (pagos.anular) también entra al cobro; cada acción se muestra según su permiso.
      path: '/caja/pedidos/:pedidoId',
      element: (
        <RutaProtegida permiso={[Permisos.PagosRegistrar, Permisos.PagosAnular]}>
          <CobrarPagina />
        </RutaProtegida>
      ),
    },
  ];
}

/** Locales (PA-25 y PA-26): el mismo permiso que exige todo /api/locales. */
function rutasDeLocales(): RouteObject[] {
  const conPermiso = (pagina: ReactNode) => (
    <RutaProtegida permiso={Permisos.LocalesGestionar}>{pagina}</RutaProtegida>
  );
  return [
    { path: '/administracion/locales', element: conPermiso(<LocalesPagina />) },
    { path: '/administracion/locales/nuevo', element: conPermiso(<LocalPagina />) },
    { path: '/administracion/locales/:localId', element: conPermiso(<LocalPagina />) },
  ];
}

/** Roles (PA-52 y PA-53): el mismo permiso que exigen /api/roles y /api/permisos. */
function rutasDeRoles(): RouteObject[] {
  const conPermiso = (pagina: ReactNode) => (
    <RutaProtegida permiso={Permisos.RolesGestionar}>{pagina}</RutaProtegida>
  );
  return [
    { path: '/administracion/roles', element: conPermiso(<RolesPagina />) },
    { path: '/administracion/roles/nuevo', element: conPermiso(<RolPagina />) },
    { path: '/administracion/roles/:rolId', element: conPermiso(<RolPagina />) },
  ];
}

/** Carta (PA-29 a PA-31): el mismo permiso que exigen /api/productos y escribir en /api/categorias. */
function rutasDeCarta(): RouteObject[] {
  const conPermiso = (pagina: ReactNode) => (
    <RutaProtegida permiso={Permisos.CartaGestionar}>{pagina}</RutaProtegida>
  );
  return [
    { path: '/carta/categorias', element: conPermiso(<CategoriasPagina />) },
    { path: '/carta/productos/nuevo', element: conPermiso(<ProductoPagina />) },
    { path: '/carta/productos/:productoId', element: conPermiso(<ProductoPagina />) },
  ];
}

/** Inventario (PA-56 a PA-60): la receta es de quien gestiona los insumos; mover el stock, de quien opera el del local. */
function rutasDeInventario(): RouteObject[] {
  const conPermiso = (permiso: Permiso, pagina: ReactNode) => (
    <RutaProtegida permiso={permiso}>{pagina}</RutaProtegida>
  );
  const operar = Permisos.InventarioOperar;
  return [
    {
      path: '/carta/productos/:productoId/receta',
      element: conPermiso(Permisos.InsumosGestionar, <RecetaPagina />),
    },
    { path: '/inventario/compra', element: conPermiso(operar, <CompraPagina />) },
    { path: '/inventario/conteo', element: conPermiso(operar, <ConteoPagina />) },
    { path: '/inventario/movimientos', element: conPermiso(operar, <MovimientosPagina />) },
  ];
}

/** Clientes (PA-45): el mismo permiso que exige todo /api/clientes. */
function rutasDeClientes(): RouteObject[] {
  const pagina = (
    <RutaProtegida permiso={Permisos.ClientesGestionar}>
      <ClientePagina />
    </RutaProtegida>
  );
  return [
    { path: '/clientes/nuevo', element: pagina },
    { path: '/clientes/:clienteId', element: pagina },
  ];
}

/** Reservas (PA-47): el mismo permiso que exige todo /api/reservas. */
function rutasDeReservas(): RouteObject[] {
  const pagina = (
    <RutaProtegida permiso={Permisos.ReservasGestionar}>
      <ReservaPagina />
    </RutaProtegida>
  );
  return [
    { path: '/reservas/nueva', element: pagina },
    { path: '/reservas/:reservaId', element: pagina },
  ];
}

/** Promociones (PA-43): el mismo permiso que exige todo /api/promociones. */
function rutasDePromociones(): RouteObject[] {
  const pagina = (
    <RutaProtegida permiso={Permisos.PromocionesGestionar}>
      <PromocionPagina />
    </RutaProtegida>
  );
  return [
    { path: '/promociones/nueva', element: pagina },
    { path: '/promociones/:promocionId', element: pagina },
  ];
}

/** Gestión del local (PA-33 a PA-36): cada pantalla con el permiso que exige su backend. */
function rutasDeGestion(): RouteObject[] {
  const conPermiso = (permiso: Permiso, pagina: ReactNode) => (
    <RutaProtegida permiso={permiso}>{pagina}</RutaProtegida>
  );
  const personal = Permisos.UsuariosGestionar;
  return [
    { path: '/carta/hoy', element: conPermiso(Permisos.CartaDisponibilidad, <AgotadosPagina />) },
    {
      path: '/administracion/mesas',
      element: conPermiso(Permisos.MesasGestionar, <MesasPagina />),
    },
    { path: '/administracion/personal', element: conPermiso(personal, <PersonalPagina />) },
    { path: '/administracion/personal/nuevo', element: conPermiso(personal, <PersonaPagina />) },
    {
      path: '/administracion/personal/:usuarioId',
      element: conPermiso(personal, <PersonaPagina />),
    },
  ];
}

const rutasDeLaApp: RouteObject[] = [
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
          { path: '/', element: PAGINAS['/'] },
          { path: '/mi-cuenta', element: <MiCuentaPagina /> }, // PA-37: cualquier persona con sesión
          ...rutasDelSalon(),
          ...rutasDeCaja(),
          {
            // PA-22: el mismo permiso que exige GET /api/delivery/{id}; cada acción se muestra según el suyo.
            path: '/delivery/:pedidoId',
            element: (
              <RutaProtegida permiso={Permisos.DeliveryGestionar}>
                <DetalleDeliveryPagina />
              </RutaProtegida>
            ),
          },
          {
            // PA-21: el mismo permiso que exige POST /api/delivery.
            path: '/delivery/nuevo',
            element: (
              <RutaProtegida permiso={Permisos.DeliveryGestionar}>
                <RegistrarDeliveryPagina />
              </RutaProtegida>
            ),
          },
          {
            // PA-12: el mismo permiso que exige GET y PUT /api/empresa.
            path: '/administracion/empresa',
            element: (
              <RutaProtegida permiso={Permisos.LocalesGestionar}>
                <EmpresaPagina />
              </RutaProtegida>
            ),
          },
          ...rutasDeLocales(),
          ...rutasDeRoles(),
          ...rutasDeCarta(),
          ...rutasDeInventario(),
          ...rutasDeClientes(),
          ...rutasDeReservas(),
          ...rutasDePromociones(),
          ...rutasDeGestion(),
          ...SECCIONES.filter((s) => s.ruta !== '/').map((s) => ({
            path: s.ruta,
            element: <RutaProtegida permiso={s.permisos}>{PAGINAS[s.ruta]}</RutaProtegida>,
          })),
        ],
      },
    ],
  },
  { path: '*', element: <NoEncontradoPagina /> },
];

export const rutas: RouteObject[] = [{ element: <RaizApp />, children: rutasDeLaApp }];
