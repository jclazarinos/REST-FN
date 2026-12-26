import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { PedidoDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { enviosACocina } from './comandas';
import { carta, chicha, detalle, mesa, pedido } from './datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;
const AHORA = '2026-12-19T19:30:00Z';

let print: MockInstance<typeof window.print>;
/** Lo que había en la hoja al llamar a print(): es lo que saldría por la etiquetera. */
let hojas: string[];
beforeEach(() => {
  hojas = [];
  print = vi.spyOn(window, 'print').mockImplementation(() => {
    hojas.push(comanda()?.textContent ?? '');
  });
});
afterEach(() => print.mockRestore());

const comanda = () => document.querySelector('article[aria-label^="Comanda del pedido"]');
const listo = (cambios: Parameters<typeof detalle>[0] = {}) =>
  detalle({ estadoCocina: 'Listo', ...cambios });
const bebida = (cambios: Parameters<typeof detalle>[0] = {}) =>
  listo({
    id: 'det-bebida',
    productoId: chicha.productoId,
    producto: chicha.nombre,
    requiereCocina: false,
    ...cambios,
  });

function preparar(
  respuesta: PedidoDto,
  { inicial = respuesta, pantallaCocina = false, permisos = permisosDeRol.mesero } = {},
) {
  iniciarSesion(crearAuth({ permisos, local: { ...localPrincipal, pantallaCocina } }));
  let actual = inicial;
  const guardar = () => {
    actual = respuesta;
    return HttpResponse.json(respuesta, { status: 201 });
  };
  servidor.use(
    http.get(url('/api/carta'), () => HttpResponse.json(carta())),
    http.get(url('/api/mesas/mesa-4'), () => HttpResponse.json(mesa(4))),
    http.get(url('/api/pedidos/pedido-12'), () => HttpResponse.json(actual)),
    http.post(url('/api/pedidos'), guardar),
    http.post(url('/api/pedidos/pedido-12/detalles'), guardar),
  );
}

async function enviarLomo(ruta: string) {
  const router = renderizarApp(ruta);
  await userEvent.click(await screen.findByRole('button', { name: /^Lomo saltado/ }));
  await userEvent.click(screen.getByRole('button', { name: /^Enviar a cocina/ }));
  return router;
}

describe('PA-61 Imprimir la comanda', () => {
  it('Al_crear_el_pedido_se_imprime_una_sola_comanda', async () => {
    preparar(
      pedido({
        observaciones: 'Cumpleaños',
        detalles: [listo({ cantidad: 2, nota: 'sin cebolla' }), bebida()],
      }),
    );
    await enviarLomo('/salon/mesas/mesa-4/nuevo');

    expect(await screen.findByRole('heading', { name: 'Pedido n.º 12' })).toBeInTheDocument();
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(hojas[0]).toMatch(/Mesa 4.*n\.º 12.*13:05.*Ana Torres.*2 x.*Lomo saltado.*sin cebolla/);
    expect(hojas[0]).toContain('Cumpleaños');
    expect(hojas[0]).not.toContain('Chicha'); // cocina no la prepara
    expect(hojas[0]).not.toContain('S/'); // la comanda va sin precios
    expect(hojas[0]).not.toContain('REIMPRESIÓN');

    act(() => void window.dispatchEvent(new Event('afterprint')));
    expect(comanda()).toBeNull(); // deja libre la hoja para el siguiente ticket
  });

  it('Al_agregar_platos_solo_se_imprime_lo_nuevo', async () => {
    const primero = listo({ id: 'det-0', producto: 'Ceviche' });
    preparar(pedido({ detalles: [primero, listo({ enviadoEn: AHORA })] }), {
      inicial: pedido({ detalles: [primero] }),
    });
    await enviarLomo('/salon/pedidos/pedido-12');

    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(hojas[0]).toContain('Lomo saltado');
    expect(hojas[0]).not.toContain('Ceviche');
  });

  it('Con_pantalla_de_cocina_no_se_imprime_aunque_la_sesion_no_lo_sepa', async () => {
    // Acaban de encenderla: la sesión aún dice que no hay pantalla, pero el plato nació Pendiente.
    preparar(pedido({ detalles: [detalle()] }));
    await enviarLomo('/salon/mesas/mesa-4/nuevo');

    expect(await screen.findByText('Pedido n.º 12 enviado a cocina.')).toBeInTheDocument();
    expect(print).not.toHaveBeenCalled();
  });

  it('Si_solo_van_bebidas_no_se_imprime', async () => {
    // Las bebidas nacen Listas y el lomo es de un envío anterior: no se repite.
    preparar(pedido({ detalles: [listo(), bebida({ enviadoEn: AHORA })] }), {
      inicial: pedido({ detalles: [listo()] }),
    });
    await enviarLomo('/salon/pedidos/pedido-12');

    expect(await screen.findByText('Platos enviados a cocina.')).toBeInTheDocument();
    expect(print).not.toHaveBeenCalled();
  });

  it('Reimprimir_saca_solo_el_envio_elegido', async () => {
    preparar(
      pedido({
        detalles: [listo(), listo({ id: 'det-2', producto: 'Ceviche', enviadoEn: AHORA })],
      }),
    );
    renderizarApp('/salon/pedidos/pedido-12');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Reimprimir comanda de las 14:30' }),
    );

    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(hojas[0]).toMatch(/REIMPRESIÓN.*Ceviche/);
    expect(hojas[0]).not.toContain('Lomo');
  });

  it('Con_pantalla_de_cocina_no_ofrece_reimprimir', async () => {
    preparar(pedido({ detalles: [listo()] }), { pantallaCocina: true });
    renderizarApp('/salon/pedidos/pedido-12');
    await screen.findByRole('listitem', { name: '1 × Lomo saltado' });
    expect(screen.queryByRole('button', { name: /Reimprimir/ })).not.toBeInTheDocument();
  });

  it('Los_envios_no_cuentan_cancelados_ni_bebidas', () => {
    const p = pedido({
      detalles: [
        listo(),
        bebida(),
        listo({ id: 'det-2', estadoCocina: 'Cancelado', enviadoEn: AHORA }),
      ],
    });
    expect(enviosACocina(p).map((e) => e.platos.map((d) => d.id))).toEqual([['det-1']]);
  });
});

