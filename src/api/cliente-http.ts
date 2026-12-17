import { config } from '@/compartido/config';
import { ErrorApi, type ProblemDetails } from './error-api';

/**
 * Lo que el cliente necesita de la sesión, sin conocer el módulo auth: api/ es la capa más baja y no
 * depende de ningún feature. app/ lo configura al arrancar (ver app/configurar.ts), como en el backend
 * Application define IUsuarioActual e Infrastructure lo implementa.
 */
export interface OpcionesClienteHttp {
  obtenerToken: () => string | null;
  /** RF-02: renueva la sesión tras un 401 (un solo refresh compartido). Recibe el token rechazado. */
  renovarSesion: (tokenRechazado: string) => Promise<'renovada' | 'fallida'>;
}

let opcionesCliente: OpcionesClienteHttp = {
  obtenerToken: () => null,
  renovarSesion: async () => 'fallida',
};

export function configurarClienteHttp(opciones: OpcionesClienteHttp) {
  opcionesCliente = opciones;
}

/** Rutas donde un 401 es la respuesta real (credenciales o refresh inválidos): nunca disparan una renovación. */
const RUTAS_DE_SESION = /^\/api\/auth\/(login|refresh|cambiar-local|logout)\b/;

/**
 * Mutator de orval: TODAS las llamadas generadas pasan por aquí (RF-05).
 * URL base, JSON, errores tipados, el access token (RF-01) y, ante un 401, la renovación de la sesión
 * con un reintento ÚNICO de la petición (RF-02).
 */
export async function clienteHttp<T>(url: string, opciones: RequestInit = {}): Promise<T> {
  const autorizacionPropia = new Headers(opciones.headers).has('Authorization');
  const token = autorizacionPropia ? null : opcionesCliente.obtenerToken();

  const respuesta = await enviar(url, opciones, token);

  if (respuesta.status === 401 && token && !RUTAS_DE_SESION.test(url)) {
    if ((await opcionesCliente.renovarSesion(token)) === 'renovada') {
      // Reintento único: si vuelve a fallar, el error sube tal cual (no hay bucle).
      return procesar<T>(await enviar(url, opciones, opcionesCliente.obtenerToken()));
    }
  }
  return procesar<T>(respuesta);
}

async function enviar(url: string, opciones: RequestInit, token: string | null): Promise<Response> {
  const headers = new Headers(opciones.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (opciones.body && !(opciones.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json, application/problem+json');

  try {
    return await fetch(`${config.apiUrl}${url}`, { ...opciones, headers });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e; // TanStack Query canceló
    throw new ErrorApi(0, undefined, 'No hay conexión con el servidor.');
  }
}

async function procesar<T>(respuesta: Response): Promise<T> {
  const cuerpo = await leerCuerpo(respuesta);
  if (!respuesta.ok) {
    throw new ErrorApi(respuesta.status, esProblema(cuerpo) ? cuerpo : undefined);
  }
  return cuerpo as T;
}

async function leerCuerpo(respuesta: Response): Promise<unknown> {
  if (respuesta.status === 204) return undefined;
  const texto = await respuesta.text();
  if (!texto) return undefined;
  const tipo = respuesta.headers.get('Content-Type') ?? '';
  return tipo.includes('json') ? JSON.parse(texto) : texto;
}

function esProblema(valor: unknown): valor is ProblemDetails {
  return typeof valor === 'object' && valor !== null && ('title' in valor || 'status' in valor);
}

/** orval usa estos tipos en los hooks generados: el error de toda query/mutation es ErrorApi. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- orval exige la firma genérica
export type ErrorType<_Error> = ErrorApi;
export type BodyType<Cuerpo> = Cuerpo;

export default clienteHttp;
