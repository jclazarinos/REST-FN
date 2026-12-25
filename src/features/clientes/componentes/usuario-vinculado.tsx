import { keepPreviousData } from '@tanstack/react-query';
import { useState } from 'react';
import { useGetApiUsuarios } from '@/api/generado/endpoints/usuarios/usuarios';
import { getApiUsuariosQueryBuscarMax } from '@/api/generado/zod/usuarios/usuarios.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { Permisos } from '@/compartido/permisos';
import { Buscador } from '@/components/buscador';
import { EstadoDeError } from '@/components/estado-de-error';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { tieneAlguno, useSesion } from '@/features/auth';

export interface Usuario {
  id: string;
  nombre: string;
}

/**
 * RN-100: el usuario del sistema de un colaborador, a lo sumo uno. Elegirlo necesita la lista de usuarios
 * (usuarios.gestionar); sin ese permiso solo se ve el nombre que ya trae la ficha.
 */
export function UsuarioVinculado({
  usuario,
  onCambiar,
}: {
  usuario: Usuario | null;
  onCambiar: (usuario: Usuario | null) => void;
}) {
  const puedeElegir = tieneAlguno(useSesion(), [Permisos.UsuariosGestionar]);
  const [eligiendo, setEligiendo] = useState(false);

  return (
    <div role="group" aria-label="Usuario del sistema" className="space-y-3">
      <p className="text-sm font-medium">Usuario del sistema (opcional)</p>
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 break-words">{usuario?.nombre ?? 'Sin usuario vinculado'}</p>
        {puedeElegir && (
          <>
            <Button type="button" variant="outline" onClick={() => setEligiendo((e) => !e)}>
              {eligiendo ? 'Cerrar la búsqueda' : usuario ? 'Cambiar' : 'Vincular'}
            </Button>
            {usuario && (
              <Button type="button" variant="outline" onClick={() => onCambiar(null)}>
                Desvincular
              </Button>
            )}
          </>
        )}
      </div>
      {!puedeElegir && (
        <p className="text-sm text-muted-foreground">
          Lo cambia quien gestiona al personal del local.
        </p>
      )}
      {eligiendo && (
        <BuscarUsuario
          onElegir={(elegido) => {
            onCambiar(elegido);
            setEligiendo(false);
          }}
        />
      )}
    </div>
  );
}

function BuscarUsuario({ onElegir }: { onElegir: (usuario: Usuario) => void }) {
  const [buscar, setBuscar] = useState('');
  const usuarios = useGetApiUsuarios(
    { Tamano: 10, ...(buscar && { Buscar: buscar }) },
    { query: { placeholderData: keepPreviousData } },
  );

  return (
    // Enter en la búsqueda no debe guardar la ficha que la contiene.
    <div
      className="space-y-3 rounded-lg border p-4"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <Buscador
        etiqueta="Buscar en el personal"
        maxLength={getApiUsuariosQueryBuscarMax}
        valor={buscar}
        onBuscar={setBuscar}
      />
      {usuarios.isPending ? (
        <Skeleton className="h-16" />
      ) : falloLaCarga(usuarios) ? (
        <EstadoDeError error={usuarios.error} onReintentar={() => void usuarios.refetch()} />
      ) : usuarios.data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nadie del personal coincide.</p>
      ) : (
        <ul className="divide-y">
          {usuarios.data.items.map((u) => (
            <li key={u.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 text-sm break-words">
                <span className="block font-medium">{u.nombre}</span>{' '}
                <span className="block text-muted-foreground">{u.email}</span>
              </span>
              <Button
                type="button"
                variant="outline"
                aria-label={`Elegir a ${u.nombre}`}
                onClick={() => onElegir({ id: u.id, nombre: u.nombre })}
              >
                Elegir
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
