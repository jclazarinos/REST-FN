import { focusManager } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MesaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { mesa, mesaAjena, mesaOcupada } from '../datos-de-prueba';

const urlMesas = `${config.apiUrl}/api/mesas`;

function conSesion(permisos: string[] = permisosDeRol.mesero) {
  iniciarSesion(crearAuth({ permisos }));
}

/** GET /api/mesas responde las mesas dadas; cuenta las llamadas. Ningún otro endpoint responde. */
function mesasEnElServidor(mesas: MesaDto[] | Response) {
  const llamadas = { total: 0 };
  servidor.use(
    http.get(urlMesas, () => {
      llamadas.total++;
      return mesas instanceof Response ? mesas : HttpResponse.json(mesas);
    }),
  );
  return llamadas;
}

const tarjeta = (numero: number) =>
  screen.getByText(`Mesa ${numero}`).closest('a, [aria-disabled]') as HTMLElement;

describe('PA-05 Plano del salón', () => {
  it('Plano_muestra_libre_ocupada_y_cuenta_pedida', async () => {
    conSesion();
    mesasEnElServidor([
      mesa(1),
      mesaOcupada(2, { numero: 12, total: 58.5, platosListos: 2 }),
      mesaOcupada(3, { id: 'pedido-13', numero: 13, estado: 'PorCobrar', total: 120 }),
    ]);
    renderizarApp('/salon');

    await screen.findByText('Mesa 1');
    expect(within(tarjeta(1)).getByText('Libre')).toBeInTheDocument();

    const ocupada = within(tarjeta(2));
    expect(ocupada.getByText('Ocupada')).toBeInTheDocument();
    expect(ocupada.getByText('Pedido n.º 12')).toBeInTheDocument();
    expect(ocupada.getByText('Ana Torres')).toBeInTheDocument();
    expect(ocupada.getByText('S/ 58.50')).toBeInTheDocument();
    expect(ocupada.getByText('Platos listos: 2')).toBeInTheDocument();

    expect(within(tarjeta(3)).getByText('Cuenta pedida')).toBeInTheDocument();
    expect(within(tarjeta(3)).getByText('S/ 120.00')).toBeInTheDocument();
  });

  it('La_mesa_avisa_su_proxima_reserva_y_se_puede_abrir_igual', async () => {
    conSesion();
    const proximaReserva = { inicio: '2026-12-25T01:00:00Z', personas: 4 }; // 20:00 en Lima
    mesasEnElServidor([
      mesa(1, { proximaReserva }),
      { ...mesaOcupada(2), proximaReserva: { ...proximaReserva, personas: 1 } },
      mesa(3),
    ]);
    renderizarApp('/salon');

    await screen.findByText('Mesa 1');
    expect(within(tarjeta(1)).getByText('Reservada 20:00 · 4 personas')).toBeInTheDocument();
    expect(tarjeta(1)).toHaveAttribute('href', '/salon/mesas/mesa-1/nuevo'); // avisa, no bloquea (RN-146)
    expect(within(tarjeta(2)).getByText('Reservada 20:00 · 1 persona')).toBeInTheDocument();
    expect(tarjeta(3)).not.toHaveTextContent('Reservada');
  });

  it('Las_mesas_se_agrupan_por_zona', async () => {
    conSesion();
    mesasEnElServidor([
      mesa(5, { zona: 'Terraza' }),
      mesa(1, { zona: 'Interior' }),
      mesa(9, { zona: null }),
    ]);
    renderizarApp('/salon');

    const zonas = await screen.findByRole('tablist', { name: 'Zonas del salón' });
    expect(
      within(zonas)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual(['Interior (1)', 'Terraza (1)', 'Sin zona (1)']);
    expect(screen.getByText('Mesa 1')).toBeVisible();

    await userEvent.click(screen.getByRole('tab', { name: /Terraza/ }));
    expect(screen.getByText('Mesa 5')).toBeVisible();
  });

  it('Mesa_ajena_sin_ver_todos_no_se_abre', async () => {
    conSesion(permisosDeRol.mesero);
    mesasEnElServidor([mesaAjena(7)]);
    renderizarApp('/salon');

    await screen.findByText('Mesa 7');
    expect(screen.getByText('Ocupada · otro mesero')).toBeInTheDocument();
    expect(tarjeta(7)).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('link', { name: /Mesa 7/ })).not.toBeInTheDocument();
  });

  it('Mesa_libre_abre_el_borrador_sin_crear_pedido', async () => {
    conSesion();
    mesasEnElServidor([mesa(4)]);
    let creados = 0;
    servidor.use(
      http.post(`${config.apiUrl}/api/pedidos`, () => {
        creados++;
        return HttpResponse.json({});
      }),
    );
    const router = renderizarApp('/salon');

    await userEvent.click(await screen.findByRole('link', { name: /Mesa 4/ }));

    expect(router.state.location.pathname).toBe('/salon/mesas/mesa-4/nuevo');
    expect(creados).toBe(0); // la mesa no se ocupa hasta el primer "Enviar a cocina" (RF-07)
  });

  it('Mesa_propia_abre_su_pedido', async () => {
    conSesion();
    mesasEnElServidor([mesaOcupada(2, { id: 'pedido-12' })]);
    const router = renderizarApp('/salon');

    await userEvent.click(await screen.findByRole('link', { name: /Mesa 2/ }));

    expect(router.state.location.pathname).toBe('/salon/pedidos/pedido-12');
  });

  it('Sin_pedidos_crear_no_abre_mesas_libres_ni_para_llevar', async () => {
    conSesion(['mesas.gestionar']);
    mesasEnElServidor([mesa(1)]);
    renderizarApp('/salon');

    await screen.findByText('Mesa 1');
    expect(tarjeta(1)).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('link', { name: /Para llevar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Pedidos de hoy/ })).toHaveAttribute(
      'href',
      '/salon/pedidos',
    );
  });

  it('Para_llevar_abre_una_comanda_sin_mesa', async () => {
    conSesion();
    mesasEnElServidor([mesa(1)]);
    renderizarApp('/salon');

    expect(await screen.findByRole('link', { name: /Para llevar/ })).toHaveAttribute(
      'href',
      '/salon/para-llevar/nuevo',
    );
  });

  it('Sin_mesas_muestra_el_vacio', async () => {
    conSesion();
    mesasEnElServidor([]);
    renderizarApp('/salon');

    expect(await screen.findByText('Aún no hay mesas en este local.')).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    conSesion();
    const llamadas = { total: 0 };
    servidor.use(
      http.get(urlMesas, () => {
        llamadas.total++;
        return llamadas.total === 1 ? HttpResponse.error() : HttpResponse.json([mesa(1)]);
      }),
    );
    renderizarApp('/salon');

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('No hay conexión con el servidor');
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Mesa 1')).toBeInTheDocument();
  });

  it('Error_403_dice_sin_permiso_sin_reintentar', async () => {
    conSesion();
    mesasEnElServidor(HttpResponse.json({ status: 403, title: 'Forbidden' }, { status: 403 }));
    renderizarApp('/salon');

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('No tienes permiso para ver esta sección.');
    expect(within(aviso).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('RF-08 Salón al día', () => {
  afterEach(() => {
    vi.useRealTimers();
    focusManager.setFocused(undefined);
  });

  it('El_plano_se_vuelve_a_pedir_cada_15_s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    const llamadas = mesasEnElServidor([mesa(1)]);
    renderizarApp('/salon');
    await screen.findByText('Mesa 1');
    expect(llamadas.total).toBe(1);

    await vi.advanceTimersByTimeAsync(14_000);
    expect(llamadas.total).toBe(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(llamadas.total).toBe(2);
  });

  it('Con_la_pestana_oculta_no_se_pide', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion();
    const llamadas = mesasEnElServidor([mesa(1)]);
    renderizarApp('/salon');
    await screen.findByText('Mesa 1');

    focusManager.setFocused(false);
    await vi.advanceTimersByTimeAsync(45_000);
    expect(llamadas.total).toBe(1);

    focusManager.setFocused(true); // vuelve a la pestaña: se pide en el acto
    await vi.waitFor(() => expect(llamadas.total).toBe(2));
  });
});
