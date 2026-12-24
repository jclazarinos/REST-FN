import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Building2, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { ErrorApi } from '@/api/error-api';
import {
  getApiEmpresa,
  getGetApiEmpresaQueryKey,
  usePutApiEmpresa,
} from '@/api/generado/endpoints/empresa/empresa';
import type { EmpresaDto } from '@/api/generado/modelos';
import {
  putApiEmpresaBodyDomicilioFiscalMax,
  putApiEmpresaBodyDomicilioFiscalMin,
  putApiEmpresaBodyNombreComercialMax,
  putApiEmpresaBodyRazonSocialMax,
  putApiEmpresaBodyRazonSocialMin,
} from '@/api/generado/zod/empresa/empresa.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { rucValido } from '@/compartido/documentos';
import { mostrarEnFormulario } from '@/compartido/errores';
import { formatearFechaHora } from '@/compartido/formato';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

/** La clave de la caché sin la etiqueta de tipo de orval: aquí el dato es `EmpresaDto | null` (null = sin configurar). */
const claveEmpresa = () => [...getGetApiEmpresaQueryKey()] as const;

/**
 * PA-12 · Ruta /administracion/empresa (locales.gestionar). La empresa que emite los comprobantes (CU-63, una sola,
 * RN-128): GET /api/empresa, donde un 404 significa "aún no configurada" (no es un error de pantalla), y PUT, que la crea
 * la primera vez y después la actualiza. Se copia en cada comprobante al emitirlo (RN-127).
 */
export function EmpresaPagina() {
  const empresa = useQuery<EmpresaDto | null>({
    queryKey: claveEmpresa(),
    queryFn: async ({ signal }) => {
      try {
        return await getApiEmpresa({ signal });
      } catch (error) {
        if (error instanceof ErrorApi && error.status === 404) return null;
        throw error;
      }
    },
  });

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <header className="flex items-start gap-3">
        <Button asChild variant="ghost" size="icon" aria-label="Volver a Administración">
          <Link to="/administracion">
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-semibold">Empresa emisora</h1>
          <p className="text-sm text-muted-foreground">
            Los datos que llevan las boletas y facturas de todas las sedes.
          </p>
        </div>
      </header>

      {empresa.isPending ? (
        <Skeleton className="h-96" />
      ) : falloLaCarga(empresa) ? (
        <EstadoDeError error={empresa.error} onReintentar={() => void empresa.refetch()} />
      ) : (
        // La key reinicia el formulario cuando la empresa se crea (pasa de "nueva" a su id).
        <Formulario key={empresa.data?.id ?? 'nueva'} empresa={empresa.data} />
      )}
    </main>
  );
}

const esquema = z.object({
  ruc: z
    .string()
    .trim()
    .regex(/^\d{11}$/, 'El RUC tiene 11 dígitos.')
    .refine(rucValido, 'El RUC no es válido: revisa el dígito verificador.'),
  razonSocial: z
    .string()
    .trim()
    .min(putApiEmpresaBodyRazonSocialMin, 'Escribe la razón social.')
    .max(putApiEmpresaBodyRazonSocialMax, `Hasta ${putApiEmpresaBodyRazonSocialMax} caracteres.`),
  nombreComercial: z
    .string()
    .trim()
    .max(
      putApiEmpresaBodyNombreComercialMax,
      `Hasta ${putApiEmpresaBodyNombreComercialMax} caracteres.`,
    ),
  domicilioFiscal: z
    .string()
    .trim()
    .min(putApiEmpresaBodyDomicilioFiscalMin, 'Escribe el domicilio fiscal completo.')
    .max(
      putApiEmpresaBodyDomicilioFiscalMax,
      `Hasta ${putApiEmpresaBodyDomicilioFiscalMax} caracteres.`,
    ),
});
type Valores = z.infer<typeof esquema>;
const CAMPOS = ['ruc', 'razonSocial', 'nombreComercial', 'domicilioFiscal'] as const;

function valoresDe(empresa: EmpresaDto | null): Valores {
  return {
    ruc: empresa?.ruc ?? '',
    razonSocial: empresa?.razonSocial ?? '',
    nombreComercial: empresa?.nombreComercial ?? '',
    domicilioFiscal: empresa?.domicilioFiscal ?? '',
  };
}

