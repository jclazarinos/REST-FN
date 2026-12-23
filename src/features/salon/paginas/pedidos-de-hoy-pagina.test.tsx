import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PedidoResumenDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { carta, pedido, resumen } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

// 03:30 UTC del 19 = 22:30 del 18 en Lima: "hoy" es el 18 (RF-06), aunque en UTC ya sea el 19.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-19T03:30:00Z'));
});
afterEach(() => vi.useRealTimers());

function conSesion(permisos: string[] = permisosDeRol.mesero) {
  iniciarSesion(crearAuth({ permisos }));
}

/** GET /api/pedidos: guarda los parámetros de cada consulta y responde la página dada. */
function pedidosEnElServidor(
  items: PedidoResumenDto[],
  { total = items.length, tamano = 20 } = {},
) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(url('/api/pedidos'), ({ request }) => {
      const parametros = Object.fromEntries(new URL(request.url).searchParams);
      consultas.push(parametros);
      return HttpResponse.json({
        items,
        pagina: Number(parametros.Pagina ?? 1),
        tamano,
        total,
        totalPaginas: Math.ceil(total / tamano),
      });
    }),
  );
  return consultas;
}

const fila = (numero: number) =>
  screen.getByRole('link', { name: new RegExp(`${numero}$`) }).closest('tr') as HTMLElement;

