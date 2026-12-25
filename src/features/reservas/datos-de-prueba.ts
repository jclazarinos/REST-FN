import type { MesaDto, ReservaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';

export const urlReservas = `${config.apiUrl}/api/reservas`;
export const urlMesas = `${config.apiUrl}/api/mesas`;

/** 24/12/2026 a las 18:00 en Lima: "ahora" en los tests del módulo. */
export const AHORA = new Date('2026-12-24T23:00:00Z');
export const HOY = '2026-12-24';

/** Una reserva de hoy a las 20:00 (de Lima), de 2 horas, en la mesa 4. */
export function reserva(cambios: Partial<ReservaDto> = {}): ReservaDto {
  return {
    id: 'res-1',
    clienteId: 'cli-1',
    cliente: 'Rosa Quispe',
    clienteTelefono: '987654321',
    mesaId: 'mesa-4',
    mesaNumero: 4,
    fecha: HOY,
    hora: '20:00:00',
    inicio: '2026-12-25T01:00:00Z',
    fin: '2026-12-25T03:00:00Z',
    personas: 4,
    estado: 'Pendiente',
    nota: null,
    motivoCancelacion: null,
    pedidoId: null,
    creadoEn: '2026-12-20T15:00:00Z',
    version: 7,
    ...cambios,
  };
}

export function mesa(numero: number, cambios: Partial<MesaDto> = {}): MesaDto {
  return {
    id: `mesa-${numero}`,
    numero,
    capacidad: 4,
    zona: null,
    activa: true,
    pedidoActivoId: null,
    pedidoActivo: null,
    proximaReserva: null,
    ocupada: false,
    version: 7,
    ...cambios,
  };
}
