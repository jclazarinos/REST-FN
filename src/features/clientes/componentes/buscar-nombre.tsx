import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { getGetApiDocumentosTipoNumeroQueryOptions } from '@/api/generado/endpoints/documentos/documentos';
import type { TipoDocumentoCliente } from '@/api/generado/modelos';
import { mensajeDeError } from '@/compartido/errores';
import { Permisos } from '@/compartido/permisos';
import { Aviso } from '@/components/aviso';
import { Button } from '@/components/ui/button';
import { tieneAlguno, useSesion } from '@/features/auth';
import { FORMATO, seConsulta, type ValoresCliente } from '../esquemas';

/** CU-38: trae el nombre del DNI o RUC. El endpoint exige comprobantes.emitir; sin él, lo completa el guardado (RN-102). */
export function BuscarNombre({ form }: { form: UseFormReturn<ValoresCliente> }) {
  const queryClient = useQueryClient();
  const puede = tieneAlguno(useSesion(), [Permisos.ComprobantesEmitir]);
  const [tipoDoc, escrito] = useWatch({ control: form.control, name: ['tipoDoc', 'numDoc'] });
  const numero = escrito.trim();
  const consulta = useMutation({
    mutationFn: (d: { tipo: TipoDocumentoCliente; numero: string }) =>
      queryClient.fetchQuery(getGetApiDocumentosTipoNumeroQueryOptions(d.tipo, d.numero)),
    meta: { errorEnPantalla: true },
    onSuccess: (doc, pedido) => {
      // Si mientras tanto cambió el documento, ese nombre ya no es el suyo.
      const actual = form.getValues();
      if (actual.tipoDoc !== pedido.tipo || actual.numDoc.trim() !== pedido.numero) return;
      form.setValue('nombres', doc.nombre, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      });
    },
  });
  if (!puede || tipoDoc === 'Ninguno' || !seConsulta(tipoDoc)) return null;

  // Los avisos son del documento consultado: al cambiarlo dejan de valer.
  const esDeEste = consulta.variables?.tipo === tipoDoc && consulta.variables.numero === numero;
  const avisos =
    esDeEste && consulta.data
      ? [
          ...consulta.data.alertas,
          ...(consulta.data.desactualizado ? ['Dato del padrón posiblemente desactualizado.'] : []),
        ]
      : [];
  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        disabled={consulta.isPending || !FORMATO[tipoDoc].valido(numero)}
        onClick={() => consulta.mutate({ tipo: tipoDoc, numero })}
      >
        {consulta.isPending ? 'Buscando…' : 'Buscar nombre'}
      </Button>
      {avisos.map((a) => (
        <Aviso key={a}>{a}</Aviso>
      ))}
      {esDeEste && consulta.isError && (
        <p role="alert" className="text-sm text-destructive">
          {mensajeDeError(consulta.error, {
            porCodigo: {
              404: 'No se encontró ese documento: revisa el número o escribe el nombre a mano.',
              503: 'No se pudo consultar el documento: escribe el nombre a mano.',
            },
          })}
        </p>
      )}
    </div>
  );
}
