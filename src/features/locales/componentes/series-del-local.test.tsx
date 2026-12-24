import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { CrearSerieRequest, SerieDto } from '@/api/generado/modelos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { crearLocal, duenio, problema, urlLocales } from '../datos-de-prueba';

const local = crearLocal();
const urlSeries = `${urlLocales}/${local.id}/series`;

/** Las series viven en el "servidor": POST agrega (o responde `rechazo`). */
async function abrir(series: SerieDto[], rechazo?: () => Response) {
  duenio();
  const cuerpos: CrearSerieRequest[] = [];
  servidor.use(
    http.get(`${urlLocales}/${local.id}`, () => HttpResponse.json(local)),
    http.get(urlSeries, () => HttpResponse.json(series)),
    http.post(urlSeries, async ({ request }) => {
      const cuerpo = (await request.json()) as CrearSerieRequest;
      cuerpos.push(cuerpo);
      if (rechazo) return rechazo();
      const creada = { id: cuerpo.serie, ...cuerpo } as SerieDto;
      series = [...series, creada];
      return HttpResponse.json(creada, { status: 201 });
    }),
  );
  const router = renderizarApp(`/administracion/locales/${local.id}`);
  const seccion = await screen.findByRole('region', { name: 'Series de comprobantes' });
  await within(seccion).findByText('Boleta');
  return { cuerpos, seccion, router };
}

const boton = (nombre: string) => screen.getByRole('button', { name: nombre });

async function escribir(tipo: string, serie: string, ultimo = '') {
  await userEvent.click(boton(`Crear serie de ${tipo}`));
  await userEvent.type(await screen.findByLabelText('Serie'), serie);
  if (ultimo) await userEvent.type(screen.getByLabelText('Último número usado (opcional)'), ultimo);
  await userEvent.click(boton('Continuar'));
}

describe('PA-27 Series del local', () => {
  it('Muestra_cada_tipo_con_su_serie_o_sin_configurar', async () => {
    const { seccion } = await abrir([
      { id: 's1', tipo: 'Boleta', serie: 'B001', ultimoCorrelativo: 57 },
    ]);

    const filas = within(seccion).getAllByRole('listitem');
    expect(filas.map((f) => f.textContent)).toEqual([
      'Nota de venta Sin configurar Crear serie',
      'Boleta Último número: 57 B001',
      'Factura Sin configurar Crear serie',
    ]);
    expect(screen.queryByRole('button', { name: 'Crear serie de boleta' })).not.toBeInTheDocument();
  });

  it('Al_volver_a_abrir_pide_el_ultimo_numero', async () => {
    const boleta: SerieDto = { id: 's1', tipo: 'Boleta', serie: 'B001', ultimoCorrelativo: 57 };
    const { router } = await abrir([boleta]);
    await router.navigate('/administracion');
    await screen.findByRole('heading', { name: 'Administración' });

    boleta.ultimoCorrelativo = 58; // se vendió algo, dentro de los 30 s de caché
    await router.navigate(`/administracion/locales/${local.id}`);

    expect(await screen.findByText('Último número: 58')).toBeInTheDocument();
  });

  it('Crear_serie_confirma_y_envia', async () => {
    const { cuerpos, seccion } = await abrir([]);
    await escribir('factura', 'f001', '120');

    const dialogo = await screen.findByRole('alertdialog', {
      name: '¿Crear la serie F001 de factura?',
    });
    expect(dialogo).toHaveTextContent('El próximo comprobante será F001-121.');
    expect(dialogo).toHaveTextContent('no se puede corregir ni borrar');
    expect(cuerpos).toHaveLength(0); // continuar aún no envía

    await userEvent.click(boton('Corregir'));
    expect(screen.getByLabelText('Serie')).toHaveValue('f001');
    await userEvent.click(boton('Continuar'));
    await userEvent.click(await screen.findByRole('button', { name: 'Crear serie' }));

    expect(await screen.findByText('Serie F001 creada.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ tipo: 'Factura', serie: 'F001', ultimoCorrelativo: 120 }]);
    expect(await within(seccion).findByText('Último número: 120')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('Sin_ultimo_numero_empieza_en_1', async () => {
    const { cuerpos } = await abrir([]);
    await escribir('nota de venta', 'NV01');

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('será NV01-1.');
    await userEvent.click(boton('Crear serie'));

    expect(await screen.findByText('Serie NV01 creada.')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ tipo: 'NotaVenta', serie: 'NV01', ultimoCorrelativo: 0 }]);
  });

  it.each([
    ['boleta', 'B01', '', 'Son 4 letras o números, por ejemplo B001.'],
    ['boleta', 'F001', '', 'La serie de boleta empieza con B.'],
    ['factura', 'B001', '', 'La serie de factura empieza con F.'],
    ['boleta', 'B001', '1.5', 'Escribe un número entero, sin puntos ni letras.'],
    ['boleta', 'B001', '9999999999', 'Escribe un número entero, sin puntos ni letras.'],
  ])('Prefijo_o_formato_invalido_no_se_envia %s %s %s', async (tipo, serie, ultimo, mensaje) => {
    const { cuerpos } = await abrir([]);
    await escribir(tipo, serie, ultimo);

    expect(await screen.findByText(mensaje)).toBeInTheDocument();
    expect(boton('Continuar')).toBeInTheDocument(); // no pasó a la confirmación
    expect(cuerpos).toHaveLength(0);
  });

  it('Error_409_muestra_el_motivo', async () => {
    await abrir([], () => problema(409, { detail: 'La serie B001 ya está registrada.' }));
    await escribir('boleta', 'B001');
    await userEvent.click(await screen.findByRole('button', { name: 'Crear serie' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('La serie B001 ya está registrada.');
    expect(screen.getByLabelText('Serie')).toHaveValue('B001');
  });

  it('Doble_toque_crea_una_sola_serie', async () => {
    const { cuerpos } = await abrir([]);
    await escribir('boleta', 'B001');
    const crear = await screen.findByRole('button', { name: 'Crear serie' });
    // Los dos en el acto: el segundo llega antes de que el botón se desactive.
    fireEvent.click(crear);
    fireEvent.click(crear);

    expect(await screen.findByText('Serie B001 creada.')).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);
  });

  it('Un_local_nuevo_no_muestra_series', async () => {
    duenio();
    renderizarApp('/administracion/locales/nuevo');

    expect(await screen.findByRole('heading', { name: 'Nuevo local' })).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Series de comprobantes' }),
    ).not.toBeInTheDocument();
  });
});