describe('PA-62 Salón sin pantalla de cocina', () => {
  it('El_mozo_entrega_y_pide_la_cuenta', async () => {
    preparar(pedido({ detalles: [listo()] }));
    const llamadas: string[] = [];
    servidor.use(
      http.post(url('/api/pedidos/pedido-12/detalles/det-1/entregar'), () => {
        llamadas.push('entregar');
        return HttpResponse.json(pedido({ detalles: [listo({ estadoCocina: 'Entregado' })] }));
      }),
      http.post(url('/api/pedidos/pedido-12/pedir-cuenta'), () => {
        llamadas.push('cuenta');
        return HttpResponse.json(
          pedido({ estado: 'PorCobrar', detalles: [listo({ estadoCocina: 'Entregado' })] }),
        );
      }),
    );
    renderizarApp('/salon/pedidos/pedido-12');
    const plato = within(await screen.findByRole('listitem', { name: '1 × Lomo saltado' }));
    expect(plato.getByText('Enviado')).toBeInTheDocument(); // no "Listo": nadie lo marcó
    await userEvent.click(plato.getByRole('button', { name: 'Entregar' }));
    expect(await plato.findByText('Entregado')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Pedir la cuenta' }));
    const dialogo = screen.queryByRole('alertdialog');
    if (dialogo)
      await userEvent.click(within(dialogo).getByRole('button', { name: 'Pedir la cuenta' }));
    await waitFor(() => expect(llamadas).toEqual(['entregar', 'cuenta']));
  });
});
