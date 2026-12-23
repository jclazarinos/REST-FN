import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { getGetApiMesasQueryKey } from '@/api/generado/endpoints/mesas/mesas';
import { getGetApiPedidosQueryKey } from '@/api/generado/endpoints/pedidos/pedidos';
import type { MesaDto, PedidoDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { carta, mesa, mesaAjena, mesaOcupada, pedido } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

function problema(status: number, detail?: string) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...(detail && { detail }) },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Responde en orden lo dado (lo último se repite). */
function enOrden<T extends object>(respuestas: (T | Response)[]) {
  let i = 0;
  return () => {
    const r = respuestas[Math.min(i++, respuestas.length - 1)]!;
    return r instanceof Response ? r : HttpResponse.json(r);
  };
}

interface Escenario {
  pedidos?: PedidoDto[];
  mesas?: (MesaDto[] | Response)[];
  permisos?: string[];
  queryClient?: ReturnType<typeof crearQueryClientDePrueba>;
}

/** La comanda del pedido 12 (mesa 4). */
async function abrirComanda({
  pedidos = [pedido()],
  mesas = [[mesaOcupada(4), mesa(7), mesa(8)]],
  permisos = permisosDeRol.mesero,
  queryClient,
}: Escenario = {}) {
  iniciarSesion(crearAuth({ permisos }));
  const lecturas = { mesas: 0 };
  const responderMesas = enOrden(mesas);
  servidor.use(
    http.get(url('/api/carta'), () => HttpResponse.json(carta())),
    http.get(url('/api/pedidos/pedido-12'), enOrden(pedidos)),
    http.get(url('/api/mesas'), () => {
      lecturas.mesas++;
      return responderMesas();
    }),
  );
  renderizarApp('/salon/pedidos/pedido-12', queryClient && { queryClient });
  await screen.findByRole('heading', { name: 'Pedido n.º 12' });
  return lecturas;
}

function alCambiar(...respuestas: (PedidoDto | Response)[]) {
  const cuerpos: unknown[] = [];
  const responder = enOrden(respuestas);
  servidor.use(
    http.put(url('/api/pedidos/pedido-12/mesa'), async ({ request }) => {
      cuerpos.push(await request.json());
      return responder();
    }),
  );
  return cuerpos;
}

const boton = () => screen.queryByRole('button', { name: 'Cambiar de mesa' });

async function abrirDialogo() {
  await userEvent.click(boton()!);
  return screen.findByRole('alertdialog', { name: 'Cambiar de mesa el pedido n.º 12' });
}

async function elegirYConfirmar(d: HTMLElement, numero: number) {
  await userEvent.click(await within(d).findByRole('radio', { name: `Mesa ${numero} 4 personas` }));
  await userEvent.click(within(d).getByRole('button', { name: `Pasar a la mesa ${numero}` }));
}

