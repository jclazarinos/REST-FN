import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { usePostApiProductosLocalesLocalIdCompletar } from '@/api/generado/endpoints/productos/productos';
import { mensajeDeError } from '@/compartido/errores';
import { Campo } from '@/components/campo';
import { ErrorDeFormulario } from '@/components/error-de-formulario';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Selector } from '@/components/ui/selector';
import { useSesion } from '@/features/auth';
import { useCategorias, useInvalidarCarta } from '../consultas';

/**
 * PA-32 · Publica de una vez, al precio base, lo que le falta a un local (CU-65). El backend lo hace todo o nada y no
 * toca lo ya publicado (RN-137): repetirlo por error no cambia precios.
 */
export function DialogoCompletarCarta({ onCerrar }: { onCerrar: () => void }) {
  const sesion = useSesion();
  const locales = sesion?.localesDisponibles ?? [];
  const categorias = useCategorias();
  const invalidar = useInvalidarCarta();
  const [localId, setLocalId] = useState(sesion?.local?.id ?? locales[0]?.id ?? '');
  const [categoriaId, setCategoriaId] = useState('');
  const enviando = useRef(false);
  const completar = usePostApiProductosLocalesLocalIdCompletar({
    mutation: { meta: { errorEnPantalla: true } },
  });

  function enviar() {
    if (enviando.current) return;
    enviando.current = true;
    const local = locales.find((l) => l.id === localId)?.nombre;
    completar.mutate(
      { localId, data: { categoriaId: categoriaId || null } },
      {
        onSuccess: ({ publicados }) => {
          invalidar();
          toast.success(
            publicados === 0
              ? `A ${local} no le faltaba ningún producto.`
              : publicados === 1
                ? `Se publicó 1 producto en ${local}.`
                : `Se publicaron ${publicados} productos en ${local}.`,
          );
          onCerrar();
        },
        onError: () => {
          enviando.current = false;
        },
      },
    );
  }

  return (
    <AlertDialog open onOpenChange={(abierto) => !abierto && !completar.isPending && onCerrar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Completar la carta de un local</AlertDialogTitle>
          <AlertDialogDescription>
            Publica al precio base los productos activos que le faltan. Lo que ya ofrece no cambia.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Campo etiqueta="Local">
          {(control) => (
            <Selector {...control} value={localId} onChange={(e) => setLocalId(e.target.value)}>
              {locales.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
        <Campo etiqueta="Qué publicar">
          {(control) => (
            <Selector
              {...control}
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
            >
              <option value="">Todas las categorías</option>
              {categorias.data?.items
                .filter((c) => c.activa)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    Solo {c.nombre}
                  </option>
                ))}
            </Selector>
          )}
        </Campo>
        <ErrorDeFormulario
          mensaje={completar.isError ? (mensajeDeError(completar.error) ?? undefined) : undefined}
        />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={completar.isPending}>Cancelar</AlertDialogCancel>
          <Button disabled={completar.isPending || !localId} onClick={enviar}>
            {completar.isPending ? 'Publicando…' : 'Publicar lo que falta'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
