import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { MovimientoInventarioDto } from '@/api/generado/modelos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  encargado,
  insumo,
  movimiento,
  pagina,
  urlInsumos,
  urlInventario,
} from '../datos-de-prueba';

function abrir(ruta: string, items: MovimientoInventarioDto[]) {
  encargado();
  const consultas: string[] = [];
  servidor.use(
    http.get(`${urlInventario}/movimientos`, ({ request }) => {
      consultas.push(new URL(request.url).searchParams.toString());
      return pagina(items);
    }),
    http.get(`${urlInsumos}/ins-carne`, () => HttpResponse.json(insumo())),
  );
  return { consultas, router: renderizarApp(ruta) };
}

describe('PA-60 Movimientos', () => {
  it('Lista_y_filtra_los_movimientos', async () => {
    const { consultas, router } = abrir('/inventario/movimientos?insumo=ins-carne', [
      movimiento({
        id: 'm2',
        tipo: 'Merma',
        cantidad: -200,
        stockResultante: 4800,
        motivo: 'Se cayó',
      }),
      movimiento(),
    ]);
    const lista = await screen.findByRole('list', { name: 'Movimientos' });
    const [merma, compra] = within(lista).getAllByRole('listitem');
    expect(merma).toHaveTextContent(/Carne Merma.*Se cayó.*-200 g.*Quedó en 4,800 g/);
    expect(compra).toHaveTextContent(/19\/12\/2026 20:30 · Ana Torres.*\+5,000 g/); // hora de Lima
    expect(await screen.findByText('Carne', { selector: 'p span' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Mermas' }));
    fireEvent.change(screen.getByLabelText('Desde el día'), { target: { value: '2026-12-01' } });
    await waitFor(() =>
      expect(consultas.at(-1)).toBe(
        'Pagina=1&Tamano=30&Tipo=Merma&InsumoId=ins-carne&Desde=2026-12-01',
      ),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ver todos los insumos' }));
    await waitFor(() => expect(router.state.location.search).toBe('?tipo=mermas&desde=2026-12-01'));
  });

  it('Platos_anulados_tienen_su_filtro', async () => {
    const { consultas } = abrir('/inventario/movimientos', [
      movimiento({ tipo: 'Anulacion', cantidad: 200, motivo: 'Pedido #12: 1 × Lomo saltado' }),
    ]);
    expect(await screen.findByRole('list', { name: 'Movimientos' })).toHaveTextContent(
      /Plato anulado.*\+200 g/,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Platos anulados' }));
    await waitFor(() => expect(consultas.at(-1)).toContain('Tipo=Anulacion'));
  });

  it('Fechas_al_reves_avisa_y_no_consulta', async () => {
    const { consultas } = abrir('/inventario/movimientos?desde=2026-12-10&hasta=2026-12-01', []);
    expect(await screen.findByText('Debe ser igual o posterior a "Desde".')).toBeInTheDocument();
    expect(consultas).toHaveLength(0);
  });

  it('Sin_movimientos_lo_dice', async () => {
    abrir('/inventario/movimientos', []);
    expect(await screen.findByText(/Aún no hay movimientos/)).toBeInTheDocument();
  });
});
