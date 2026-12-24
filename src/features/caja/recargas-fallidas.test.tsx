import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { cuentas, pedidoPorCobrar, turno } from './datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;
const PEDIDO = '/api/pedidos/pedido-12';

function responder(ruta: string, respuesta: () => Response) {
  servidor.use(http.get(url(ruta), respuesta));
}

function abrir(ruta: string) {
  iniciarSesion(crearAuth({ permisos: permisosDeRol.cajero }));
  responder(PEDIDO, () => HttpResponse.json(pedidoPorCobrar()));
  responder(`${PEDIDO}/cuentas`, () => HttpResponse.json(cuentas([])));
  responder('/api/caja/turnos/actual', () => HttpResponse.json(turno()));
  responder('/api/pedidos', () =>
    HttpResponse.json({ items: [], pagina: 1, tamano: 20, total: 0, totalPaginas: 0 }),
  );
  const queryClient = crearQueryClientDePrueba();
  renderizarApp(ruta, { queryClient });
  return queryClient;
}

describe('RF-04 Una recarga fallida no borra la pantalla (Caja)', () => {
  it.each([
    ['Mi_turno', '/caja', '/api/caja/turnos/actual', 'Turno abierto'],
    ['Por_cobrar', '/caja/por-cobrar', '/api/pedidos', 'No hay pedidos por cobrar.'],
    ['Cobrar_si_falla_el_pedido', '/caja/pedidos/pedido-12', PEDIDO, 'Cobrar pedido n.º 12'],
    [
      'Cobrar_si_fallan_las_cuentas',
      '/caja/pedidos/pedido-12',
      `${PEDIDO}/cuentas`,
      'Cobrar pedido n.º 12',
    ],
  ])('%s_sigue_a_la_vista_y_un_toast_avisa', async (_, ruta, endpoint, texto) => {
    const queryClient = abrir(ruta);
    await screen.findByText(texto);

    responder(endpoint, () => new HttpResponse(null, { status: 500 }));
    await queryClient.invalidateQueries();

    await waitFor(() => expect(document.querySelector('[data-sonner-toast]')).not.toBeNull());
    expect(screen.getByText(texto)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('Si_el_pedido_ya_no_existe_la_recarga_si_lo_dice', async () => {
    const queryClient = abrir('/caja/pedidos/pedido-12');
    await screen.findByText('Cobrar pedido n.º 12');

    responder(PEDIDO, () => new HttpResponse(null, { status: 404 }));
    await queryClient.invalidateQueries();

    expect(await screen.findByText('Este pedido no existe en este local.')).toBeInTheDocument();
  });
});
