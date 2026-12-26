import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { RecetaDto } from '@/api/generado/modelos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  conPermisos,
  insumo,
  pagina,
  papa,
  problema,
  receta,
  urlInsumos,
  urlReceta,
} from '../datos-de-prueba';

async function abrir(inicial: RecetaDto, rechazo?: () => Response | undefined) {
  conPermisos('insumos.gestionar', 'carta.gestionar');
  const s = { actual: inicial, cuerpos: [] as unknown[] };
  servidor.use(
    http.get(urlInsumos, () => pagina([insumo(), papa])),
    http.get(urlReceta, () => HttpResponse.json(s.actual)),
    http.put(urlReceta, async ({ request }) => {
      const cuerpo = (await request.json()) as { items: { insumoId: string; cantidad: number }[] };
      s.cuerpos.push(cuerpo);
      const no = rechazo?.();
      if (no) return no;
      s.actual = {
        ...s.actual,
        version: s.actual.version + 1,
        items: cuerpo.items.map((i) => ({
          ...i,
          insumo: i.insumoId === papa.id ? 'Papa' : 'Carne',
          unidad: 'Gramo',
        })),
      };
      return HttpResponse.json(s.actual);
    }),
  );
  renderizarApp('/carta/productos/prod-1/receta');
  await screen.findByRole('heading', { name: 'Receta de Lomo saltado' });
  await screen.findByRole('region', { name: 'Agregar insumos' });
  return s;
}
const cantidad = (nombre: string) =>
  within(screen.getByRole('group', { name: nombre })).getByLabelText('Cantidad (g)');
const guardar = () => screen.getByRole('button', { name: 'Guardar receta' });

describe('PA-56 Receta', () => {
  it('Guarda_la_receta', async () => {
    const s = await abrir(receta());
    expect(cantidad('Carne')).toHaveValue('200');
    expect(guardar()).toBeDisabled();
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar Papa' }));
    await userEvent.click(guardar());
    expect(await screen.findByText('Escribe la cantidad.')).toBeInTheDocument();
    await userEvent.type(cantidad('Papa'), '100');
    await userEvent.click(guardar());
    expect(await screen.findByText('Receta guardada.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cargar/ })).not.toBeInTheDocument();
    await waitFor(() => expect(guardar()).toBeDisabled());

    await userEvent.click(screen.getByRole('button', { name: 'Quitar Carne' }));
    await userEvent.click(guardar());
    await waitFor(() => expect(s.cuerpos).toHaveLength(2));
    expect(s.cuerpos).toEqual([
      {
        version: 7,
        items: [
          { insumoId: 'ins-carne', cantidad: 200 },
          { insumoId: 'ins-papa', cantidad: 100 },
        ],
      },
      { version: 8, items: [{ insumoId: 'ins-papa', cantidad: 100 }] },
    ]);
  });

  it('Sin_receta_lo_explica', async () => {
    await abrir(receta({ items: [] }));
    expect(screen.getByText(/no descuenta nada del inventario/)).toBeInTheDocument();
  });

  it('Error_409_obliga_a_cargar_la_actual', async () => {
    let choca = true;
    const s = await abrir(receta(), () => {
      if (!choca) return undefined;
      s.actual = receta({ version: 9, items: [{ ...receta().items[0]!, cantidad: 250 }] });
      return problema(409, { detail: 'Otra persona modificó este producto.' });
    });
    await userEvent.type(cantidad('Carne'), '0');
    await userEvent.click(guardar());
    const cargar = await screen.findByRole('button', { name: 'Cargar la receta actual' });
    expect(guardar()).toBeDisabled(); // no se pisa el cambio ajeno
    await userEvent.click(cargar);
    expect(cantidad('Carne')).toHaveValue('250');
    choca = false;
    await userEvent.type(cantidad('Carne'), '.5');
    await userEvent.click(guardar());
    await waitFor(() => expect(s.cuerpos[1]).toMatchObject({ version: 9 }));
  });

  it('Error_422_se_muestra_y_no_pierde_lo_escrito', async () => {
    await abrir(receta(), () => problema(422, { detail: 'El insumo Carne está inactivo.' }));
    await userEvent.type(cantidad('Carne'), '0');
    await userEvent.click(guardar());
    expect(await screen.findByText('El insumo Carne está inactivo.')).toBeInTheDocument();
    expect(cantidad('Carne')).toHaveValue('2000');
  });

  it('Producto_inexistente_y_sin_permiso', async () => {
    conPermisos('insumos.gestionar');
    servidor.use(http.get(urlReceta, () => problema(404, { detail: 'El producto no existe.' })));
    renderizarApp('/carta/productos/prod-1/receta');
    expect(await screen.findByText('El producto no existe.')).toBeInTheDocument();
  });

  it('Sin_insumos_gestionar_no_entra', async () => {
    conPermisos('carta.gestionar');
    renderizarApp('/carta/productos/prod-1/receta');
    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
  });
});
