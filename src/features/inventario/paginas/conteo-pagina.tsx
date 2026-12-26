import { useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
  useGetApiInventarioInsumos,
  usePostApiInventarioConteos,
} from '@/api/generado/endpoints/inventario/inventario';
import type { InsumoDto } from '@/api/generado/modelos';
import {
  postApiInventarioConteosBodyMotivoMax,
  postApiInventarioConteosBodyMotivoMin,
} from '@/api/generado/zod/inventario/inventario.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { mensajeDeError } from '@/compartido/errores';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { AvisoAlSalir } from '@/components/aviso-al-salir';
import { CampoTexto } from '@/components/campo-texto';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import { EstadoDeError } from '@/components/estado-de-error';
import { Paginas } from '@/components/paginas';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CANTIDAD_INVALIDA, conUnidad, leerCantidad, restarCantidad } from '../cantidades';
import { CampoCantidad } from '../componentes/campo-cantidad';
import { Pagina } from '../componentes/pagina';
import { useInvalidarInventario } from '../consultas';

const TAMANO_PAGINA = 50;

/** Lo escrito y el stock que se veía al escribirlo (RN-159): si después cambió, ese conteo ya no vale. */
type Contado = { texto: string; visto: number };

/**
 * PA-59 · Ruta /inventario/conteo (inventario.operar). Se cuenta lo que se quiera; lo que queda en blanco no cambia. La
 * lista no se recarga al volver a la pestaña: el stock que se compara es el que estaba a la vista al contar.
 */
export function ConteoPagina() {
  const { pagina, irAPagina } = useFiltrosUrl<never>();
  const insumos = useGetApiInventarioInsumos(
    { Pagina: pagina, Tamano: TAMANO_PAGINA, SoloActivos: true },
    { query: { gcTime: 0, staleTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false } },
  );

  return (
    <Pagina titulo="Conteo físico" volverA="/inventario" volver="Volver al inventario">
      {insumos.isPending ? (
        <Skeleton className="h-96" />
      ) : falloLaCarga(insumos) ? (
        <EstadoDeError error={insumos.error} onReintentar={() => void insumos.refetch()} />
      ) : insumos.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {pagina > 1 ? 'No hay más insumos en esta página.' : 'Aún no hay insumos que contar.'}
        </p>
      ) : (
        <FormularioConteo
          key={pagina}
          insumos={insumos.data.items}
          paginas={
            <Paginas
              pagina={pagina}
              total={insumos.data.total}
              tamano={TAMANO_PAGINA}
              onIr={irAPagina}
            />
          }
          hayMasPaginas={insumos.data.total > TAMANO_PAGINA}
        />
      )}
    </Pagina>
  );
}

