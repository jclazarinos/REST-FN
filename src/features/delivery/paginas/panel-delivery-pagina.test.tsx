import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EntregaResumenDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localPrincipal, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { resumen } from '../datos-de-prueba';

const url = `${config.apiUrl}/api/delivery`;

// 03:30 UTC del 19 = 22:30 del 18 en Lima: "hoy" es el 18 (RF-06).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-19T03:30:00Z'));
});
afterEach(() => vi.useRealTimers());

function conSesion({ deliveryHabilitado = true, pantallaCocina = true } = {}) {
  iniciarSesion(
    crearAuth({
      permisos: permisosDeRol.cajero,
      local: { ...localPrincipal, deliveryHabilitado, pantallaCocina },
    }),
  );
}

/** GET /api/delivery: guarda los parámetros de cada consulta. */
function enElServidor(items: EntregaResumenDto[], { total = items.length } = {}) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(url, ({ request }) => {
      const p = Object.fromEntries(new URL(request.url).searchParams);
      consultas.push(p);
      const tamano = Number(p.Tamano);
      return HttpResponse.json({
        items,
        pagina: Number(p.Pagina),
        tamano,
        total,
        totalPaginas: Math.ceil(total / tamano),
      });
    }),
  );
  return consultas;
}

const tarjeta = (numero: number) =>
  screen.findByRole('listitem', { name: `Delivery n.º ${numero}` });

