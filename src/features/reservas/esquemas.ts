import { z } from 'zod';
import type { MesaDto, ReservaDto } from '@/api/generado/modelos';
import {
  postApiReservasBodyDuracionMinutosMax as DURACION_MAXIMA,
  postApiReservasBodyDuracionMinutosMin as DURACION_MINIMA,
  postApiReservasBodyNotaMax as NOTA_MAXIMA,
  postApiReservasBodyPersonasMax as PERSONAS_MAXIMO,
} from '@/api/generado/zod/reservas/reservas.zod';
import {
  contarPersonas,
  formatearHora,
  hoyEnLima,
  instanteDeLima,
  leerDia,
} from '@/compartido/formato';
import { estaActiva } from './estados';

export interface ClienteElegido {
  id: string;
  nombre: string;
  telefono: string | null;
}

const esHora = (hora: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);

export const esquemaReserva = z
  .object({
    cliente: z.custom<ClienteElegido | null>(),
    fecha: z.string(),
    hora: z.string(),
    personas: z.string().trim(),
    /** '' = la duración habitual, que pone el backend. */
    duracion: z.string(),
    /** '' = sin mesa. */
    mesaId: z.string(),
    nota: z.string().trim().max(NOTA_MAXIMA, `Hasta ${NOTA_MAXIMA} caracteres.`),
  })
  .superRefine((v, ctx) => {
    const marcar = (campo: keyof typeof v, message: string) =>
      ctx.addIssue({ code: 'custom', path: [campo], message });
    if (!v.cliente) marcar('cliente', 'Elige para quién es la reserva.');
    const personas = /^\d+$/.test(v.personas) ? Number(v.personas) : 0;
    if (personas < 1 || personas > PERSONAS_MAXIMO) {
      marcar('personas', `Escribe cuántas personas son, de 1 a ${PERSONAS_MAXIMO}.`);
    }
    const fechaValida = leerDia(v.fecha, '') !== '';
    if (!fechaValida) marcar('fecha', 'Elige el día.');
    if (!esHora(v.hora)) marcar('hora', 'Elige la hora.');
    else if (fechaValida && instanteDeLima(v.fecha, v.hora) <= new Date()) {
      if (v.fecha < hoyEnLima()) marcar('fecha', 'Ese día ya pasó.');
      else marcar('hora', 'Esa hora ya pasó.');
    }
  });
export type ValoresReserva = z.output<typeof esquemaReserva>;

const minutosDe = (r: ReservaDto) =>
  Math.round((new Date(r.fin).getTime() - new Date(r.inicio).getTime()) / 60_000);

/** Lo que se escribe en el formulario a partir de una reserva (null: una nueva, para `dia`). */
export function escritoDe(r: ReservaDto | null, dia = ''): ValoresReserva {
  return {
    cliente: r ? { id: r.clienteId, nombre: r.cliente, telefono: r.clienteTelefono } : null,
    fecha: r?.fecha ?? dia,
    hora: r?.hora.slice(0, 5) ?? '',
    personas: r ? String(r.personas) : '',
    duracion: r ? String(minutosDe(r)) : '',
    mesaId: r?.mesaId ?? '',
    nota: r?.nota ?? '',
  };
}

/** El cuerpo del POST y del PUT (que además lleva la versión). */
export function cuerpoDe(v: ValoresReserva) {
  return {
    clienteId: v.cliente!.id,
    fecha: v.fecha,
    hora: v.hora,
    personas: Number(v.personas),
    mesaId: v.mesaId || null,
    // El PUT reemplaza los datos: al editar va siempre la actual, porque omitirla la devolvería a la habitual.
    duracionMinutos: v.duracion ? Number(v.duracion) : null,
    nota: v.nota || null,
  };
}

/** 90 → "1 h 30 min". */
export function formatearDuracion(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return [horas > 0 && `${horas} h`, resto > 0 && `${resto} min`].filter(Boolean).join(' ');
}

/** Cada media hora entre los límites del backend, más la actual si es otra (la API acepta cualquier minuto). */
export function duraciones(actual: string): number[] {
  const opciones = new Set<number>(actual ? [Number(actual)] : []);
  for (let m = DURACION_MINIMA; m <= DURACION_MAXIMA; m += 30) opciones.add(m);
  return [...opciones].sort((a, b) => a - b);
}

export interface OpcionDeMesa {
  id: string;
  numero: number;
  capacidad: number;
  zona: string | null;
  /** Por qué no se puede elegir. */
  impide?: string;
  /** Se puede, pero conviene saberlo. */
  aviso?: string;
}

/**
 * Qué mesas sirven para esa hora y esas personas, con las reservas de ese día. Con la duración habitual no se sabe a qué
 * hora termina (la pone el backend): solo se descarta lo que choca seguro, con la duración mínima, y del resto se avisa.
 * Es una ayuda: quien garantiza que no se crucen es el backend (RN-108, 409).
 */
export function opcionesDeMesa(
  mesas: MesaDto[],
  reservas: ReservaDto[],
  v: Pick<ValoresReserva, 'fecha' | 'hora' | 'duracion' | 'personas'>,
  propiaId?: string,
): OpcionDeMesa[] {
  const inicio =
    leerDia(v.fecha, '') && esHora(v.hora) ? instanteDeLima(v.fecha, v.hora).getTime() : null;
  const fin = inicio === null ? null : inicio + (Number(v.duracion) || DURACION_MINIMA) * 60_000;
  const personas = Number(v.personas) || 0;

  return mesas
    .filter((m) => m.activa)
    .map(({ id, numero, capacidad, zona }) => {
      const mesa = { id, numero, capacidad, zona };
      if (personas > capacidad)
        return { ...mesa, impide: `solo para ${contarPersonas(capacidad)}` };
      if (inicio === null || fin === null) return mesa;
      const suyas = reservas
        .filter((r) => r.mesaId === id && r.id !== propiaId && estaActiva(r))
        .sort((a, b) => a.inicio.localeCompare(b.inicio));
      const cruce = suyas.find(
        (r) => new Date(r.inicio).getTime() < fin && inicio < new Date(r.fin).getTime(),
      );
      if (cruce) {
        return {
          ...mesa,
          impide: `reservada de ${formatearHora(cruce.inicio)} a ${formatearHora(cruce.fin)}`,
        };
      }
      const despues = suyas.find((r) => new Date(r.inicio).getTime() >= fin);
      return despues
        ? { ...mesa, aviso: `reservada desde las ${formatearHora(despues.inicio)}` }
        : mesa;
    });
}
