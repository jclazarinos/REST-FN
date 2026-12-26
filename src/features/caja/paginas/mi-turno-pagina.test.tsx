import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { TurnoDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { ajuste, turno } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

function conSesion(permisos: string[] = permisosDeRol.cajero) {
  iniciarSesion(crearAuth({ permisos }));
}

function problema(status: number, detail?: string) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...(detail && { detail }) },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** GET /api/caja/turnos/actual responde, en orden, lo dado (null = 404 sin turno); cuenta las llamadas. */
function turnoActual(...respuestas: (TurnoDto | null | Response)[]) {
  const llamadas = { total: 0 };
  servidor.use(
    http.get(url('/api/caja/turnos/actual'), () => {
      const r = respuestas[Math.min(llamadas.total++, respuestas.length - 1)]!;
      if (r === null) return problema(404, 'No se encontró el turno.');
      return r instanceof Response ? r : HttpResponse.json(r);
    }),
  );
  return llamadas;
}

function alEnviar(ruta: string, respuesta: TurnoDto | Response) {
  const cuerpos: unknown[] = [];
  servidor.use(
    http.post(url(ruta), async ({ request }) => {
      cuerpos.push(await request.json());
      return respuesta instanceof Response
        ? respuesta
        : HttpResponse.json(respuesta, { status: 201 });
    }),
  );
  return cuerpos;
}

