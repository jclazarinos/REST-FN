import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { TurnoDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { ajuste, turno } from '../datos-de-prueba';

const url = `${config.apiUrl}/api/caja/turnos/turno-1`;
const cerrado = (cambios: Partial<TurnoDto> = {}) =>
  turno({
    abierto: false,
    cerradoEn: '2026-12-20T02:00:00Z',
    montoDeclarado: 315.5,
    diferencia: -5,
    observaciones: 'Faltó un vuelto',
    ...cambios,
  });

function abrir(respuesta: TurnoDto) {
  iniciarSesion(crearAuth({ permisos: ['caja.ver_cierres'] }));
  servidor.use(http.get(url, () => HttpResponse.json(respuesta)));
  renderizarApp('/caja/cierres/turno-1');
  return screen.findByRole('heading', { name: 'Turno de Ana Torres' });
}

/** El valor que acompaña a una etiqueta del cuadre. */
const dato = (etiqueta: string) =>
  screen.getByText(etiqueta, { selector: 'dt' }).nextElementSibling;

describe('PA-39 Detalle de un cierre', () => {
  it('Muestra_el_cuadre_y_lo_cobrado_por_metodo', async () => {
    await abrir(cerrado());

    expect(screen.getByText('De 19/12/2026 08:00 a 19/12/2026 21:00')).toBeInTheDocument();
    expect(screen.getByText('Faltante S/ 5.00', { selector: 'header *' })).toBeInTheDocument();
    expect(dato('Monto inicial')).toHaveTextContent('S/ 200.00');
    expect(dato('Total cobrado')).toHaveTextContent('S/ 350.50');
    expect(dato('Efectivo esperado')).toHaveTextContent('S/ 320.50');
    expect(dato('Efectivo contado')).toHaveTextContent('S/ 315.50');
    const metodos = screen.getByRole('table', { name: 'Cobrado por método' });
    expect(within(metodos).getByRole('row', { name: /Yape 2 S\/\s230\.00/ })).toBeInTheDocument();
    expect(screen.getByText('Faltó un vuelto')).toBeInTheDocument();
  });

  it('Separa_los_ajustes_del_turno_y_los_posteriores', async () => {
    await abrir(
      cerrado({
        ajustes: [ajuste({ id: 'a1', motivo: 'De un turno anterior', monto: 10 })],
        ajustesPosteriores: [ajuste({ id: 'a2', motivo: 'Era Yape' })],
      }),
    );

    const posteriores = screen.getByRole('region', {
      name: 'Ajustes hechos después sobre pagos de este turno',
    });
    expect(posteriores).toHaveTextContent('20/12/2026 09:10 · Efectivo a Yape');
    expect(posteriores).toHaveTextContent('S/ 25.00');
    expect(posteriores).toHaveTextContent('Era Yape · por Rosa Díaz');
    expect(posteriores).not.toHaveTextContent('De un turno anterior');
    expect(
      screen.getByRole('region', { name: 'Ajustes anotados en este turno' }),
    ).toHaveTextContent('De un turno anterior');
  });

  it('Sin_ajustes_no_aparecen_sus_listas', async () => {
    await abrir(cerrado());
    expect(screen.queryByRole('region', { name: /Ajustes/ })).not.toBeInTheDocument();
  });

  it('Reimprime_el_ticket_del_cierre', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {});
    await abrir(cerrado());

    await userEvent.click(screen.getByRole('button', { name: 'Reimprimir cierre' }));

    expect(imprimir).toHaveBeenCalledOnce();
    const ticket = screen.getByTestId('zona-impresion');
    expect(ticket).toHaveTextContent('Local principalCIERRE DE CAJA');
    expect(ticket).toHaveTextContent('DiferenciaFaltante S/ 5.00');
    imprimir.mockRestore();
  });

  it('Un_turno_abierto_no_se_cierra_ni_se_imprime', async () => {
    await abrir(turno({ totalesPorMetodo: [] }));

    expect(screen.getByText('Abierto')).toBeInTheDocument();
    expect(
      screen.getByText(/Abierto desde 19\/12\/2026 08:00\. Lo cierra Ana Torres/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Efectivo contado')).not.toBeInTheDocument();
    expect(screen.getByText('Aún no hay cobros en este turno.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cerrar turno/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /imprimir/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('zona-impresion')).not.toBeInTheDocument();
  });

  it('Error_404_turno_de_otro_local', async () => {
    iniciarSesion(crearAuth({ permisos: ['caja.ver_cierres'] }));
    servidor.use(http.get(url, () => HttpResponse.json({ status: 404 }, { status: 404 })));
    renderizarApp('/caja/cierres/turno-1');

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Este turno no existe o es de otro local.');
    expect(within(aviso).getByRole('link', { name: 'Ver los cierres' })).toHaveAttribute(
      'href',
      '/caja/cierres',
    );
  });

  it('Error_muestra_reintentar', async () => {
    iniciarSesion(crearAuth({ permisos: ['caja.ver_cierres'] }));
    servidor.use(http.get(url, () => HttpResponse.json({ status: 500 }, { status: 500 })));
    renderizarApp('/caja/cierres/turno-1');
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });

    servidor.use(http.get(url, () => HttpResponse.json(cerrado())));
    await userEvent.click(reintentar);
    expect(await screen.findByRole('heading', { name: 'Turno de Ana Torres' })).toBeInTheDocument();
  });
});

/** El valor de una fila del bloque Atendido. */
const atendido = (etiqueta: string) =>
  within(screen.getByRole('region', { name: 'Atendido con esta caja' })).getByText(etiqueta, {
    selector: 'dt',
  }).nextElementSibling;

describe('RF-25 Atendido y cobrado, por separado', () => {
  it('Muestra_lo_atendido_aparte_de_lo_cobrado', async () => {
    await abrir(cerrado());

    expect(atendido('Pedidos')).toHaveTextContent('6 (1 cancelado)');
    expect(atendido('Total atendido')).toHaveTextContent('S/ 400.00');
    expect(atendido('Cobrado en esta caja')).toHaveTextContent('S/ 300.50');
    expect(atendido('Cobrado en otras cajas')).toHaveTextContent('S/ 60.00');
    expect(atendido('Pendiente de cobro')).toHaveTextContent('S/ 39.50');
    expect(screen.getByText(/es de pedidos que no se abrieron/)).toHaveTextContent('S/ 50.00');
    expect(dato('Total cobrado')).toHaveTextContent('S/ 350.50');
  });
});
