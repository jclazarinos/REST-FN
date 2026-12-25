import { keepPreviousData } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useGetApiClientes } from '@/api/generado/endpoints/clientes/clientes';
import type { ClienteDto, TipoCliente } from '@/api/generado/modelos';
import { getApiClientesQueryBuscarMax } from '@/api/generado/zod/clientes/clientes.zod';
import { falloLaCarga } from '@/compartido/consulta';
import { useFiltrosUrl } from '@/compartido/filtros-url';
import { cn } from '@/compartido/utils';
import { Buscador } from '@/components/buscador';
import { EstadoDeError } from '@/components/estado-de-error';
import { FiltroOpciones } from '@/components/filtro-opciones';
import { Paginas } from '@/components/paginas';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Interruptor } from '@/components/ui/interruptor';
import { Skeleton } from '@/components/ui/skeleton';

const TAMANO_PAGINA = 20;

const TIPOS: { valor: string; texto: string; tipo?: TipoCliente }[] = [
  { valor: '', texto: 'Todos' },
  { valor: 'clientes', texto: 'Clientes', tipo: 'Cliente' },
  { valor: 'colaboradores', texto: 'Colaboradores', tipo: 'Colaborador' },
];

/**
 * PA-44 · Ruta /clientes (clientes.gestionar). La cartera de todos los locales: GET /api/clientes (CU-39) paginado.
 * El tipo, los anonimizados y la página van en la URL. El texto buscado NO: puede ser un DNI o un teléfono y quedaría en
 * el historial de una PC compartida. Mientras se busca, la página tampoco: sin el texto no significaría nada.
 */
export function ClientesPagina() {
  const { leer, pagina: paginaUrl, cambiar, irAPagina } = useFiltrosUrl<'tipo' | 'anonimizados'>();
  const [busqueda, setBusqueda] = useState({ texto: '', pagina: 1 });
  const { texto } = busqueda;
  const pagina = texto ? busqueda.pagina : paginaUrl;
  const opcion = TIPOS.find((t) => t.valor === leer('tipo')) ?? TIPOS[0]!;
  const anonimizados = leer('anonimizados') === 'si';

  const clientes = useGetApiClientes(
    {
      Pagina: pagina,
      Tamano: TAMANO_PAGINA,
      ...(texto && { Buscar: texto }),
      ...(opcion.tipo && { Tipo: opcion.tipo }),
      ...(anonimizados && { IncluirAnonimizados: true }),
    },
    { query: { placeholderData: keepPreviousData, staleTime: 0 } },
  );

  function filtrar(clave: 'tipo' | 'anonimizados', valor: string) {
    cambiar(clave, valor);
    setBusqueda((b) => ({ ...b, pagina: 1 }));
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-semibold">Clientes</h1>
        <Button asChild>
          <Link to="/clientes/nuevo">
            <Plus aria-hidden />
            Nuevo cliente
          </Link>
        </Button>
      </header>

      <div className="space-y-4">
        <Buscador
          etiqueta="Buscar por nombre, documento o teléfono"
          maxLength={getApiClientesQueryBuscarMax}
          valor={texto}
          onBuscar={(nuevo) => {
            irAPagina(1);
            setBusqueda({ texto: nuevo, pagina: 1 });
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <FiltroOpciones
            etiqueta="Filtrar por tipo"
            opciones={TIPOS}
            valor={opcion.valor}
            onCambiar={(valor) => filtrar('tipo', valor)}
          />
          <Interruptor
            etiqueta="Incluir anonimizados"
            ayuda="Fichas que ya no tienen datos personales."
            checked={anonimizados}
            onChange={(e) => filtrar('anonimizados', e.target.checked ? 'si' : '')}
          />
        </div>
      </div>

      {clientes.isPending ? (
        <div className="grid gap-3" aria-label="Cargando clientes" role="status">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-20" />
          ))}
        </div>
      ) : falloLaCarga(clientes) ? (
        <EstadoDeError error={clientes.error} onReintentar={() => void clientes.refetch()} />
      ) : clientes.data.items.length === 0 ? (
        <p className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          {texto || opcion.tipo
            ? 'Ningún cliente coincide con esa búsqueda.'
            : pagina > 1
              ? 'No hay más clientes en esta página.'
              : 'Aún no hay clientes. Registra el primero con "Nuevo cliente".'}
        </p>
      ) : (
        <ul
          aria-label="Clientes"
          aria-busy={clientes.isPlaceholderData}
          className={cn(
            'grid gap-3 transition-opacity',
            clientes.isPlaceholderData && 'opacity-60',
          )}
        >
          {clientes.data.items.map((c) => (
            <FilaCliente key={c.id} cliente={c} />
          ))}
        </ul>
      )}

      {clientes.data && (
        <Paginas
          pagina={pagina}
          total={clientes.data.total}
          tamano={TAMANO_PAGINA}
          onIr={(n) => (texto ? setBusqueda({ texto, pagina: n }) : irAPagina(n))}
        />
      )}
    </main>
  );
}

function FilaCliente({ cliente: c }: { cliente: ClienteDto }) {
  const datos = [c.tipoDoc && c.numDoc && `${c.tipoDoc} ${c.numDoc}`, c.telefono, c.email].filter(
    Boolean,
  );
  return (
    <li>
      <Link
        to={`/clientes/${c.id}`}
        className="flex min-h-20 items-center gap-4 rounded-lg border bg-card p-4 transition-colors outline-none hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1 text-sm break-words text-muted-foreground">
          <span className="block text-base font-medium text-foreground">{c.nombres}</span>{' '}
          <span className="block">
            {c.anonimizado
              ? 'Sin datos personales'
              : datos.join(' · ') || 'Sin documento ni contacto'}
          </span>
        </span>{' '}
        <span className="flex shrink-0 flex-col items-end gap-1">
          {c.tipo === 'Colaborador' && <Badge variant="secondary">Colaborador</Badge>}{' '}
          {c.aceptaPromociones && <Badge variant="outline">Acepta promociones</Badge>}{' '}
          {c.anonimizado && <Badge variant="outline">Anonimizado</Badge>}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
