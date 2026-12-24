import { z } from 'zod';
import {
  postApiDeliveryBodyDireccionMax as DIRECCION_MAXIMA,
  postApiDeliveryBodyNombreContactoMax as NOMBRE_MAXIMO,
  postApiDeliveryBodyReferenciaMax as REFERENCIA_MAXIMA,
  postApiDeliveryBodyTelefonoContactoRegExp as FORMATO_TELEFONO,
} from '@/api/generado/zod/delivery/delivery.zod';

const hasta = (n: number) => `Hasta ${n} caracteres.`;

/**
 * Los datos de contacto de una entrega (CU-25, CU-45): se piden al registrar y se corrigen mientras no sale. Los límites
 * y el formato del teléfono vienen del contrato; aquí se exige además texto real (el backend rechaza solo espacios).
 */
export const esquemaContacto = z.object({
  direccion: z
    .string()
    .trim()
    .min(1, 'Escribe la dirección de entrega.')
    .max(DIRECCION_MAXIMA, hasta(DIRECCION_MAXIMA)),
  referencia: z.string().trim().max(REFERENCIA_MAXIMA, hasta(REFERENCIA_MAXIMA)),
  nombreContacto: z
    .string()
    .trim()
    .min(1, 'Escribe a nombre de quién va.')
    .max(NOMBRE_MAXIMO, hasta(NOMBRE_MAXIMO)),
  telefonoContacto: z
    .string()
    .trim()
    .min(1, 'Escribe un teléfono de contacto.')
    .regex(FORMATO_TELEFONO, 'Solo dígitos, espacios y un + al inicio (de 6 a 20).'),
});

export type Contacto = z.output<typeof esquemaContacto>;

export const CAMPOS_CONTACTO = [
  'direccion',
  'referencia',
  'nombreContacto',
  'telefonoContacto',
] as const;

export const CONTACTO_VACIO: Contacto = {
  direccion: '',
  referencia: '',
  nombreContacto: '',
  telefonoContacto: '',
};
