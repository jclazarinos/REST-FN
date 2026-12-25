import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { InsumoDto } from '@/api/generado/modelos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  encargado,
  insumo,
  movimiento,
  pagina,
  papa,
  problema,
  urlInsumos,
  urlInventario,
} from '../datos-de-prueba';

async function abrir(responder: () => Response, total?: number) {
  encargado();
  const s = { items: [insumo(), papa] as InsumoDto[], cuerpos: [] as unknown[] };
  servidor.use(
    http.get(urlInsumos, () => pagina(s.items, total)),
    http.post(`${urlInventario}/conteos`, async ({ request }) => {
      s.cuerpos.push(await request.json());
      return responder();
    }),
  );
  renderizarApp('/inventario/conteo');
  await screen.findByRole('list', { name: 'Insumos por contar' });
  return s;
}
const fila = (nombre: string) => within(screen.getByRole('group', { name: nombre }));
const contado = (nombre: string) => fila(nombre).getByLabelText('Contado (g)');
const guardar = () => screen.getByRole('button', { name: 'Guardar conteo' });
const motivo = () => screen.getByLabelText('Motivo');

describe('PA-59 Conteo físico', () => {
  it('Muestra_la_diferencia_y_la_guarda', async () => {
    const s = await abrir(() => {
      s.items = [insumo({ stock: 4800.5 }), papa];
      return HttpResponse.json([movimiento({ tipo: 'Ajuste' })]);
    });
    expect(guardar()).toBeDisabled();
    await userEvent.type(contado('Carne'), '4800,5');
    expect(fila('Carne').getByText('Faltan 199.5 g')).toBeInTheDocument();
    await userEvent.type(contado('Papa'), '900');
    expect(fila('Papa').getByText('Sobran 100 g')).toBeInTheDocument();
    await userEvent.clear(contado('Papa'));
    await userEvent.type(contado('Papa'), '800');
    expect(fila('Papa').getByText('Coincide')).toBeInTheDocument();
    await userEvent.type(motivo(), ' Conteo del lunes ');
    await userEvent.click(guardar());

    expect(await screen.findByText('Conteo guardado: 1 insumo corregido.')).toBeInTheDocument();
    expect(s.cuerpos).toEqual([
      {
        motivo: 'Conteo del lunes',
        lineas: [
          { insumoId: 'ins-carne', contado: 4800.5, stockVisto: 5000 },
          { insumoId: 'ins-papa', contado: 800, stockVisto: 800 },
        ],
      },
    ]);
    expect(await fila('Carne').findByText('En el sistema: 4,800.5 g')).toBeInTheDocument();
    expect(contado('Carne')).toHaveValue('');
  });

  it('Datos_invalidos_no_se_envian', async () => {
    const s = await abrir(() => HttpResponse.json([]));
    await userEvent.type(contado('Carne'), 'mucha');
    await userEvent.click(guardar());
    expect(await screen.findByText('Escribe un número, con hasta 3 decimales.')).toBeVisible();
    expect(screen.getByText('Escribe el motivo del conteo.')).toBeInTheDocument();
    await userEvent.type(motivo(), 'Conteo');
    await userEvent.click(guardar());
    expect(s.cuerpos).toHaveLength(0);
  });

  it('Error_409_recarga_y_pide_contar_otra_vez', async () => {
    let choca = true;
    const s = await abrir(() => {
      if (!choca) return HttpResponse.json([]);
      s.items = [insumo({ stock: 4700 }), papa]; // se vendió un plato mientras contaba
      return problema(409, { detail: 'El stock cambió mientras contabas.' });
    });
    await userEvent.type(contado('Carne'), '4900');
    await userEvent.type(motivo(), 'Conteo');
    await userEvent.click(guardar());

    expect(await fila('Carne').findByText(/era 5,000 g/)).toBeInTheDocument();
    expect(guardar()).toBeDisabled();
    choca = false;
    await userEvent.clear(contado('Carne'));
    await userEvent.type(contado('Carne'), '4700');
    await userEvent.click(guardar());
    expect(await screen.findByText('Todo lo contado coincide con el sistema.')).toBeInTheDocument();
    expect(s.cuerpos[1]).toMatchObject({ lineas: [{ contado: 4700, stockVisto: 4700 }] });
  });

  it('Con_conteo_sin_guardar_no_cambia_de_pagina_ni_sale', async () => {
    await abrir(() => HttpResponse.json([]), 120);
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
    await userEvent.type(contado('Carne'), '1');
    expect(screen.queryByText('Página 1 de 3')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Volver al inventario' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir aquí' }));
    await waitFor(() => expect(contado('Carne')).toHaveValue('1'));
  });
});