describe('PA-20 Panel de delivery', () => {
  it('Por_despachar_y_en_camino_no_filtran_por_fecha', async () => {
    conSesion();
    const consultas = enElServidor([resumen(7)]);
    renderizarApp('/delivery');
    await tarjeta(7);

    await userEvent.click(screen.getByRole('tab', { name: 'En camino' }));

    await waitFor(() => expect(consultas).toHaveLength(2));
    expect(consultas).toEqual([
      { Estado: 'Pendiente', Pagina: '1', Tamano: '100' },
      { Estado: 'EnCamino', Pagina: '1', Tamano: '100' },
    ]);
  });

  it('Sin_pantalla_de_cocina_queda_por_despachar', async () => {
    conSesion({ pantallaCocina: false });
    enElServidor([resumen(7)]);
    renderizarApp('/delivery');

    expect(within(await tarjeta(7)).getByText('Por despachar')).toBeInTheDocument();
  });

  it('Lo_mas_antiguo_va_primero', async () => {
    conSesion();
    // El backend responde del más reciente al más antiguo; el n.º se reinicia cada día.
    enElServidor([resumen(9), resumen(3), resumen(40, { fecha: '2026-12-17' })]);
    renderizarApp('/delivery');
    await tarjeta(9);

    const enlaces = screen.getAllByRole('link', { name: /^Pedido n\.º/ });
    expect(enlaces.map((a) => a.textContent)).toEqual([
      'Pedido n.º 40',
      'Pedido n.º 3',
      'Pedido n.º 9',
    ]);
    expect(await tarjeta(40)).toHaveTextContent('17/12/2026'); // solo si no es de hoy
    expect(await tarjeta(9)).not.toHaveTextContent('18/12/2026');
  });

  it('Muestra_faltan_platos_o_listo_para_salir', async () => {
    conSesion();
    enElServidor([
      resumen(1, { platosEnCocina: 3 }),
      resumen(2, { platosEnCocina: 1 }),
      resumen(3, { estadoPedido: 'Pagado' }),
    ]);
    renderizarApp('/delivery');

    expect(await tarjeta(1)).toHaveTextContent('Faltan 3 platos');
    expect(await tarjeta(2)).toHaveTextContent('Falta 1 plato');
    const lista = await tarjeta(3);
    expect(lista).toHaveTextContent('Listo para salir');
    expect(lista).toHaveTextContent('Pagado'); // el cobro va por su cuenta
  });

  it('La_tarjeta_abre_el_detalle_y_el_telefono_llama', async () => {
    conSesion();
    enElServidor([resumen(7)]);
    renderizarApp('/delivery');

    const t = within(await tarjeta(7));
    expect(t.getByRole('link', { name: 'Pedido n.º 7' })).toHaveAttribute(
      'href',
      '/delivery/pedido-7',
    );
    expect(t.getByRole('link', { name: 'Llamar a Carla Vega, 987 654 321' })).toHaveAttribute(
      'href',
      'tel:987654321',
    );
  });

  it('Por_dia_usa_la_fecha_de_la_url', async () => {
    conSesion();
    const consultas = enElServidor([resumen(7, { estado: 'Fallido' })], { total: 45 });
    const router = renderizarApp('/delivery?vista=dia&fecha=2026-12-17&pagina=2');

    expect(await tarjeta(7)).toHaveTextContent('No se entregó');
    expect(consultas[0]).toEqual({ Fecha: '2026-12-17', Pagina: '2', Tamano: '20' });
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Pagina: '3' }));

    fireEvent.change(screen.getByLabelText('Día'), { target: { value: '2026-12-16' } });
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({ Fecha: '2026-12-16', Pagina: '1', Tamano: '20' }),
    );
    expect(router.state.location.search).toBe('?vista=dia&fecha=2026-12-16');
  });

  it('Local_sin_delivery_no_ofrece_registrar_y_lo_explica', async () => {
    conSesion({ deliveryHabilitado: false });
    enElServidor([resumen(7)]);
    renderizarApp('/delivery');

    expect(await tarjeta(7)).toBeInTheDocument(); // lo que está en curso se sigue viendo
    expect(screen.getByRole('note')).toHaveTextContent('no tiene el delivery habilitado');
    expect(screen.queryByRole('link', { name: 'Registrar delivery' })).not.toBeInTheDocument();
  });

  it('Local_con_delivery_ofrece_registrar', async () => {
    conSesion();
    enElServidor([]);
    renderizarApp('/delivery');

    expect(await screen.findByRole('link', { name: 'Registrar delivery' })).toHaveAttribute(
      'href',
      '/delivery/nuevo',
    );
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it.each([
    ['', 'No hay delivery por despachar.'],
    ['?vista=camino', 'No hay delivery en camino.'],
    ['?vista=dia', 'Aún no hay delivery hoy.'],
    ['?vista=dia&fecha=2026-12-17', 'Ese día no hubo delivery.'],
  ])('Vacio_por_vista (%s)', async (busqueda, texto) => {
    conSesion();
    enElServidor([]);
    renderizarApp(`/delivery${busqueda}`);

    expect(await screen.findByText(texto)).toBeInTheDocument();
  });

  it('Si_hay_mas_de_100_en_curso_lo_dice', async () => {
    conSesion();
    enElServidor([resumen(7)], { total: 130 });
    renderizarApp('/delivery');

    expect(await screen.findByRole('status')).toHaveTextContent('Hay 130');
  });

  it('Error_muestra_reintentar', async () => {
    conSesion();
    servidor.use(http.get(url, () => new HttpResponse(null, { status: 500 })));
    renderizarApp('/delivery');
    const boton = await screen.findByRole('button', { name: 'Reintentar' });

    enElServidor([resumen(7)]);
    await userEvent.click(boton);

    expect(await tarjeta(7)).toBeInTheDocument();
  });
});

describe('RF-21 Delivery al día', () => {
  it('El_panel_se_vuelve_a_pedir_cada_15_s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    const consultas = enElServidor([resumen(7)]);
    renderizarApp('/delivery');
    await tarjeta(7);
    expect(consultas).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(consultas).toHaveLength(2);
  });

  it('Una_recarga_fallida_no_borra_el_panel', async () => {
    conSesion();
    enElServidor([resumen(7)]);
    const queryClient = crearQueryClientDePrueba();
    renderizarApp('/delivery', { queryClient });
    await tarjeta(7);

    servidor.use(http.get(url, () => new HttpResponse(null, { status: 500 })));
    await queryClient.invalidateQueries();

    await waitFor(() => expect(document.querySelector('[data-sonner-toast]')).not.toBeNull());
    expect(await tarjeta(7)).toBeInTheDocument();
  });
});
