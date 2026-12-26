import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  encargado,
  gaseosa,
  insumo,
  pagina,
  problema,
  urlInsumos,
  urlInventario,
} from '../datos-de-prueba';

async function abrir(responder: () => Response = () => HttpResponse.json([])) {
  encargado();
  const cuerpos: unknown[] = [];
  servidor.use(
    http.get(urlInsumos, () => pagina([insumo(), gaseosa])),
    http.post(`${urlInventario}/compras`, async ({ request }) => {
      cuerpos.push(await request.json());
      return responder();
    }),
  );
  const router = renderizarApp('/inventario/compra');
  await screen.findByRole('button', { name: 'Agregar Carne' });
  return { cuerpos, router };
}
const tocar = (nombre: string) => userEvent.click(screen.getByRole('button', { name: nombre }));
const linea = (nombre: string) => within(screen.getByRole('group', { name: nombre }));

async function llenarCarne() {
  await userEvent.type(screen.getByLabelText('Proveedor o boleta'), 'Mercado, boleta 1');
  await tocar('Agregar Carne');
  await userEvent.type(linea('Carne').getByLabelText('Cantidad (g)'), '5000');
  await userEvent.type(linea('Carne').getByLabelText('Costo total'), '160');
}

describe('PA-57 Registrar compra', () => {
  it('Registra_varias_lineas', async () => {
    const { cuerpos, router } = await abrir();
    await llenarCarne();
    expect(linea('Carne').getByText(/Sale a S\/\s32\.00 por kg/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carne ya está agregado' })).toBeDisabled();
    await tocar('Agregar Gaseosa');
    await userEvent.type(linea('Gaseosa').getByLabelText('Cantidad (unid.)'), '24');
    await userEvent.type(linea('Gaseosa').getByLabelText('Costo total'), '60,50');
    expect(screen.getByText(/Total S\/\s220\.50/)).toBeInTheDocument();
    await tocar('Registrar compra');

    expect(await screen.findByText('Compra registrada. El stock ya subió.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/inventario'); // sin el aviso de salir
    expect(cuerpos).toEqual([
      {
        motivo: 'Mercado, boleta 1',
        lineas: [
          { insumoId: 'ins-carne', cantidad: 5000, costoTotal: 160 },
          { insumoId: 'ins-gaseosa', cantidad: 24, costoTotal: 60.5 },
        ],
      },
    ]);
  });

  it('Datos_invalidos_no_se_envian', async () => {
    const { cuerpos } = await abrir();
    await tocar('Registrar compra');
    expect(await screen.findByText('Agrega al menos un insumo.')).toBeInTheDocument();
    expect(screen.getByText(/Escribe de dónde vino/)).toBeInTheDocument();
    await tocar('Agregar Carne');
    await userEvent.type(linea('Carne').getByLabelText('Cantidad (g)'), '1.2345');
    await tocar('Registrar compra');
    expect(await screen.findByText('Escribe un número, con hasta 3 decimales.')).toBeVisible();
    expect(linea('Carne').getByText('Escribe el monto.')).toBeInTheDocument();
    await tocar('Quitar Carne');
    expect(screen.queryByRole('group', { name: 'Carne' })).not.toBeInTheDocument();
    expect(cuerpos).toHaveLength(0);
  });

  it('Error_400_marca_la_linea_y_422_el_formulario', async () => {
    let respuesta = problema(400, { errors: { 'Lineas[0].Cantidad': ['Es demasiado.'] } });
    const { cuerpos } = await abrir(() => respuesta);
    await llenarCarne();
    await tocar('Registrar compra');
    expect(await linea('Carne').findByText('Es demasiado.')).toBeInTheDocument();
    respuesta = problema(422, { detail: 'El insumo Carne está inactivo.' });
    await userEvent.type(linea('Carne').getByLabelText('Cantidad (g)'), '0');
    await tocar('Registrar compra');
    expect(await screen.findByText('El insumo Carne está inactivo.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(2);
  });

  it('Salir_con_datos_pide_confirmacion', async () => {
    const { router } = await abrir();
    await tocar('Agregar Carne');
    await userEvent.click(screen.getByRole('link', { name: 'Volver al inventario' }));
    expect(await screen.findByText('La compra no está registrada')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/inventario/compra');
    await tocar('Salir sin registrar');
    await waitFor(() => expect(router.state.location.pathname).toBe('/inventario'));
  });
});
