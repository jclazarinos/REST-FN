import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { CartaDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { delivery } from '../datos-de-prueba';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

function carta(agotado = false): CartaDto {
  const plato = (productoId: string, nombre: string, precio: number, agotado = false) => ({
    productoId,
    nombre,
    descripcion: null,
    precio,
    agotado,
    requiereCocina: true,
  });
  return {
    localId: 'local-1',
    fecha: '2026-12-24',
    categorias: [
      {
        id: 'fondos',
        nombre: 'Fondos',
        orden: 1,
        productos: [
          plato('p-lomo', 'Lomo saltado', 32, agotado),
          plato('p-aji', 'Ají de gallina', 28),
        ],
      },
    ],
  };
}

/** Con pantalla de cocina los platos nacen Pendiente. */
const enCocina = delivery({
  detalles: delivery().detalles.map((d) => ({ ...d, estadoCocina: 'Pendiente' })),
});

function problema(status: number, cuerpo: object = {}) {
  return HttpResponse.json(
    { status, title: 'Title en inglés', ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

async function abrir({
  respuestas = [],
  cartas = [carta()],
  deliveryHabilitado = true,
}: { respuestas?: (() => Response)[]; cartas?: CartaDto[]; deliveryHabilitado?: boolean } = {}) {
  iniciarSesion(
    crearAuth({
      permisos: permisosDeRol.cajero,
      local: { ...localPrincipal, deliveryHabilitado },
    }),
  );
  const cuerpos: unknown[] = [];
  let lecturas = 0;
  servidor.use(
    http.get(url('/api/carta'), () =>
      HttpResponse.json(cartas[Math.min(lecturas++, cartas.length - 1)]!),
    ),
    http.get(url('/api/delivery'), () =>
      HttpResponse.json({ items: [], pagina: 1, tamano: 100, total: 0, totalPaginas: 0 }),
    ),
    http.post(url('/api/delivery'), async ({ request }) => {
      cuerpos.push(await request.json());
      await delay(20);
      return (
        respuestas[Math.min(cuerpos.length, respuestas.length) - 1]?.() ??
        HttpResponse.json(enCocina, { status: 201 })
      );
    }),
  );
  const router = renderizarApp('/delivery/nuevo');
  await screen.findByRole('heading', { name: 'Registrar delivery' });
  return { router, cuerpos };
}

const elegir = async (nombre: string) =>
  userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${nombre}`) }));
const escribir = (etiqueta: string, texto: string) =>
  userEvent.type(screen.getByLabelText(etiqueta), texto);
const boton = () => screen.getByRole('button', { name: 'Registrar delivery' });

async function llenar() {
  await elegir('Lomo saltado');
  await escribir('Dirección', 'Av. Larco 345');
  await escribir('Nombre', 'Carla Vega');
  await escribir('Teléfono', '987 654 321');
}

function sigueLoEscrito() {
  expect(screen.getByLabelText('Dirección')).toHaveValue('Av. Larco 345');
  expect(screen.getByLabelText('Teléfono')).toHaveValue('987 654 321');
  expect(screen.getByRole('listitem', { name: 'Por enviar: Lomo saltado' })).toBeInTheDocument();
}

describe('PA-21 Registrar delivery', () => {
  it('Registrar_envia_platos_y_datos_y_abre_el_detalle', async () => {
    const { router, cuerpos } = await abrir();
    await llenar();
    await elegir('Lomo saltado');
    await escribir('Referencia (opcional)', '  Puerta verde ');
    expect(screen.getByText('Total estimado').nextSibling).toHaveTextContent('S/ 64.00');

    await userEvent.click(boton());

    expect(
      await screen.findByText('Delivery n.º 9 registrado: los platos van a cocina.'),
    ).toBeInTheDocument();
    expect(cuerpos).toEqual([
      {
        direccion: 'Av. Larco 345',
        referencia: 'Puerta verde',
        nombreContacto: 'Carla Vega',
        telefonoContacto: '987 654 321',
        observaciones: null,
        detalles: [{ productoId: 'p-lomo', cantidad: 2, nota: null }],
      },
    ]);
    expect(router.state.location.pathname).toBe('/delivery/pedido-9'); // sin pedir confirmación de salida
  });

  it('Sin_pantalla_de_cocina_imprime_la_comanda', async () => {
    // Sin pantalla el plato nace Listo (RN-162): así viene en la respuesta.
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await abrir({ respuestas: [() => HttpResponse.json(delivery(), { status: 201 })] });
    await llenar();
    await userEvent.click(boton());

    const comanda = await screen.findByRole('article', {
      name: 'Comanda del pedido n.º 9',
      hidden: true,
    });
    expect(comanda).toHaveTextContent(/Delivery.*2 x.*Lomo saltado/);
    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();
  });

  it('Datos_invalidos_no_se_envian', async () => {
    const { cuerpos } = await abrir();
    await elegir('Lomo saltado');
    await escribir('Dirección', '   ');
    await escribir('Teléfono', '98-765');

    await userEvent.click(boton());

    expect(await screen.findByText('Escribe la dirección de entrega.')).toBeInTheDocument();
    expect(screen.getByText('Escribe a nombre de quién va.')).toBeInTheDocument();
    expect(screen.getByText(/^Solo dígitos, espacios/)).toBeInTheDocument();
    expect(screen.getByLabelText('Teléfono')).toHaveAttribute('aria-invalid', 'true');
    expect(cuerpos).toHaveLength(0);
  });

  it('Sin_platos_no_se_envia', async () => {
    const { cuerpos } = await abrir();
    await llenar();
    await userEvent.click(
      screen.getByRole('button', { name: 'Quitar Lomo saltado de por enviar' }),
    );

    await userEvent.click(boton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Agrega al menos un plato de la carta.',
    );
    expect(cuerpos).toHaveLength(0);

    // Con un plato, el mismo formulario se envía.
    await elegir('Ají de gallina');
    await userEvent.click(boton());
    await waitFor(() => expect(cuerpos).toHaveLength(1));
  });

  it('Error_400_marca_el_campo', async () => {
    await abrir({
      respuestas: [() => problema(400, { errors: { TelefonoContacto: ['Teléfono no válido.'] } })],
    });
    await llenar();
    await userEvent.click(boton());

    expect(await screen.findByText('Teléfono no válido.')).toBeInTheDocument();
    expect(screen.getByLabelText('Teléfono')).toHaveAttribute('aria-invalid', 'true');
    sigueLoEscrito();
  });

  it('Error_422_conserva_lo_escrito_y_recarga_la_carta', async () => {
    await abrir({
      cartas: [carta(), carta(true)],
      respuestas: [() => problema(422, { detail: 'Lomo saltado está agotado hoy.' })],
    });
    await llenar();
    await userEvent.click(boton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Lomo saltado está agotado hoy.');
    sigueLoEscrito();
    const plato = screen.getByRole('listitem', { name: 'Por enviar: Lomo saltado' });
    expect(await within(plato).findByText('Agotado')).toBeInTheDocument();
  });

  it('Sin_red_conserva_lo_escrito_y_pide_revisar_antes_de_repetir', async () => {
    const { cuerpos } = await abrir({ respuestas: [() => HttpResponse.error()] });
    await llenar();
    await userEvent.click(boton());

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo confirmar el registro');
    expect(cuerpos).toHaveLength(1);
    sigueLoEscrito();
  });

  it('Doble_toque_registra_un_solo_delivery', async () => {
    const { cuerpos } = await abrir();
    await llenar();

    fireEvent.click(boton());
    fireEvent.click(boton());

    await screen.findByText(/^Delivery n\.º 9 registrado/);
    expect(cuerpos).toHaveLength(1);
  });

  it.each([
    ['datos', () => escribir('Nombre', 'Carla')],
    ['platos', () => elegir('Lomo saltado')],
  ])('Salir_con_%s_pide_confirmacion', async (_, cambiar) => {
    const { router } = await abrir();
    await cambiar();

    await userEvent.click(screen.getByRole('link', { name: 'Volver a Delivery' }));
    const aviso = await screen.findByRole('alertdialog', {
      name: 'Tienes un delivery sin registrar',
    });
    expect(router.state.location.pathname).toBe('/delivery/nuevo');

    await userEvent.click(within(aviso).getByRole('button', { name: 'Salir sin registrar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/delivery'));
  });

  it('Sin_nada_escrito_sale_sin_preguntar', async () => {
    const { router } = await abrir();

    await userEvent.click(screen.getByRole('link', { name: 'Volver a Delivery' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/delivery'));
  });

  it('Local_sin_delivery_no_muestra_el_formulario', async () => {
    await abrir({ deliveryHabilitado: false });

    expect(screen.getByRole('note')).toHaveTextContent('no tiene el delivery habilitado');
    expect(screen.queryByLabelText('Dirección')).not.toBeInTheDocument();
  });
});

describe('RF-24 Delivery sin caja abierta', () => {
  it('Sin_caja_no_se_registra', async () => {
    servidor.use(http.get(url('/api/caja/estado'), () => HttpResponse.json({ abierta: false })));
    await abrir();

    expect(await screen.findByText(/No hay caja abierta/)).toBeInTheDocument();
    expect(boton()).toBeDisabled();
  });

  it('Si_cierran_la_caja_al_registrar_se_conserva_lo_escrito', async () => {
    let abierta = true;
    servidor.use(http.get(url('/api/caja/estado'), () => HttpResponse.json({ abierta })));
    await abrir({
      respuestas: [
        () => {
          abierta = false;
          return problema(422, { detail: 'No hay ninguna caja abierta en este local.' });
        },
      ],
    });
    await llenar();
    await elegir('Lomo saltado');
    await userEvent.click(boton());

    expect(await screen.findByText(/No hay caja abierta/)).toBeInTheDocument();
    expect(boton()).toBeDisabled();
    sigueLoEscrito();
  });
});
