import { config } from '@/compartido/config';
import { ErrorApi, type ProblemDetails } from './error-api';

/**
 * Lo que el cliente necesita de la sesión, sin conocer el módulo auth: api/ es la capa más baja y no
 * depende de ningún feature. app/ lo configura al arrancar (ver app/configurar.ts), como en el backend
 * Application define IUsuarioActual e Infrastructure lo implementa.
 * RF-02 agregará aquí `refrescar`.
 */
export interface OpcionesClienteHttp {
  obtenerToken: () => string | null;
}

let opcionesCliente: OpcionesClienteHttp = { obtenerToken: () => null };

export function configurarClienteHttp(opciones: OpcionesClienteHttp) {
  opcionesCliente = opciones;
}

/**
 * Mutator de orval: TODAS las llamadas generadas pasan por aquí (RF-05).
 * URL base, JSON, errores tipados y el access token (RF-01).
 * Pendiente aquí mismo, RF-02: ante 401, esperar un refresh compartido y reintentar una sola vez.
 */
export async function clienteHttp<T>(url: string, opciones: RequestInit = {}): Promise<T> {
  const headers = new Headers(opciones.headers);
  const token = opcionesCliente.obtenerToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (opciones.body && !(opciones.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json, application/problem+json');

  let respuesta: Response;
  try {
    respuesta = await fetch(`${config.apiUrl}${url}`, { ...opciones, headers });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e; // TanStack Query canceló
    throw new ErrorApi(0, undefined, 'No hay conexión con el servidor.');
  }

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