describe('PA-13 Cambiar de mesa', () => {
  it('Cambiar_de_mesa_mueve_el_pedido_e_invalida_el_salon', async () => {
    const enLa7 = pedido({ mesaId: 'mesa-7', mesaNumero: 7 });
    const cuerpos = alCambiar(enLa7);
    const queryClient = crearQueryClientDePrueba();
    const claveDePedidos = getGetApiPedidosQueryKey({ Fecha: '2026-12-19' });
    queryClient.setQueryData(claveDePedidos, { items: [], pagina: 1, tamano: 20, total: 0 });
    await abrirComanda({ pedidos: [pedido(), enLa7], queryClient });
    await userEvent.click(await screen.findByRole('button', { name: /^Ceviche/ }));

    const d = await abrirDialogo();
    expect(within(d).getByRole('button', { name: 'Elige una mesa' })).toBeDisabled();
    await elegirYConfirmar(d, 7);

    expect(await screen.findByText('Pedido pasado a la mesa 7.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ mesaId: 'mesa-7' }]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText(/^Mesa 7 · Ana Torres/)).toBeInTheDocument();
    expect(queryClient.getQueryState(getGetApiMesasQueryKey())?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(claveDePedidos)?.isInvalidated).toBe(true);
    // El borrador por enviar no se pierde (RF-07).
    expect(screen.getByRole('listitem', { name: 'Por enviar: Ceviche' })).toBeInTheDocument();
  });

  it('Solo_mesas_libres_y_sin_la_actual', async () => {
    await abrirComanda({
      mesas: [
        [
          mesa(4), // la actual, aunque una lectura vieja la diera por libre
          mesaOcupada(5, { id: 'pedido-20', numero: 20 }),
          mesaAjena(6),
          mesa(7),
          mesa(9, { activa: false }),
          mesa(12, { zona: 'Terraza', capacidad: 2 }),
        ],
      ],
    });

    const d = await abrirDialogo();

    const principal = await within(d).findByRole('group', { name: 'Salón principal' });
    expect(within(principal).getByRole('radio')).toHaveAccessibleName('Mesa 7 4 personas');
    const terraza = within(d).getByRole('group', { name: 'Terraza' });
    expect(within(terraza).getByRole('radio')).toHaveAccessibleName('Mesa 12 2 personas');
    expect(within(d).getAllByRole('radio')).toHaveLength(2);
  });

  it('Sin_mesas_libres_muestra_el_vacio', async () => {
    await abrirComanda({ mesas: [[mesaOcupada(4), mesaAjena(6)]] });

    const d = await abrirDialogo();

    expect(await within(d).findByText('No hay mesas libres en este momento.')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Elige una mesa' })).toBeDisabled();
  });

  it('Al_abrir_pide_las_mesas_aunque_la_cache_parezca_fresca', async () => {
    const queryClient = crearQueryClientDePrueba();
    queryClient.setQueryData(getGetApiMesasQueryKey(), [mesaOcupada(4), mesa(7)]); // recién visto en el plano
    const lecturas = await abrirComanda({ mesas: [[mesaOcupada(4), mesaAjena(7)]], queryClient });
    expect(lecturas.mesas).toBe(0);

    const d = await abrirDialogo();

    expect(await within(d).findByText('No hay mesas libres en este momento.')).toBeInTheDocument();
    expect(lecturas.mesas).toBe(1);
  });

  it('Error_al_cargar_las_mesas_ofrece_reintentar', async () => {
    await abrirComanda({ mesas: [problema(500), [mesaOcupada(4), mesa(7)]] });

    const d = await abrirDialogo();
    const aviso = await within(d).findByRole('alert');
    expect(within(d).queryByText('No hay mesas libres en este momento.')).not.toBeInTheDocument();
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));

    expect(await within(d).findByRole('radio', { name: /^Mesa 7/ })).toBeInTheDocument();
  });

  it('Un_pedido_por_cobrar_tambien_cambia_de_mesa', async () => {
    await abrirComanda({ pedidos: [pedido({ estado: 'PorCobrar' })] });

    expect(boton()).toBeInTheDocument();
  });

  it.each([
    ['Para_llevar', { pedidos: [pedido({ tipo: 'ParaLlevar', mesaId: null, mesaNumero: null })] }],
    ['Pagado', { pedidos: [pedido({ estado: 'Pagado' })] }],
    ['Cancelado', { pedidos: [pedido({ estado: 'Cancelado' })] }],
    ['Sin_pedidos_crear', { permisos: ['pedidos.ver_todos'] }],
  ] satisfies [string, Escenario][])('%s_no_ofrece_cambiar_mesa', async (_, escenario) => {
    await abrirComanda(escenario);

    expect(boton()).not.toBeInTheDocument();
  });

  it('Error_409_mesa_ocupada_recarga_las_mesas_y_sigue_abierto', async () => {
    const cuerpos = alCambiar(
      problema(409, 'La mesa 7 ya tiene un pedido abierto.'),
      pedido({ mesaId: 'mesa-8', mesaNumero: 8 }),
    );
    await abrirComanda({
      mesas: [
        [mesaOcupada(4), mesa(7), mesa(8)],
        [mesaOcupada(4), mesaAjena(7), mesa(8)],
      ],
    });
    const d = await abrirDialogo();

    await elegirYConfirmar(d, 7);

    // El motivo del backend (RN-64), no el genérico de una edición simultánea.
    expect(await within(d).findByRole('alert')).toHaveTextContent(
      'La mesa 7 ya tiene un pedido abierto.',
    );
    await waitFor(() =>
      expect(within(d).queryByRole('radio', { name: /^Mesa 7/ })).not.toBeInTheDocument(),
    );
    expect(within(d).getByRole('button', { name: 'Elige una mesa' })).toBeDisabled();

    await elegirYConfirmar(d, 8);
    expect(await screen.findByText('Pedido pasado a la mesa 8.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ mesaId: 'mesa-7' }, { mesaId: 'mesa-8' }]);
  });

  it('Error_404_recarga_las_mesas', async () => {
    alCambiar(problema(404, 'No se encontró Mesa.'));
    await abrirComanda({
      mesas: [
        [mesaOcupada(4), mesa(7), mesa(8)],
        [mesaOcupada(4), mesa(8)],
      ],
    });
    const d = await abrirDialogo();

    await elegirYConfirmar(d, 7);

    expect(await within(d).findByRole('alert')).toHaveTextContent(
      'Esa mesa ya no existe en este local.',
    );
    await waitFor(() =>
      expect(within(d).queryByRole('radio', { name: /^Mesa 7/ })).not.toBeInTheDocument(),
    );
  });

  it('Error_422_cierra_y_muestra_el_motivo_en_la_comanda', async () => {
    alCambiar(problema(422, 'La mesa 7 está desactivada.'));
    const lecturas = await abrirComanda();
    const d = await abrirDialogo();

    await elegirYConfirmar(d, 7);

    expect(await screen.findByRole('alert')).toHaveTextContent('La mesa 7 está desactivada.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    // Al volver a abrirlo, las mesas se piden de nuevo.
    await abrirDialogo();
    await waitFor(() => expect(lecturas.mesas).toBeGreaterThan(1));
  });

  it('Sin_conexion_conserva_la_mesa_elegida_para_repetir', async () => {
    // Repetir es seguro: a la misma mesa el backend responde 200 sin cambios (CU-61).
    alCambiar(HttpResponse.error(), pedido({ mesaId: 'mesa-7', mesaNumero: 7 }));
    await abrirComanda();
    const d = await abrirDialogo();

    await elegirYConfirmar(d, 7);
    expect(await within(d).findByRole('alert')).toHaveTextContent('No hay conexión');

    await userEvent.click(within(d).getByRole('button', { name: 'Pasar a la mesa 7' }));
    expect(await screen.findByText('Pedido pasado a la mesa 7.')).toBeInTheDocument();
  });
});
