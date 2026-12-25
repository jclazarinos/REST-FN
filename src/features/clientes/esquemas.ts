import { z } from 'zod';
import type { ClienteDto, TipoDocumentoCliente } from '@/api/generado/modelos';
import {
  postApiClientesBodyEmailMax,
  postApiClientesBodyNombresMax,
  postApiClientesBodyNumDocMax,
  postApiClientesBodyTelefonoMax,
} from '@/api/generado/zod/clientes/clientes.zod';
import { rucValido } from '@/compartido/documentos';
import { hoyEnLima } from '@/compartido/formato';
import type { Usuario } from './componentes/usuario-vinculado';

/** RN-54, la misma forma que exige el backend (FormatoDocumento). */
export const FORMATO: Record<
  Exclude<TipoDocumentoCliente, 'Ninguno'>,
  { valido: (numero: string) => boolean; error: string }
> = {
  DNI: { valido: (n) => /^\d{8}$/.test(n), error: 'Un DNI tiene 8 dígitos.' },
  RUC: { valido: rucValido, error: 'Ese RUC no es válido: revisa sus 11 dígitos.' },
  CE: {
    valido: (n) => /^[a-z\d]{1,12}$/i.test(n),
    error: 'Un carné de extranjería tiene hasta 12 letras o números.',
  },
};

/** RN-102: solo de un DNI o un RUC se puede averiguar el nombre. */
export const seConsulta = (tipo: TipoDocumentoCliente) => tipo === 'DNI' || tipo === 'RUC';

const texto = (maximo: number) => z.string().trim().max(maximo, `Hasta ${maximo} caracteres.`);

export const esquemaCliente = z
  .object({
    tipo: z.enum(['Cliente', 'Colaborador']),
    tipoDoc: z.enum(['Ninguno', 'DNI', 'RUC', 'CE']),
    numDoc: texto(postApiClientesBodyNumDocMax),
    nombres: texto(postApiClientesBodyNombresMax),
    telefono: texto(postApiClientesBodyTelefonoMax),
    email: texto(postApiClientesBodyEmailMax),
    aceptaPromociones: z.boolean(),
    fechaNacimiento: z.string(),
    usuario: z.custom<Usuario | null>(),
  })
  .superRefine((v, ctx) => {
    const marcar = (campo: keyof typeof v, message: string) =>
      ctx.addIssue({ code: 'custom', path: [campo], message });
    if (v.tipoDoc !== 'Ninguno' && !FORMATO[v.tipoDoc].valido(v.numDoc)) {
      marcar('numDoc', FORMATO[v.tipoDoc].error);
    }
    if (!v.nombres && !seConsulta(v.tipoDoc)) marcar('nombres', 'Escribe el nombre del cliente.');
    if (v.email && !/^[^\s@]+@[^\s@]+$/.test(v.email)) marcar('email', 'Ese correo no es válido.');
    // RN-99. Un teléfono de solo separadores no es un teléfono (RN-143).
    if (v.aceptaPromociones && !v.telefono.replace(/[\s()-]/g, '') && !v.email) {
      marcar('telefono', 'Para enviarle promociones escribe un teléfono o un correo.');
    }
    if (v.aceptaPromociones && v.fechaNacimiento > hoyEnLima()) {
      marcar('fechaNacimiento', 'La fecha de nacimiento no puede ser futura.');
    }
  });
export type ValoresCliente = z.output<typeof esquemaCliente>;

/** Lo que se escribe en el formulario a partir de una ficha (null: una nueva). */
export function escritoDe(c: ClienteDto | null): ValoresCliente {
  return {
    tipo: c?.tipo ?? 'Cliente',
    tipoDoc: c ? (c.tipoDoc ?? 'Ninguno') : 'DNI',
    numDoc: c?.numDoc ?? '',
    nombres: c?.nombres ?? '',
    telefono: c?.telefono ?? '',
    email: c?.email ?? '',
    aceptaPromociones: c?.aceptaPromociones ?? false,
    fechaNacimiento: c?.fechaNacimiento ?? '',
    usuario: c?.usuarioId ? { id: c.usuarioId, nombre: c.usuario ?? 'Usuario vinculado' } : null,
  };
}

/** El cuerpo del POST y del PUT (que además lleva la versión). */
export function cuerpoDe(v: ValoresCliente) {
  const conDocumento = v.tipoDoc !== 'Ninguno';
  return {
    tipo: v.tipo,
    tipoDoc: conDocumento ? v.tipoDoc : null,
    numDoc: conDocumento ? v.numDoc : null,
    nombres: v.nombres || null, // con DNI o RUC lo completa el backend (RN-102)
    telefono: v.telefono || null,
    email: v.email || null,
    aceptaPromociones: v.aceptaPromociones,
    fechaNacimiento: (v.aceptaPromociones && v.fechaNacimiento) || null,
    // El PUT reemplaza la ficha: omitirlo lo desvincularía, también cuando guarda quien no puede elegirlo.
    usuarioId: v.tipo === 'Colaborador' ? (v.usuario?.id ?? null) : null,
  };
}