describe('PA-07 Pedidos de hoy', () => {
  it('Lista_los_pedidos_de_hoy_con_la_fecha_de_Lima', async () => {
    conSesion();
    const consultas = pedidosEnElServidor([
      resumen(14, {
        tipo: 'ParaLlevar',
        mesaId: null,
        mesaNumero: null,
        creadoEn: '2026-12-19T03:10:00Z',
        total: 45.5,
      }),
      resumen(12, { estado: 'PorCobrar', creadoEn: '2026-12-18T23:05:00Z', cantidadPlatos: 3 }),
    ]);
    renderizarApp('/salon/pedidos');

    await screen.findByRole('link', { name: /14$/ });
    expect(consultas[0]).toEqual({ Fecha: '2026-12-18', Pagina: '1', Tamano: '20' });
    expect(screen.getByText('18/12/2026 · Tus pedidos')).toBeInTheDocument();

    const llevar = within(fila(14));
    expect(llevar.getByText('22:10')).toBeInTheDocument();
    expect(llevar.getByText('Para llevar')).toBeInTheDocument();
    expect(llevar.getByText('Abierto')).toBeInTheDocument();
    expect(llevar.getByText('S/ 45.50')).toBeInTheDocument();

    const mesa = within(fila(12));
    expect(mesa.getByText('18:05')).toBeInTheDocument();
    expect(mesa.getByText('Salón · Mesa 4')).toBeInTheDocument();
    expect(mesa.getByText('Por cobrar')).toBeInTheDocument();
    expect(fila(12)).toHaveTextContent('3 platos');
  });

  it('El_filtro_por_estado_va_en_la_URL', async () => {
    conSesion();
    const consultas = pedidosEnElServidor([resumen(12)]);
    const router = renderizarApp('/salon/pedidos?pagina=2');
    await screen.findByRole('link', { name: /12$/ });

    await userEvent.click(screen.getByRole('button', { name: 'Por cobrar' }));

    await waitFor(() => expect(router.state.location.search).toBe('?estado=PorCobrar'));
    expect(screen.getByRole('button', { name: 'Por cobrar' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({
        Fecha: '2026-12-18',
        Pagina: '1',
        Tamano: '20',
        Estado: 'PorCobrar',
      }),
    );
  });

  it('La_pagina_va_en_la_URL', async () => {
    conSesion();
    const consultas = pedidosEnElServidor([resumen(12)], { total: 45 });
    const router = renderizarApp('/salon/pedidos?estado=Abierto&pagina=2');

    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument();
    expect(consultas[0]).toMatchObject({ Pagina: '2', Estado: 'Abierto' });

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));

    await waitFor(() => expect(router.state.location.search).toBe('?estado=Abierto&pagina=3'));
    expect(await screen.findByText('Página 3 de 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  });

  it('Sin_ver_todos_no_muestra_el_mesero', async () => {
    conSesion(permisosDeRol.mesero);
    pedidosEnElServidor([resumen(12, { mesero: 'Ana Torres' })]);
    renderizarApp('/salon/pedidos');
    await screen.findByRole('link', { name: /12$/ });

    expect(screen.queryByRole('columnheader', { name: 'Mesero' })).not.toBeInTheDocument();
    expect(within(fila(12)).queryByText('Ana Torres')).not.toBeInTheDocument(); // la cabecera sí la nombra: es la sesión
  });

  it('Con_ver_todos_muestra_el_mesero', async () => {
    conSesion(permisosDeRol.cajero);
    pedidosEnElServidor([resumen(12, { mesero: 'Luis Rojas' })]);
    renderizarApp('/salon/pedidos');
    await screen.findByRole('link', { name: /12$/ });

    expect(screen.getByRole('columnheader', { name: 'Mesero' })).toBeInTheDocument();
    expect(within(fila(12)).getByText('Luis Rojas')).toBeInTheDocument();
    expect(screen.getByText('18/12/2026 · Todos los pedidos del local')).toBeInTheDocument();
  });

  it('Sin_pedidos_muestra_el_vacio', async () => {
    conSesion();
    pedidosEnElServidor([]);
    renderizarApp('/salon/pedidos');

    expect(await screen.findByText('Aún no hay pedidos hoy.')).toBeInTheDocument();
  });

  it('Sin_pedidos_con_un_filtro_lo_dice', async () => {
    conSesion();
    pedidosEnElServidor([]);
    renderizarApp('/salon/pedidos?estado=Cancelado');

    expect(
      await screen.findByText('Hoy no hay pedidos en estado "Cancelado".'),
    ).toBeInTheDocument();
  });

  it('Tocar_un_pedido_abre_su_comanda', async () => {
    conSesion();
    pedidosEnElServidor([resumen(12)]);
    servidor.use(
      http.get(url('/api/pedidos/pedido-12'), () => HttpResponse.json(pedido())),
      http.get(url('/api/carta'), () => HttpResponse.json(carta())),
    );
    const router = renderizarApp('/salon/pedidos');
    await screen.findByRole('link', { name: /12$/ });

    await userEvent.click(within(fila(12)).getByText('Salón · Mesa 4'));

    expect(router.state.location.pathname).toBe('/salon/pedidos/pedido-12');
    expect(await screen.findByRole('heading', { name: 'Pedido n.º 12' })).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    conSesion();
    let llamadas = 0;
    servidor.use(
      http.get(url('/api/pedidos'), () =>
        ++llamadas === 1
          ? HttpResponse.error()
          : HttpResponse.json({ items: [resumen(12)], pagina: 1, tamano: 20, total: 1 }),
      ),
    );
    renderizarApp('/salon/pedidos');

    const aviso = await screen.findByRole('alert');
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('link', { name: /12$/ })).toBeInTheDocument();
  });
});

describe('PA-16 Pedidos de otro día y enlace al cobro', () => {
  it('Pedidos_de_otra_fecha_se_filtran_por_la_url', async () => {
    conSesion();
    const consultas = pedidosEnElServidor([resumen(7, { estado: 'Pagado' })]);
    const router = renderizarApp('/salon/pedidos?fecha=2026-12-17');

    expect(
      await screen.findByRole('heading', { name: 'Pedidos del 17/12/2026' }),
    ).toBeInTheDocument();
    expect(consultas[0]).toMatchObject({ Fecha: '2026-12-17' });
    const dia = screen.getByLabelText('Día');
    expect(dia).toHaveValue('2026-12-17');
    expect(dia).toHaveAttribute('max', '2026-12-18'); // hoy en Lima

    fireEvent.change(dia, { target: { value: '2026-12-16' } });

    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Fecha: '2026-12-16' }));
    expect(router.state.location.search).toBe('?fecha=2026-12-16');
    // Volver a hoy limpia el parámetro: la URL de hoy es la de siempre.
    fireEvent.change(dia, { target: { value: '2026-12-18' } });
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.getByRole('heading', { name: 'Pedidos de hoy' })).toBeInTheDocument();
  });

  it('Una_fecha_futura_o_invalida_muestra_hoy', async () => {
    conSesion();
    const consultas = pedidosEnElServidor([]);
    renderizarApp('/salon/pedidos?fecha=2026-12-25');

    expect(await screen.findByText('Aún no hay pedidos hoy.')).toBeInTheDocument();
    expect(consultas[0]).toMatchObject({ Fecha: '2026-12-18' });
  });

  it('Ver_cobro_solo_con_permiso_de_pagos', async () => {
    conSesion(permisosDeRol.cajero); // pagos.registrar
    pedidosEnElServidor([resumen(12, { estado: 'PorCobrar' }), resumen(14, { estado: 'Abierto' })]);
    renderizarApp('/salon/pedidos');

    const cobro = await screen.findByRole('link', { name: 'Ver cobro del pedido n.º 12' });
    expect(cobro).toHaveAttribute('href', '/caja/pedidos/pedido-12');
    // Un pedido aún Abierto no tiene cobro que ver.
    expect(within(fila(14)).queryByRole('link', { name: /^Ver cobro/ })).not.toBeInTheDocument();
  });

  it('Sin_permiso_de_pagos_no_hay_ver_cobro', async () => {
    conSesion(permisosDeRol.mesero);
    pedidosEnElServidor([resumen(12, { estado: 'PorCobrar' })]);
    renderizarApp('/salon/pedidos');

    await screen.findByRole('link', { name: /12$/ });
    expect(screen.queryByRole('link', { name: /^Ver cobro/ })).not.toBeInTheDocument();
  });
});
