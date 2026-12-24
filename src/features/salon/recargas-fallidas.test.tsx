import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { carta, mesaOcupada, pedido, resumen } from './datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;
const PEDIDO = '/api/pedidos/pedido-12';

function responder(ruta: string, respuesta: () => Response) {
  servidor.use(http.get(url(ruta), respuesta));
}

function abrir(ruta: string) {
  iniciarSesion(crearAuth({ permisos: permisosDeRol.mesero }));
  responder('/api/carta', () => HttpResponse.json(carta()));
  responder(PEDIDO, () => HttpResponse.json(pedido()));
  responder('/api/mesas', () => HttpResponse.json([mesaOcupada(4)]));
  responder('/api/pedidos', () =>
    HttpResponse.json({ items: [resumen(12)], pagina: 1, tamano: 20, total: 1, totalPaginas: 1 }),
  );
  const queryClient = crearQueryClientDePrueba();
  renderizarApp(ruta, { queryClient });
  return queryClient;
}

/** Lo mismo que hace el polling (RF-08): pedir otra vez lo que está en pantalla. */
async function recargar(queryClient: ReturnType<typeof crearQueryClientDePrueba>) {
  await queryClient.invalidateQueries();
}

describe('RF-04 Una recarga fallida no borra la pantalla (Salón)', () => {
  it.each([
    ['El_plano', '/salon', '/api/mesas', 'Mesa 4'],
    ['La_comanda', '/salon/pedidos/pedido-12', PEDIDO, 'Pedido n.º 12'],
    ['La_carta', '/salon/pedidos/pedido-12', '/api/carta', 'Ceviche'],
    ['Pedidos_de_hoy', '/salon/pedidos', '/api/pedidos', 'Para llevar|Mesa 4'],
  ])('%s_sigue_a_la_vista_y_un_toast_avisa', async (_, ruta, endpoint, texto) => {
    const queryClient = abrir(ruta);
    const visible = new RegExp(texto);
    expect((await screen.findAllByText(visible)).length).toBeGreaterThan(0);

    responder(endpoint, () => new HttpResponse(null, { status: 500 }));
    await recargar(queryClient);

    await waitFor(() => expect(document.querySelector('[data-sonner-toast]')).not.toBeNull());
    expect(screen.getAllByText(visible).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('Sin_red_en_una_recarga_los_platos_por_enviar_siguen_a_la_vista', async () => {
    const queryClient = abrir('/salon/pedidos/pedido-12');
    await userEvent.click(await screen.findByRole('button', { name: /^Ceviche/ }));

    responder(PEDIDO, () => HttpResponse.error());
    await recargar(queryClient);

    await waitFor(() => expect(document.querySelector('[data-sonner-toast]')).not.toBeNull());
    expect(screen.getByRole('listitem', { name: 'Por enviar: Ceviche' })).toBeInTheDocument();
  });

  it('Si_el_pedido_ya_no_es_mio_la_recarga_si_lo_dice', async () => {
    // Un 404 no es pasajero: seguir mostrando el pedido engañaría.
    const queryClient = abrir('/salon/pedidos/pedido-12');
    await screen.findByRole('heading', { name: 'Pedido n.º 12' });

    responder(PEDIDO, () => new HttpResponse(null, { status: 404 }));
    await recargar(queryClient);

    expect(
      await screen.findByText('Este pedido no existe o lo atiende otro mesero.'),
    ).toBeInTheDocument();
  });
});