function FormularioConteo({
  insumos,
  paginas,
  hayMasPaginas,
}: {
  insumos: InsumoDto[];
  paginas: React.ReactNode;
  hayMasPaginas: boolean;
}) {
  const invalidar = useInvalidarInventario();
  const enviando = useRef(false);
  const [contados, setContados] = useState<Record<string, Contado>>({});
  const [motivo, setMotivo] = useState('');
  const [revisado, setRevisado] = useState(false); // los errores se muestran desde el primer intento de guardar
  const [rechazo, setRechazo] = useState<string | null>(null);
  const contar = usePostApiInventarioConteos({ mutation: { meta: { errorEnPantalla: true } } });

  const lineas = insumos.flatMap((insumo) => {
    const c = contados[insumo.id];
    return c?.texto.trim() ? [{ insumo, ...c, cantidad: leerCantidad(c.texto) }] : [];
  });
  const cambiaron = lineas.some((l) => l.insumo.stock !== l.visto);
  const motivoValido = motivo.trim().length >= postApiInventarioConteosBodyMotivoMin;
  const hay = lineas.length > 0;

  function guardar(e: FormEvent) {
    e.preventDefault();
    setRevisado(true);
    const validas = lineas.flatMap(({ insumo, visto, cantidad }) =>
      cantidad === null ? [] : [{ insumoId: insumo.id, contado: cantidad, stockVisto: visto }],
    );
    if (enviando.current || !motivoValido || validas.length !== lineas.length) return;
    enviando.current = true;
    setRechazo(null);
    contar.mutate(
      { data: { motivo: motivo.trim(), lineas: validas } },
      {
        onSuccess: (ajustes) => {
          setContados({});
          setMotivo('');
          setRevisado(false);
          invalidar();
          toast.success(
            ajustes.length === 0
              ? 'Todo lo contado coincide con el sistema.'
              : ajustes.length === 1
                ? 'Conteo guardado: 1 insumo corregido.'
                : `Conteo guardado: ${ajustes.length} insumos corregidos.`,
          );
        },
        onError: (error) => setRechazo(mensajeDeError(error)),
        onSettled: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <form noValidate aria-label="Conteo" className="space-y-5" onSubmit={guardar}>
      <p className="text-sm text-muted-foreground">
        Escribe cuánto hay de verdad. Lo que dejes en blanco no cambia.
      </p>
      <ul aria-label="Insumos por contar" className="divide-y rounded-lg border bg-card px-4">
        {insumos.map((i) => (
          <li key={i.id} className="py-4">
            <FilaConteo
              insumo={i}
              contado={contados[i.id]}
              revisado={revisado}
              onCambiar={(texto) =>
                setContados((c) => ({ ...c, [i.id]: { texto, visto: i.stock } }))
              }
            />
          </li>
        ))}
      </ul>
      {hay && hayMasPaginas ? (
        <p className="text-sm text-muted-foreground">
          Guarda este conteo para pasar a otra página.
        </p>
      ) : (
        paginas
      )}

      <div className="space-y-4 rounded-lg border bg-card p-4">
        <CampoTexto
          etiqueta="Motivo"
          placeholder="Conteo del lunes"
          maxLength={postApiInventarioConteosBodyMotivoMax}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          error={revisado && !motivoValido ? 'Escribe el motivo del conteo.' : undefined}
        />
        <ErrorDeFormulario
          mensaje={
            rechazo ??
            (cambiaron
              ? 'Hay insumos cuyo stock cambió: vuelve a contarlos o bórralos.'
              : undefined)
          }
        />
        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={!hay || cambiaron || contar.isPending}
        >
          {contar.isPending ? 'Guardando…' : 'Guardar conteo'}
        </Button>
      </div>
      <AvisoAlSalir
        hay={hay}
        hayAhora={() => hay}
        titulo="El conteo no está guardado"
        accion="Salir sin guardar"
      />
    </form>
  );
}

function FilaConteo({
  insumo: i,
  contado,
  revisado,
  onCambiar,
}: {
  insumo: InsumoDto;
  contado: Contado | undefined;
  revisado: boolean;
  onCambiar: (texto: string) => void;
}) {
  const texto = contado?.texto ?? '';
  const cantidad = leerCantidad(texto);
  const cambio = !!texto.trim() && contado?.visto !== i.stock;
  const diferencia = cantidad === null ? null : restarCantidad(cantidad, i.stock);
  return (
    <div
      role="group"
      aria-label={i.nombre}
      className="grid items-start gap-x-4 gap-y-2 sm:grid-cols-[1fr_12rem]"
    >
      <div className="min-w-0 space-y-1 break-words">
        <p className="font-medium">{i.nombre}</p>
        <p className="text-sm text-muted-foreground">
          En el sistema: {conUnidad(i.stock, i.unidad)}
        </p>
        <p aria-live="polite" className="text-sm font-medium">
          {cambio ? (
            <span className="text-destructive">
              El stock cambió mientras contabas (era {conUnidad(contado!.visto, i.unidad)}).
              Cuéntalo otra vez.
            </span>
          ) : diferencia === null ? null : diferencia === 0 ? (
            'Coincide'
          ) : diferencia < 0 ? (
            `Faltan ${conUnidad(-diferencia, i.unidad)}`
          ) : (
            `Sobran ${conUnidad(diferencia, i.unidad)}`
          )}
        </p>
      </div>
      <CampoCantidad
        etiqueta="Contado"
        unidad={i.unidad}
        value={texto}
        onChange={(e) => onCambiar(e.target.value)}
        error={revisado && texto.trim() && cantidad === null ? CANTIDAD_INVALIDA : undefined}
      />
    </div>
  );
}
