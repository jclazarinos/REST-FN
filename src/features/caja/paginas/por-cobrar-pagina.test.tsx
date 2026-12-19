import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PedidoResumenDto, TurnoDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { turno } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-19T20:00:00Z')); // 15:00 del 19 en Lima
});
afterEach(() => vi.useRealTimers());

function conSesion(permisos: string[] = permisosDeRol.cajero) {
  iniciarSesion(crearAuth({ permisos }));
}

function conTurno(t: TurnoDto | null = turno()) {
  servidor.use(
    http.get(url('/api/caja/turnos/actual'), () =>
      t ? HttpResponse.json(t) : HttpResponse.json({ status: 404 }, { status: 404 }),
    ),
  );
}

function porCobrar(numero: number, cambios: Partial<PedidoResumenDto> = {}): PedidoResumenDto {
  return {
    id: `pedido-${numero}`,
    fecha: '2026-12-19',
    numero,
    tipo: 'Salon',
    estado: 'PorCobrar',
    mesaId: 'mesa-4',
    mesaNumero: 4,
    meseroId: 'm1',
    mesero: 'Luis Rojas',
    cantidadPlatos: 3,
    subtotal: 70,
    descuento: 0,
    total: 70,
    creadoEn: '2026-12-19T18:05:00Z',
    ...cambios,
  };
}

function pedidosEnElServidor(items: PedidoResumenDto[]) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(url('/api/pedidos'), ({ request }) => {
      consultas.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({
        items,
        pagina: 1,
        tamano: 20,
        total: items.length,
        totalPaginas: 1,
      });
    }),
  );
  return consultas;
}

const fila = (numero: number) =>
  screen.getByRole('link', { name: new RegExp(`${numero}$`) }).closest('tr') as HTMLElement;

describe('PA-09 Por cobrar', () => {
  it('Lista_los_pedidos_por_cobrar_de_todos_los_tipos', async () => {
    conSesion();
    conTurno();
    const consultas = pedidosEnElServidor([
      porCobrar(21, { tipo: 'Delivery', mesaId: null, mesaNumero: null, total: 89.9 }),
      porCobrar(20, { tipo: 'ParaLlevar', mesaId: null, mesaNumero: null }),
      porCobrar(19),
    ]);
    renderizarApp('/caja/por-cobrar');

    await screen.findByRole('link', { name: /21$/ });
    expect(consultas[0]).toEqual({ Estado: 'PorCobrar', Pagina: '1', Tamano: '20' }); // sin fecha
    expect(within(fila(21)).getByText('Delivery')).toBeInTheDocument();
    expect(within(fila(21)).getByText('S/ 89.90')).toBeInTheDocument();
    expect(within(fila(20)).getByText('Para llevar')).toBeInTheDocument();
    expect(within(fila(19)).getByText('Salón · Mesa 4')).toBeInTheDocument();
    expect(within(fila(19)).getByText('13:05')).toBeInTheDocument();
    expect(screen.queryByText('Abre tu turno de caja para cobrar.')).not.toBeInTheDocument();
  });

  it('Un_pedido_de_ayer_muestra_su_fecha', async () => {
    conSesion();
    conTurno();
    pedidosEnElServidor([porCobrar(7, { fecha: '2026-12-18', creadoEn: '2026-12-19T02:30:00Z' })]);
    renderizarApp('/caja/por-cobrar');

    await screen.findByRole('link', { name: /7$/ });
    expect(within(fila(7)).getByText('18/12/2026 21:30')).toBeInTheDocument();
  });

  it('Sin_turno_avisa_que_hay_que_abrirlo', async () => {
    conSesion();
    conTurno(null);
    pedidosEnElServidor([porCobrar(19)]);
    renderizarApp('/caja/por-cobrar');

    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('Abre tu turno de caja para cobrar.');
    expect(within(aviso).getByRole('link', { name: 'Abrir turno' })).toHaveAttribute(
      'href',
      '/caja',
    );
  });

  it('Tocar_un_pedido_abre_su_cobro', async () => {
    conSesion();
    conTurno();
    pedidosEnElServidor([porCobrar(19)]);
    const router = renderizarApp('/caja/por-cobrar');
    await screen.findByRole('link', { name: /19$/ });

    await userEvent.click(within(fila(19)).getByText('Salón · Mesa 4'));

    expect(router.state.location.pathname).toBe('/caja/pedidos/pedido-19');
  });

  it('Sin_pedidos_muestra_el_vacio', async () => {
    conSesion();
    conTurno();
    pedidosEnElServidor([]);
    renderizarApp('/caja/por-cobrar');

    expect(await screen.findByText('No hay pedidos por cobrar.')).toBeInTheDocument();
  });

  it('Sin_pagos_registrar_no_entra', async () => {
    conSesion(['caja.ver_cierres']);
    renderizarApp('/caja/por-cobrar');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
  });
});
