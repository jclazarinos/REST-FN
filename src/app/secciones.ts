import {
  BadgePercent,
  Bike,
  BookOpen,
  CalendarClock,
  ChartColumn,
  ChefHat,
  House,
  LayoutGrid,
  Package,
  ReceiptText,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Permisos, type Permiso } from '@/compartido/permisos';
import { tieneAlguno, usePantallaCocina, useSesion } from '@/features/auth';

/**
 * PA-03 · RF-03: las secciones del menú, en orden de operación. Cada una se muestra si la sesión tiene ALGUNO de
 * sus permisos (o es super admin). Un permiso que se ejerce desde otra pantalla no abre una sección: el mesero
 * tiene cuentas.dividir, pero divide la cuenta desde el pedido (Salón), así que no ve Caja.
 * Sin permisos = siempre visible (Inicio).
 */
export type RutaDeSeccion =
  | '/'
  | '/salon'
  | '/cocina'
  | '/delivery'
  | '/reservas'
  | '/caja'
  | '/comprobantes'
  | '/carta'
  | '/inventario'
  | '/clientes'
  | '/promociones'
  | '/reportes'
  | '/administracion';

export interface Seccion {
  ruta: RutaDeSeccion;
  etiqueta: string;
  icono: LucideIcon;
  permisos: Permiso[];
}

export const SECCIONES: Seccion[] = [
  { ruta: '/', etiqueta: 'Inicio', icono: House, permisos: [] },
  {
    ruta: '/salon',
    etiqueta: 'Salón',
    icono: LayoutGrid,
    permisos: [Permisos.PedidosCrear, Permisos.PedidosVerTodos, Permisos.MesasGestionar],
  },
  { ruta: '/cocina', etiqueta: 'Cocina', icono: ChefHat, permisos: [Permisos.CocinaVer] },
  { ruta: '/delivery', etiqueta: 'Delivery', icono: Bike, permisos: [Permisos.DeliveryGestionar] },
  {
    ruta: '/reservas',
    etiqueta: 'Reservas',
    icono: CalendarClock,
    permisos: [Permisos.ReservasGestionar],
  },
  {
    ruta: '/caja',
    etiqueta: 'Caja',
    icono: Wallet,
    permisos: [Permisos.CajaOperar, Permisos.PagosRegistrar, Permisos.CajaVerCierres],
  },
  {
    ruta: '/comprobantes',
    etiqueta: 'Comprobantes',
    icono: ReceiptText,
    permisos: [Permisos.ComprobantesEmitir, Permisos.ComprobantesAnular],
  },
  {
    ruta: '/carta',
    etiqueta: 'Carta',
    icono: BookOpen,
    permisos: [Permisos.CartaGestionar, Permisos.CartaDisponibilidad],
  },
  {
    ruta: '/inventario',
    etiqueta: 'Inventario',
    icono: Package,
    permisos: [Permisos.InventarioOperar, Permisos.InsumosGestionar],
  },
  { ruta: '/clientes', etiqueta: 'Clientes', icono: Users, permisos: [Permisos.ClientesGestionar] },
  {
    ruta: '/promociones',
    etiqueta: 'Promociones',
    icono: BadgePercent,
    permisos: [Permisos.PromocionesGestionar],
  },
  { ruta: '/reportes', etiqueta: 'Reportes', icono: ChartColumn, permisos: [Permisos.ReportesVer] },
  {
    ruta: '/administracion',
    etiqueta: 'Administración',
    icono: Settings,
    permisos: [
      Permisos.LocalesGestionar,
      Permisos.UsuariosGestionar,
      Permisos.RolesGestionar,
      Permisos.MesasGestionar,
    ],
  },
];

/** Las secciones que la sesión actual puede usar, en el orden del menú. Cocina, solo si el local usa su pantalla (RN-162). */
export function useSeccionesVisibles(): Seccion[] {
  const sesion = useSesion();
  const pantallaCocina = usePantallaCocina();
  return SECCIONES.filter(
    (s) =>
      (s.permisos.length === 0 || tieneAlguno(sesion, s.permisos)) &&
      (s.ruta !== '/cocina' || pantallaCocina),
  );
}
