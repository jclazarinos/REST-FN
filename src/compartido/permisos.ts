/**
 * RF-03: espejo de `Domain/Seguridad/Permisos.cs` del backend (mismos códigos que viajan en el claim `perm` del JWT).
 * Las secciones y rutas se muestran por PERMISO, nunca por nombre de rol: los roles son datos que los dueños editan.
 * Ocultar no es proteger: el backend sigue siendo el guardián, y su 403 se muestra como "sin permiso".
 *
 * Al agregar un permiso en el backend (constante + Permisos.Catalogo), agrégalo aquí con el mismo código.
 */
export const Permisos = {
  // Acceso
  LocalesGestionar: 'locales.gestionar',
  UsuariosGestionar: 'usuarios.gestionar',
  RolesGestionar: 'roles.gestionar',
  // Carta
  CartaGestionar: 'carta.gestionar',
  CartaDisponibilidad: 'carta.disponibilidad',
  // Salón y pedidos
  MesasGestionar: 'mesas.gestionar',
  PedidosCrear: 'pedidos.crear',
  PedidosVerTodos: 'pedidos.ver_todos',
  PedidosCancelar: 'pedidos.cancelar',
  PedidosAnularPlato: 'pedidos.anular_plato',
  PedidosAplicarDescuento: 'pedidos.aplicar_descuento',
  // Cocina y delivery
  CocinaVer: 'cocina.ver',
  CocinaActualizar: 'cocina.actualizar',
  DeliveryGestionar: 'delivery.gestionar',
  // Caja y comprobantes
  CajaOperar: 'caja.operar',
  CajaVerCierres: 'caja.ver_cierres',
  PagosRegistrar: 'pagos.registrar',
  PagosAnular: 'pagos.anular',
  CuentasDividir: 'cuentas.dividir',
  ComprobantesEmitir: 'comprobantes.emitir',
  ComprobantesAnular: 'comprobantes.anular',
  // Gestión
  ReportesVer: 'reportes.ver',
  // Fase 2
  ClientesGestionar: 'clientes.gestionar',
  PromocionesGestionar: 'promociones.gestionar',
  PromocionesAplicar: 'promociones.aplicar',
  ReservasGestionar: 'reservas.gestionar',
  // Inventario
  InsumosGestionar: 'insumos.gestionar',
  InventarioOperar: 'inventario.operar',
} as const;

export type Permiso = (typeof Permisos)[keyof typeof Permisos];
