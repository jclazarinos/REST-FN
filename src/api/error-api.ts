/** Cuerpo de error del backend (RFC 9457). `errors` llega en los 400 de validación. */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string[]>;
  [extension: string]: unknown;
}

/**
 * Error de toda llamada al backend que no responda 2xx. Status 0 = sin respuesta (red caída, CORS).
 * RF-04 lo traduce en un solo lugar (compartido/errores.ts y app/query-client.ts); las pantallas no hacen try/catch.
 */
export class ErrorApi extends Error {
  readonly status: number;
  readonly problema?: ProblemDetails;

  constructor(status: number, problema?: ProblemDetails, mensaje?: string) {
    super(mensaje ?? problema?.detail ?? problema?.title ?? `Error HTTP ${status}`);
    this.name = 'ErrorApi';
    this.status = status;
    this.problema = problema;
  }
}
