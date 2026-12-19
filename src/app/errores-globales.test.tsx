import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ErrorApi } from '@/api/error-api';
import {
  useObtenerCategoria,
  usePutApiCategoriasId,
} from '@/api/generado/endpoints/categorias/categorias';
import type { CategoriaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { mensajeDeError } from '@/compartido/errores';
import { renderizarRutas } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { crearQueryClient } from './query-client';
import { RaizApp } from './raiz-app';

/**
 * RF-04, la parte global (app/query-client.ts): 409 recarga, toast para lo que la pantalla no muestra, y nada repetido.
 * Una pantalla de prueba con los hooks generados de categorías, colgada de <RaizApp> (donde vive el Toaster).
 */
const urlCategoria = `${config.apiUrl}/api/categorias/c1`;

function categoria(nombre: string): CategoriaDto {
  return {
    id: 'c1',
    nombre,
    descripcion: null,
    orden: 1,
    activa: true,
    creadoEn: '2026-12-18T15:00:00Z',
    actualizadoEn: null,
  };
}

function problema(status: number, detail?: string) {
  return HttpResponse.json(
    { status, title: 'En inglés, nunca se muestra', ...(detail && { detail }) },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** GET de la categoría que responde, en orden, cada nombre (o error) dado; cuenta las llamadas. */
function categoriaEnElServidor(...respuestas: (string | Response)[]) {
  const llamadas = { total: 0 };
  servidor.use(
    http.get(urlCategoria, () => {
      const r = respuestas[Math.min(llamadas.total++, respuestas.length - 1)];
      return typeof r === 'string' ? HttpResponse.json(categoria(r)) : r;
    }),
  );
  return llamadas;
}

function guardarResponde(respuesta: Response) {
  servidor.use(http.put(urlCategoria, () => respuesta));
}

function PantallaDePrueba({ errorEnPantalla = false }: { errorEnPantalla?: boolean }) {
  const consulta = useObtenerCategoria('c1');
  const guardar = usePutApiCategoriasId({ mutation: { meta: { errorEnPantalla } } });

  return (
    <main>
      {consulta.data && <h1>{consulta.data.nombre}</h1>}
      {consulta.isError && !consulta.data && <p role="alert">{mensajeDeError(consulta.error)}</p>}
      <button onClick={() => guardar.mutate({ id: 'c1', data: { nombre: 'Bebidas' } })}>
        Guardar
      </button>
      <button onClick={() => void consulta.refetch()}>Recargar</button>
      {guardar.isError && <p>Falló el guardado</p>}
      {errorEnPantalla && guardar.isError && <p role="alert">{mensajeDeError(guardar.error)}</p>}
    </main>
  );
}

function renderizar(pantalla = <PantallaDePrueba />) {
  renderizarRutas([{ element: <RaizApp />, children: [{ path: '/', element: pantalla }] }], '/');
}

const avisos = () => document.querySelectorAll('[data-sonner-toast]');

describe('RF-04 Errores globales', () => {
  it('Error_409_recarga_los_datos', async () => {
    const llamadas = categoriaEnElServidor('Gaseosas', 'Bebidas (de otra persona)');
    guardarResponde(problema(409, "Ya existe una categoría llamada 'Bebidas'."));
    renderizar();
    await screen.findByRole('heading', { name: 'Gaseosas' });

    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText("Ya existe una categoría llamada 'Bebidas'.")).toBeVisible();
    expect(
      await screen.findByRole('heading', { name: 'Bebidas (de otra persona)' }),
    ).toBeInTheDocument();
    expect(llamadas.total).toBe(2);
  });

  it('Error_422_muestra_el_mensaje', async () => {
    categoriaEnElServidor('Gaseosas');
    guardarResponde(problema(422, 'La categoría tiene productos activos: desactívalos primero.'));
    renderizar();
    await screen.findByRole('heading', { name: 'Gaseosas' });

    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(
      await screen.findByText('La categoría tiene productos activos: desactívalos primero.'),
    ).toBeVisible();
    expect(screen.queryByText('En inglés, nunca se muestra')).not.toBeInTheDocument();
  });

  it('Un_422_no_recarga_los_datos', async () => {
    const llamadas = categoriaEnElServidor('Gaseosas');
    guardarResponde(problema(422, 'La regla.'));
    renderizar();
    await screen.findByRole('heading', { name: 'Gaseosas' });

    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await screen.findByText('La regla.');
    expect(llamadas.total).toBe(1);
  });

  it('Error_en_pantalla_no_repite_el_toast', async () => {
    categoriaEnElServidor('Gaseosas');
    guardarResponde(problema(422, 'La regla.'));
    renderizar(<PantallaDePrueba errorEnPantalla />);
    await screen.findByRole('heading', { name: 'Gaseosas' });

    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('La regla.');
    expect(screen.getAllByText('La regla.')).toHaveLength(1);
    expect(avisos()).toHaveLength(0);
  });

  it('Error_401_no_se_muestra', async () => {
    categoriaEnElServidor('Gaseosas');
    guardarResponde(problema(401, 'No autorizado'));
    renderizar();
    await screen.findByRole('heading', { name: 'Gaseosas' });

    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await screen.findByText('Falló el guardado');
    expect(avisos()).toHaveLength(0);
  });

  it('Primera_carga_fallida_no_muestra_toast', async () => {
    categoriaEnElServidor(problema(404, 'La categoría no existe.'));
    renderizar();

    expect(await screen.findByRole('alert')).toHaveTextContent('La categoría no existe.');
    expect(screen.getAllByText('La categoría no existe.')).toHaveLength(1);
    expect(avisos()).toHaveLength(0);
  });

  it('Recarga_fallida_con_datos_muestra_toast', async () => {
    categoriaEnElServidor('Gaseosas', problema(500, 'Ocurrió un error inesperado.'));
    renderizar();
    await screen.findByRole('heading', { name: 'Gaseosas' });

    await userEvent.click(screen.getByRole('button', { name: 'Recargar' }));

    expect(await screen.findByText('Ocurrió un error inesperado.')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Gaseosas' })).toBeInTheDocument(); // los datos siguen
  });

  it('El_mismo_mensaje_se_avisa_una_sola_vez', async () => {
    categoriaEnElServidor('Gaseosas');
    servidor.use(http.put(urlCategoria, () => HttpResponse.error())); // sin red
    renderizar();
    await screen.findByRole('heading', { name: 'Gaseosas' });

    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await screen.findByText(/No hay conexión con el servidor/);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(avisos()).toHaveLength(1));
  });
});

describe('RF-04 Reintentos de las queries', () => {
  const reintentar = crearQueryClient().getDefaultOptions().queries?.retry as (
    fallos: number,
    error: unknown,
  ) => boolean;

  it('Un_404_no_se_reintenta', () => {
    expect(reintentar(0, new ErrorApi(404))).toBe(false);
    expect(reintentar(0, new ErrorApi(403))).toBe(false);
  });

  it('Sin_red_o_con_5xx_se_reintenta_una_sola_vez', () => {
    expect(reintentar(0, new ErrorApi(0))).toBe(true);
    expect(reintentar(0, new ErrorApi(500))).toBe(true);
    expect(reintentar(1, new ErrorApi(500))).toBe(false);
  });
});
