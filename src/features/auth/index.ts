// Puerta pública del módulo auth: lo que otros módulos y app/ pueden usar.
// Fuera de features/auth nadie importa un archivo interno (lo impide ESLint).
export { ElegirLocalPagina } from './paginas/elegir-local-pagina';
export { LoginPagina } from './paginas/login-pagina';
export { MiCuentaPagina } from './paginas/mi-cuenta-pagina';
export { tieneAlguno, tienePermiso, useTienePermiso } from './permisos';
export { renovarSesion, type ResultadoRenovacion } from './renovacion';
export { RutaProtegida, SinPermiso } from './ruta-protegida';
export { salir, useSalir } from './salir';
export {
  accessToken,
  cerrarSesion,
  fueCierreVoluntario,
  iniciarSesion,
  refreshToken,
  reiniciarSesionDePrueba,
  sesionActual,
  suscribirSesion,
  usePantallaCocina,
  useSesion,
  type Sesion,
} from './sesion';
