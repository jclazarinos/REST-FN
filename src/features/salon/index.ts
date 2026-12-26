// Puerta pública del módulo salon (Frontend: Salón): las pantallas que app/ monta en sus rutas.
export { PlanoSalonPagina } from './paginas/plano-salon-pagina';
export { ComandaPagina } from './paginas/comanda-pagina';
export { PedidosDeHoyPagina } from './paginas/pedidos-de-hoy-pagina';
// La carta de hoy y los platos por enviar (RF-07): Registrar delivery (PA-21) toma el pedido igual que la comanda.
export { useAgotados } from './agotados';
export { aDetalles, useBorrador } from './borrador';
export { CartaDelDia } from './componentes/carta-del-dia';
export { PorEnviar } from './componentes/por-enviar';
// Registrar una llegada (PA-48) elige entre las mesas libres igual que cambiar de mesa.
export { MesasLibres } from './componentes/mesas-libres';
export { DialogoConfirmacion } from './componentes/dialogo-confirmacion';
export { PlatosEnviados } from './componentes/platos-enviados';
// La comanda impresa (PA-61): la impresora va en el armazón; Delivery también envía y reimprime.
export { imprimirLoEnviado } from './comandas';
export { ImpresoraDeComandas } from './componentes/impresora-de-comandas';
export { ReimprimirComandas } from './componentes/reimprimir-comandas';
// Las mesas del local (PA-34) se agrupan igual que en el plano.
export { agruparPorZona } from './zonas';
