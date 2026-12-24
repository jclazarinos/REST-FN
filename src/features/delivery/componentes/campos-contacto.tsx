import { useFormContext } from 'react-hook-form';
import type { Contacto } from '../contacto';
import { CampoTexto } from '@/components/campo-texto';

/** Los cuatro datos de contacto, iguales al registrar (PA-21) y al corregir (PA-22). Van dentro de un <FormProvider>. */
export function CamposContacto() {
  const {
    register,
    formState: { errors },
  } = useFormContext<Contacto>();
  return (
    <>
      <CampoTexto
        etiqueta="Dirección"
        error={errors.direccion?.message}
        {...register('direccion')}
      />
      <CampoTexto
        etiqueta="Referencia (opcional)"
        placeholder="Puerta verde, frente al parque"
        error={errors.referencia?.message}
        {...register('referencia')}
      />
      <CampoTexto
        etiqueta="Nombre"
        error={errors.nombreContacto?.message}
        {...register('nombreContacto')}
      />
      <CampoTexto
        etiqueta="Teléfono"
        type="tel"
        error={errors.telefonoContacto?.message}
        {...register('telefonoContacto')}
      />
    </>
  );
}
