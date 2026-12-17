import { configurarClienteHttp } from '@/api/cliente-http';
import { accessToken, renovarSesion } from '@/features/auth';

/**
 * Conecta las piezas al arrancar (main.tsx y el setup de los tests): app/ es el único que conoce
 * a la vez el cliente HTTP y los módulos de features/.
 */
export function configurarApp() {
  configurarClienteHttp({ obtenerToken: accessToken, renovarSesion });
}