function Formulario({ empresa }: { empresa: EmpresaDto | null }) {
  const queryClient = useQueryClient();
  const form = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: valoresDe(empresa),
  });
  const guardar = usePutApiEmpresa({ mutation: { meta: { errorEnPantalla: true } } });
  const { errors, isDirty } = form.formState;

  const enviar = form.handleSubmit((v) =>
    guardar.mutate(
      { data: { ...v, nombreComercial: v.nombreComercial || null } },
      {
        onSuccess: (guardada) => {
          queryClient.setQueryData<EmpresaDto | null>(claveEmpresa(), guardada);
          form.reset(valoresDe(guardada));
          toast.success('Datos de la empresa guardados.');
        },
        // 409 (otro dueño la creó a la vez): el motivo va al formulario y RF-04 ya recarga las queries activas.
        onError: (error) => mostrarEnFormulario(error, form.setError, CAMPOS),
      },
    ),
  );

  return (
    <section className="space-y-5 rounded-lg border bg-card p-6">
      {empresa ? (
        <p className="text-sm text-muted-foreground">
          Última actualización: {formatearFechaHora(empresa.actualizadoEn ?? empresa.creadoEn)}
        </p>
      ) : (
        <p
          role="status"
          className="flex items-start gap-2 rounded-md border border-advertencia bg-card px-3 py-2 text-sm"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Aún no configuraste la empresa: los comprobantes se emiten sin el RUC ni la razón social
          del emisor.
        </p>
      )}

      <form onSubmit={enviar} noValidate className="space-y-4">
        <Campo id="ruc" etiqueta="RUC" error={errors.ruc?.message}>
          <Input
            id="ruc"
            inputMode="numeric"
            autoComplete="off"
            maxLength={11}
            autoFocus={!empresa}
            aria-invalid={!!errors.ruc}
            aria-describedby={errors.ruc ? 'ruc-error' : undefined}
            {...form.register('ruc')}
          />
        </Campo>
        <Campo id="razonSocial" etiqueta="Razón social" error={errors.razonSocial?.message}>
          <Input
            id="razonSocial"
            maxLength={putApiEmpresaBodyRazonSocialMax}
            aria-invalid={!!errors.razonSocial}
            aria-describedby={errors.razonSocial ? 'razonSocial-error' : undefined}
            {...form.register('razonSocial')}
          />
        </Campo>
        <Campo
          id="nombreComercial"
          etiqueta="Nombre comercial (opcional)"
          error={errors.nombreComercial?.message}
        >
          <Input
            id="nombreComercial"
            maxLength={putApiEmpresaBodyNombreComercialMax}
            aria-invalid={!!errors.nombreComercial}
            aria-describedby={errors.nombreComercial ? 'nombreComercial-error' : undefined}
            {...form.register('nombreComercial')}
          />
        </Campo>
        <Campo
          id="domicilioFiscal"
          etiqueta="Domicilio fiscal"
          error={errors.domicilioFiscal?.message}
        >
          <Input
            id="domicilioFiscal"
            maxLength={putApiEmpresaBodyDomicilioFiscalMax}
            aria-invalid={!!errors.domicilioFiscal}
            aria-describedby={errors.domicilioFiscal ? 'domicilioFiscal-error' : undefined}
            {...form.register('domicilioFiscal')}
          />
        </Campo>

        {errors.root && (
          <p
            role="alert"
            className="rounded-md border border-destructive bg-card px-3 py-2 text-sm text-destructive"
          >
            {errors.root.message}
          </p>
        )}

        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Building2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          Se copian en cada comprobante al emitirlo: los ya emitidos no cambian. La dirección de
          cada sede se toma de su local.
        </p>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={guardar.isPending || (!!empresa && !isDirty)}
        >
          {guardar.isPending ? 'Guardando…' : 'Guardar'}
        </Button>
      </form>
    </section>
  );
}

function Campo({
  id,
  etiqueta,
  error,
  children,
}: {
  id: string;
  etiqueta: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
