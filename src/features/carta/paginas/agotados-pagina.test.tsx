import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { CartaDto, ItemCartaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { problema } from '../datos-de-prueba';

const urlCarta = `${config.apiUrl}/api/carta`;

function plato(productoId: string, nombre: string, agotado = false): ItemCartaDto {
  return { productoId, nombre, descripcion: null, precio: 20, agotado, requiereCocina: true };
}

interface Opciones {
  ruta?: string;
  permisos?: string[];
  platos?: ItemCartaDto[];
  /** Si devuelve una respuesta, el servidor rechaza el cambio y no lo guarda. */
  rechazo?: (productoId: string) => Response | null;
}

/** La carta vive en el "servidor": la cola de un plato cambia su disponibilidad. */
async function abrir({
  ruta = '/carta/hoy',
  permisos = permisosDeRol.cocinero,
  platos = [plato('lomo', 'Lomo saltado'), plato('aji', 'Ají de gallina', true)],
  rechazo = () => null,
}: Opciones = {}) {
  iniciarSesion(crearAuth({ permisos }));
  let fondos = platos;
  const envios: { id: string; cuerpo: unknown }[] = [];
  servidor.use(
    http.get(urlCarta, () =>
      HttpResponse.json({
        localId: localPrincipal.id,
        fecha: '2026-12-24',
        categorias: [
          { id: 'fondos', nombre: 'Fondos', orden: 2, productos: fondos },
          { id: 'entradas', nombre: 'Entradas', orden: 1, productos: [plato('causa', 'Causa')] },
        ],
      } satisfies CartaDto),
    ),
    http.patch(`${urlCarta}/:id/disponibilidad`, async ({ params, request }) => {
      const id = String(params.id);
      const cuerpo = (await request.json()) as { agotado: boolean };
      envios.push({ id, cuerpo });
      await delay(id === 'lento' ? 200 : 20);
      const no = rechazo(id);
      if (no) return no;
      fondos = fondos.map((p) => (p.productoId === id ? { ...p, ...cuerpo } : p));
      return HttpResponse.json(fondos.find((p) => p.productoId === id) ?? plato(id, 'Causa', true));
    }),
  );
  renderizarApp(ruta);
  await screen.findByRole('list', { name: 'Entradas' });
  return envios;
}

const lista = (nombre: string | RegExp) => screen.getByRole('list', { name: nombre });
const boton = (nombre: string, donde = lista('Fondos')) =>
  within(donde).getByRole('button', { name: nombre });

describe('PA-33 Agotados de hoy', () => {
  it('Muestra_la_carta_por_categoria_y_los_agotados', async () => {
    await abrir();

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Agotados (1)',
      'Entradas',
      'Fondos',
    ]);
    expect(lista('Agotados (1)')).toHaveTextContent('Ají de gallina');
    expect(lista('Agotados (1)')).not.toHaveTextContent('Lomo saltado');
    // También sigue en su categoría: nada se mueve bajo el dedo.
    const [lomo, aji] = within(lista('Fondos')).getAllByRole('listitem');
    expect(lomo).toHaveTextContent(/Lomo saltado S\/ 20\.00/);
    expect(within(lomo!).queryByText('Agotado')).not.toBeInTheDocument();
    expect(within(aji!).getByText('Agotado')).toBeInTheDocument();
  });

  it('Marcar_y_reponer_envian_el_cambio', async () => {
    const envios = await abrir();

    await userEvent.click(boton('Marcar agotado Lomo saltado'));
    expect(await screen.findByRole('list', { name: 'Agotados (2)' })).toHaveTextContent(
      'Lomo saltado',
    );
    await userEvent.click(boton('Reponer Lomo saltado'));
    await screen.findByRole('list', { name: 'Agotados (1)' });
    await userEvent.click(boton('Reponer Ají de gallina', lista('Agotados (1)')));

    await waitFor(() =>
      expect(screen.queryByRole('list', { name: /Agotados/ })).not.toBeInTheDocument(),
    );
    expect(envios).toEqual([
      { id: 'lomo', cuerpo: { agotado: true } },
      { id: 'lomo', cuerpo: { agotado: false } },
      { id: 'aji', cuerpo: { agotado: false } },
    ]);
  });

  it('Doble_toque_envia_una_vez', async () => {
    const envios = await abrir();
    const elBoton = boton('Marcar agotado Lomo saltado');
    fireEvent.click(elBoton);
    fireEvent.click(elBoton);

    await screen.findByRole('list', { name: 'Agotados (2)' });
    expect(envios).toHaveLength(1);
  });

  it('Dos_platos_seguidos_se_guardan_los_dos', async () => {
    const envios = await abrir({
      platos: [plato('lomo', 'Lomo saltado'), plato('arroz', 'Arroz chaufa')],
    });
    fireEvent.click(boton('Marcar agotado Lomo saltado'));
    fireEvent.click(boton('Marcar agotado Arroz chaufa'));
    expect(boton('Marcar agotado Lomo saltado')).toBeDisabled();

    await screen.findByRole('list', { name: 'Agotados (2)' });
    expect(envios).toHaveLength(2);
    // Los dos botones quedan libres, no solo el último.
    await waitFor(() => expect(boton('Reponer Lomo saltado')).toBeEnabled());
    expect(boton('Reponer Arroz chaufa')).toBeEnabled();
  });

  it('Un_plato_que_termina_no_libera_el_boton_de_otro', async () => {
    await abrir({ platos: [plato('lento', 'Lomo saltado'), plato('arroz', 'Arroz chaufa')] });
    fireEvent.click(boton('Marcar agotado Lomo saltado'));
    fireEvent.click(boton('Marcar agotado Arroz chaufa'));

    await waitFor(() => expect(boton('Reponer Arroz chaufa')).toBeEnabled());
    expect(boton('Marcar agotado Lomo saltado')).toBeDisabled();
    await waitFor(() => expect(boton('Reponer Lomo saltado')).toBeEnabled());
  });

  it('Guardado_se_ve_aunque_falle_la_recarga', async () => {
    await abrir();
    servidor.use(http.get(urlCarta, () => HttpResponse.error()));
    await userEvent.click(boton('Marcar agotado Lomo saltado'));

    expect(await screen.findByText(/No hay conexión con el servidor/)).toBeInTheDocument();
    expect(boton('Reponer Lomo saltado')).toBeInTheDocument();
  });

  it('Tras_un_rechazo_muestra_la_carta_del_servidor', async () => {
    // Otra persona lo retiró de la carta mientras esta la tenía abierta.
    await abrir({
      rechazo: () => {
        servidor.use(
          http.get(urlCarta, () =>
            HttpResponse.json({ localId: localPrincipal.id, fecha: '2026-12-24', categorias: [] }),
          ),
        );
        return problema(404, { detail: 'Ese producto ya no está en la carta.' });
      },
    });
    await userEvent.click(boton('Marcar agotado Lomo saltado'));

    expect(await screen.findByText('La carta de hoy está vacía.')).toBeInTheDocument();
  });

  it('Si_falla_vuelve_a_como_estaba_y_avisa', async () => {
    const motivo = 'Este producto ya no está en la carta de tu local.';
    const envios = await abrir({ rechazo: () => problema(422, { detail: motivo }) });
    await userEvent.click(boton('Marcar agotado Lomo saltado'));

    expect(await screen.findByText(motivo)).toBeInTheDocument();
    await waitFor(() => expect(boton('Marcar agotado Lomo saltado')).toBeEnabled());
    expect(lista('Agotados (1)')).not.toHaveTextContent('Lomo saltado');
    // Y se puede reintentar.
    await userEvent.click(boton('Marcar agotado Lomo saltado'));
    await waitFor(() => expect(envios).toHaveLength(2));
  });

  it('Buscar_filtra_la_carta', async () => {
    await abrir();
    await userEvent.type(screen.getByLabelText('Buscar un plato'), ' aji ');

    expect(screen.queryByText('Lomo saltado')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Entradas' })).not.toBeInTheDocument();
    expect(lista('Fondos')).toHaveTextContent('Ají de gallina'); // sin escribir la tilde

    await userEvent.type(screen.getByLabelText('Buscar un plato'), 'zz');
    expect(screen.getByText(/Ningún plato de hoy coincide con "aji zz"/)).toBeInTheDocument();
  });

  it('Vacio_lo_dice', async () => {
    iniciarSesion(crearAuth({ permisos: permisosDeRol.cocinero }));
    servidor.use(
      http.get(urlCarta, () =>
        HttpResponse.json({ localId: localPrincipal.id, fecha: '2026-12-24', categorias: [] }),
      ),
    );
    renderizarApp('/carta/hoy');

    expect(await screen.findByText('La carta de hoy está vacía.')).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    iniciarSesion(crearAuth({ permisos: permisosDeRol.cocinero }));
    servidor.use(http.get(urlCarta, () => HttpResponse.error()));
    renderizarApp('/carta/hoy');

    const aviso = await screen.findByRole('alert');
    servidor.use(
      http.get(urlCarta, () =>
        HttpResponse.json({ localId: localPrincipal.id, fecha: '2026-12-24', categorias: [] }),
      ),
    );
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('La carta de hoy está vacía.')).toBeInTheDocument();
  });

  it('Solo_disponibilidad_ve_los_agotados_en_carta', async () => {
    await abrir({ ruta: '/carta' });

    expect(screen.getByRole('heading', { name: 'Agotados de hoy' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Volver a la carta' })).not.toBeInTheDocument();
  });

  it('Con_carta_gestionar_puede_volver_a_la_carta_maestra', async () => {
    await abrir({ permisos: ['carta.gestionar', 'carta.disponibilidad'] });

    expect(screen.getByRole('link', { name: 'Volver a la carta' })).toHaveAttribute(
      'href',
      '/carta',
    );
  });

  it('Sin_carta_disponibilidad_no_entra', async () => {
    iniciarSesion(crearAuth({ permisos: permisosDeRol.mesero }));
    renderizarApp('/carta/hoy');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
  });
});