describe('PA-08 Mi turno de caja', () => {
  it('Sin_turno_abre_un_turno_con_su_monto_inicial', async () => {
    conSesion();
    turnoActual(null);
    const cuerpos = alEnviar(
      '/api/caja/turnos',
      turno({ montoInicial: 150.5, totalCobrado: 0, totalesPorMetodo: [] }),
    );
    renderizarApp('/caja');

    const campo = await screen.findByLabelText('Monto inicial en efectivo');
    await userEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));
    expect(await screen.findByText('Escribe el monto.')).toBeInTheDocument(); // Zod, sin llamar al backend
    expect(cuerpos).toHaveLength(0);

    await userEvent.type(campo, '150,5');
    await userEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    expect(await screen.findByRole('heading', { name: 'Turno abierto' })).toBeInTheDocument();
    expect(cuerpos).toEqual([{ montoInicial: 150.5 }]);
    expect(screen.getByText('Aún no hay cobros en este turno.')).toBeInTheDocument();
  });

  it('Con_turno_muestra_lo_cobrado_por_metodo', async () => {
    conSesion();
    turnoActual(turno());
    renderizarApp('/caja');

    await screen.findByRole('heading', { name: 'Turno abierto' });
    expect(screen.getByText('Ana Torres · desde 19/12/2026 08:00')).toBeInTheDocument();
    const porMetodo = screen.getByRole('table', { name: 'Cobrado por método' });
    expect(
      within(porMetodo).getByRole('row', { name: /^Efectivo 3 S\/\s120\.50$/ }),
    ).toBeInTheDocument();
    expect(
      within(porMetodo).getByRole('row', { name: /^Yape 2 S\/\s230\.00$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Efectivo esperado').nextSibling).toHaveTextContent('S/ 320.50');
    expect(screen.getByRole('link', { name: 'Por cobrar' })).toHaveAttribute(
      'href',
      '/caja/por-cobrar',
    );
  });

  it('Cerrar_turno_muestra_la_diferencia_antes_de_confirmar', async () => {
    conSesion();
    turnoActual(turno());
    const cerrado = turno({
      abierto: false,
      cerradoEn: '2026-12-20T02:00:00Z',
      montoDeclarado: 310,
      diferencia: -10.5,
      observaciones: 'Faltó cambio',
    });
    const cuerpos = alEnviar('/api/caja/turnos/actual/cerrar', cerrado);
    renderizarApp('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });

    await userEvent.type(screen.getByLabelText('Efectivo contado'), '310');
    await userEvent.type(screen.getByLabelText('Observaciones (opcional)'), 'Faltó cambio');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));

    const dialogo = await screen.findByRole('alertdialog', { name: '¿Cerrar tu turno de caja?' });
    expect(within(dialogo).getByText('Faltante S/ 10.50')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(0); // aún no se cerró: primero se ve el cuadre

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cerrar turno' }));

    expect(await screen.findByRole('heading', { name: 'Turno cerrado' })).toBeInTheDocument();
    expect(cuerpos).toEqual([{ montoDeclarado: 310, observaciones: 'Faltó cambio' }]);
  });

  it('Un_cuadre_exacto_dice_que_cuadra', async () => {
    conSesion();
    turnoActual(turno({ efectivoEsperado: 320.5 }));
    renderizarApp('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });

    await userEvent.type(screen.getByLabelText('Efectivo contado'), '320.50');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));

    expect(
      await within(await screen.findByRole('alertdialog')).findByText('Cuadra'),
    ).toBeInTheDocument();
  });

  it('Error_409_ya_tiene_turno_lo_muestra', async () => {
    conSesion();
    const lecturas = turnoActual(null, turno());
    alEnviar(
      '/api/caja/turnos',
      problema(409, 'Ya tienes un turno abierto en 08:00: ciérralo antes de abrir otro.'),
    );
    renderizarApp('/caja');

    await userEvent.type(await screen.findByLabelText('Monto inicial en efectivo'), '100');
    await userEvent.click(screen.getByRole('button', { name: 'Abrir turno' }));

    expect(await screen.findByRole('heading', { name: 'Turno abierto' })).toBeInTheDocument();
    expect(lecturas.total).toBe(2);
  });

  it('Sin_caja_operar_no_abre_turno', async () => {
    conSesion(['pagos.registrar']); // con solo caja.ver_cierres, /caja lleva a los cierres (PA-38)
    renderizarApp('/caja');

    expect(await screen.findByText(/tu rol no opera caja/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir turno' })).not.toBeInTheDocument();
  });
});

describe('RF-13 Ticket de 80 mm', () => {
  it('Imprimir_llama_a_window_print_con_el_ticket_montado', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {});
    conSesion();
    turnoActual(turno());
    alEnviar(
      '/api/caja/turnos/actual/cerrar',
      turno({
        abierto: false,
        cerradoEn: '2026-12-20T02:00:00Z',
        montoDeclarado: 320.5,
        diferencia: 0,
      }),
    );
    renderizarApp('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });
    await userEvent.type(screen.getByLabelText('Efectivo contado'), '320.5');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cerrar turno' }),
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Imprimir cierre' }));

    expect(imprimir).toHaveBeenCalledOnce();
    const ticket = screen.getByTestId('zona-impresion');
    expect(ticket.parentElement).toBe(document.body); // fuera de la app: al imprimir es lo único que sale
    expect(ticket).toHaveTextContent('CIERRE DE CAJA');
    expect(ticket).toHaveTextContent('Efectivo (3)S/ 120.50');
    expect(ticket).toHaveTextContent('DiferenciaCuadra');
    expect(ticket).toHaveTextContent('Pedidos abiertos en el turno6');
    imprimir.mockRestore();
  });

  it('Sin_ticket_no_queda_zona_de_impresion', async () => {
    conSesion();
    turnoActual(turno());
    renderizarApp('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });

    await waitFor(() => expect(screen.queryByTestId('zona-impresion')).not.toBeInTheDocument());
  });
});

describe('PA-16 Ajustes anotados en el turno', () => {
  it('Mi_turno_lista_los_ajustes_anotados', async () => {
    conSesion();
    turnoActual(
      turno({
        ajustes: [
          ajuste({ monto: 25, motivo: 'Era Yape, se marcó Efectivo', registradoPor: 'Rosa Díaz' }),
        ],
      }),
    );
    renderizarApp('/caja');

    const seccion = await screen.findByRole('region', { name: 'Ajustes anotados en este turno' });
    expect(within(seccion).getByText('No cambian tu efectivo esperado.')).toBeInTheDocument();
    const item = within(seccion).getByRole('listitem');
    expect(item).toHaveTextContent('09:10 · Efectivo a Yape');
    expect(item).toHaveTextContent('S/ 25.00');
    expect(item).toHaveTextContent('Era Yape, se marcó Efectivo · por Rosa Díaz');
    // RN-132: el esperado no cambia por un ajuste.
    expect(screen.getByText('Efectivo esperado').nextSibling).toHaveTextContent('S/ 320.50');
  });

  it('Sin_ajustes_no_muestra_la_seccion', async () => {
    conSesion();
    turnoActual(turno());
    renderizarApp('/caja');

    await screen.findByRole('heading', { name: 'Turno abierto' });
    expect(
      screen.queryByRole('region', { name: 'Ajustes anotados en este turno' }),
    ).not.toBeInTheDocument();
  });
});

/** El valor de una fila del bloque Atendido. */
const atendido = (etiqueta: string) =>
  within(screen.getByRole('region', { name: 'Atendido con esta caja' })).getByText(etiqueta, {
    selector: 'dt',
  }).nextElementSibling;

describe('RF-25 Atendido y cobrado, por separado', () => {
  it('Muestra_lo_atendido_aparte_de_lo_cobrado', async () => {
    conSesion();
    turnoActual(turno());
    renderizarApp('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });

    expect(atendido('Pedidos')).toHaveTextContent('6 (1 cancelado)');
    expect(atendido('Total atendido')).toHaveTextContent('S/ 400.00');
    expect(atendido('Cobrado en esta caja')).toHaveTextContent('S/ 300.50');
    expect(atendido('Cobrado en otras cajas')).toHaveTextContent('S/ 60.00');
    expect(atendido('Pendiente de cobro')).toHaveTextContent('S/ 39.50');
    expect(screen.getByText(/es de pedidos que no se abrieron/)).toHaveTextContent('S/ 50.00');
    expect(screen.getByText('Efectivo esperado').nextSibling).toHaveTextContent('S/ 320.50');
  });

  it('Ultima_caja_con_pedidos_sin_cobrar_muestra_el_motivo', async () => {
    conSesion();
    turnoActual(turno());
    const motivo =
      'Es la última caja abierta del local y quedan 2 pedidos sin cobrar (#1 del 19/12, #2 del 19/12).';
    alEnviar('/api/caja/turnos/actual/cerrar', problema(422, motivo));
    renderizarApp('/caja');
    await screen.findByRole('heading', { name: 'Turno abierto' });
    await userEvent.type(screen.getByLabelText('Efectivo contado'), '320.5');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar turno' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cerrar turno' }),
    );

    expect(await screen.findByText(motivo)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Turno abierto' })).toBeInTheDocument();
    expect(screen.getByLabelText('Efectivo contado')).toHaveValue('320.5');
  });
});
