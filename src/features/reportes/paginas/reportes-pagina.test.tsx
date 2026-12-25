import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResumenVentasDto } from '@/api/generado/modelos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  AHORA,
  CAJAS,
  HOY,
  MESEROS,
  PRODUCTOS,
  SIN_VENTAS,
  urlCajas,
  urlMeseros,
  urlProductos,
  urlVentas,
  ventas,
} from '../datos-de-prueba';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
  iniciarSesion(crearAuth({ permisos: ['reportes.ver'] }));
});
afterEach(() => vi.useRealTimers());

const RANGO = 'desde=2026-12-22&hasta=2026-12-24';

/** Sirve un GET y anota los parámetros de cada consulta. */
function alPedir(url: string, responder: () => Response | Promise<Response>) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(url, ({ request }) => {
      consultas.push(Object.fromEntries(new URL(request.url).searchParams));
      return responder();
    }),
  );
  return consultas;
}
const conVentas = (cambios?: Partial<ResumenVentasDto>) =>
  alPedir(urlVentas, () => HttpResponse.json(ventas(cambios)));
const falla = () => new HttpResponse(null, { status: 500 });

const cifras = () => screen.findByLabelText('Cifras');
const lista = (nombre: string) => within(screen.getByRole('list', { name: nombre }));
const textos = (elementos: HTMLElement[]) =>
  elementos.map((e) => e.textContent.replaceAll('\u00a0', ' '));
/** Las filas de una tabla, sin su encabezado. */
const filas = (tabla: HTMLElement) =>
  within(tabla)
    .getAllByRole('row')
    .slice(1)
    .map((f) => textos([...f.querySelectorAll<HTMLElement>('th,td')]));
const pestana = (name: string) => screen.getByRole('tab', { name });

describe('PA-49 Reportes: resumen de ventas', () => {
  it('Resumen_muestra_las_cifras_y_los_desgloses', async () => {
    conVentas();
    renderizarApp(`/reportes?${RANGO}`);

    expect(textos([...(await cifras()).children] as HTMLElement[])).toEqual([
      'VendidoS/ 300.00S/ 320.00 menos S/ 20.00 de descuentos',
      'Pedidos8',
      'Ticket promedioS/ 37.50',
      'Cancelados2',
    ]);
    expect(textos(lista('Por tipo de pedido').getAllByRole('listitem'))).toEqual([
      'Salón 6 pedidos S/ 225.00 75%',
      'Para llevar 2 pedidos S/ 75.00 25%',
    ]);
    expect(screen.getByRole('note')).toHaveTextContent('en el día en que se abrieron');
  });

  it('Metodo_sin_pagos_dice_por_ajuste', async () => {
    conVentas();
    renderizarApp(`/reportes?${RANGO}`);
    await cifras();

    expect(textos(lista('Por método de pago').getAllByRole('listitem'))).toEqual([
      'Efectivo 7 pagos S/ 270.00 90%',
      'Yape por ajuste S/ 30.00 10%',
    ]);
  });

  it('Sin_fechas_es_hoy_y_el_rango_va_en_la_url', async () => {
    const consultas = conVentas();
    const router = renderizarApp('/reportes');
    await cifras();
    // En UTC ya es 25: se pide el día de Lima.
    expect(consultas).toEqual([{ Desde: HOY, Hasta: HOY }]);
    expect(screen.getByRole('button', { name: 'Hoy' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(consultas.at(-1)).toEqual({ Desde: '2026-12-10', Hasta: HOY }));
    expect(router.state.location.search).toBe(`?desde=2026-12-10&hasta=${HOY}`);
    expect(screen.getByRole('button', { name: 'Hoy' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-12' } });
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({ Desde: '2026-12-10', Hasta: '2026-12-12' }),
    );
  });

  it('Una_fecha_a_medio_escribir_no_pide_ni_se_queda', async () => {
    const consultas = conVentas();
    const router = renderizarApp(`/reportes?${RANGO}`);
    await cifras();

    const desde = screen.getByLabelText('Desde');
    fireEvent.change(desde, { target: { value: '0002-12-10' } });
    expect(desde).toHaveValue('0002-12-10');
    expect(router.state.location.search).toBe(`?${RANGO}`); // el rango elegido no se pierde
    fireEvent.blur(desde);
    expect(desde).toHaveValue('2026-12-22');
    expect(consultas).toHaveLength(1);
  });

  it('Atajos_de_fechas', async () => {
    const consultas = conVentas();
    const router = renderizarApp('/reportes');
    await cifras();

    for (const [atajo, Desde, Hasta] of [
      ['7 días', '2026-12-18', HOY],
      ['Este mes', '2026-12-01', HOY],
      ['Mes pasado', '2026-11-01', '2026-11-30'],
    ] as const) {
      await userEvent.click(screen.getByRole('button', { name: atajo }));
      await waitFor(() => expect(consultas.at(-1)).toEqual({ Desde, Hasta }));
      expect(screen.getByRole('button', { name: atajo })).toHaveAttribute('aria-pressed', 'true');
    }
    await userEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    expect(router.state.location.search).toBe(''); // "hoy" sigue siendo hoy mañana
  });

  it('Rango_invalido_avisa_y_no_pide', async () => {
    const consultas = conVentas();
    renderizarApp('/reportes?desde=2026-01-01&hasta=2026-12-24');

    expect(await screen.findByRole('alert')).toHaveTextContent('Elige 92 días como máximo');
    expect(screen.getByLabelText('Desde')).toHaveAccessibleDescription(/92 días/);
    expect(screen.getByRole('button', { name: 'Actualizar' })).toBeDisabled();
    expect(consultas).toEqual([]);

    // Se corrige y la pantalla sigue.
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } });
    await cifras();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('Los_dias_sin_ventas_salen_en_cero', async () => {
    conVentas();
    renderizarApp(`/reportes?${RANGO}`);
    const grafico = await screen.findByRole('img');
    expect(textos([screen.getByText(/^22\/12\/2026:/)])).toEqual([
      '22/12/2026: S/ 200.00 en 5 pedidos',
    ]);
    const alturas = [...grafico.querySelectorAll<HTMLElement>('[data-dia] > div')].map(
      (b) => b.style.height,
    );
    expect(alturas).toEqual(['100%', '0%', '50%']);

    // Tocar un día dice sus cifras, también si está en cero.
    fireEvent.pointerDown(grafico.querySelector('[data-dia="2026-12-23"]')!);
    expect(screen.getByText(/^23\/12\/2026:/)).toHaveTextContent('en 0 pedidos');

    await userEvent.click(screen.getByRole('button', { name: 'Ver como tabla' }));
    expect(filas(screen.getByRole('table', { name: 'Ventas por día' }))).toEqual([
      ['22/12/2026', '5', 'S/ 200.00'],
      ['23/12/2026', '0', 'S/ 0.00'],
      ['24/12/2026', '3', 'S/ 100.00'],
    ]);
  });

  it('Un_solo_dia_no_dibuja_grafico', async () => {
    conVentas({ desde: HOY, porDia: [{ fecha: HOY, pedidos: 8, total: 300 }] });
    renderizarApp('/reportes');
    await cifras();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('Sin_ventas_lo_dice', async () => {
    alPedir(urlVentas, () => HttpResponse.json(SIN_VENTAS));
    renderizarApp(`/reportes?${RANGO}`);

    expect(await screen.findByText('No hay ventas en esas fechas.')).toBeInTheDocument();
    expect(await cifras()).toHaveTextContent('Cancelados2'); // los cancelados sí se ven
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    let sana = false;
    alPedir(urlVentas, () => (sana ? HttpResponse.json(ventas()) : falla()));
    renderizarApp('/reportes');

    await screen.findByRole('alert');
    sana = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await cifras()).toHaveTextContent('300.00');
  });

  it('Actualizar_vuelve_a_pedir', async () => {
    let total = 300;
    const consultas = alPedir(urlVentas, async () => {
      await delay(20);
      return HttpResponse.json(ventas({ total }));
    });
    renderizarApp('/reportes');
    await cifras();

    total = 450;
    const boton = screen.getByRole('button', { name: 'Actualizar' });
    await userEvent.click(boton);
    await waitFor(() => expect(boton).toBeDisabled());
    await waitFor(() => expect(screen.getByLabelText('Cifras')).toHaveTextContent('450.00'));
    expect(boton).toBeEnabled();
    expect(consultas).toHaveLength(2);
  });

  it('Al_cambiar_de_fechas_lo_anterior_se_ve_atenuado', async () => {
    let lento = false;
    alPedir(urlVentas, async () => {
      if (lento) await delay(50);
      return HttpResponse.json(ventas());
    });
    renderizarApp('/reportes');
    const contenido = (await cifras()).parentElement!;
    expect(contenido).toHaveAttribute('aria-busy', 'false');
    lento = true;
    await userEvent.click(screen.getByRole('button', { name: '7 días' }));
    expect(contenido).toHaveAttribute('aria-busy', 'true');
    await waitFor(() => expect(contenido).toHaveAttribute('aria-busy', 'false'));
  });

  it('Sin_reportes_ver_no_entra', async () => {
    const consultas = conVentas();
    iniciarSesion(crearAuth({ permisos: permisosDeRol.cajero }));
    renderizarApp('/reportes');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
    expect(consultas).toEqual([]);
  });
});

describe('PA-50 Reportes: productos', () => {
  const abrir = `/reportes?vista=productos&${RANGO}`;
  const tabla = () => screen.findByRole('table', { name: 'Ventas por producto' });

  it('Productos_con_su_parte_del_bruto', async () => {
    conVentas();
    const consultas = alPedir(urlProductos, () => HttpResponse.json(PRODUCTOS));
    renderizarApp(abrir);

    // La parte es del bruto (320), no de lo vendido (300).
    await screen.findByRole('columnheader', { name: '% del total' });
    expect(filas(await tabla())).toEqual([
      ['Lomo saltado', '1,200', 'S/ 240.00', '75%'],
      ['Chicha morada', '16', 'S/ 80.00', '25%'],
    ]);
    expect(consultas).toEqual([{ Desde: '2026-12-22', Hasta: HOY, Top: '20' }]);
    expect(screen.getByRole('note')).toHaveTextContent('sin restar los descuentos');
  });

  it('Cuantos_productos_va_en_la_url', async () => {
    conVentas();
    const consultas = alPedir(urlProductos, () => HttpResponse.json(PRODUCTOS));
    const router = renderizarApp(abrir);
    await tabla();

    await userEvent.click(screen.getByRole('button', { name: '50' }));
    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Top: '50' }));
    expect(router.state.location.search).toContain('top=50');
    await userEvent.click(screen.getByRole('button', { name: '100' }));
    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Top: '100' }));
  });

  it('Un_top_desconocido_en_la_url_es_20', async () => {
    conVentas();
    const consultas = alPedir(urlProductos, () => HttpResponse.json(PRODUCTOS));
    renderizarApp(`${abrir}&top=5000`);
    await tabla();
    expect(consultas[0]).toMatchObject({ Top: '20' });
  });

  it('Sin_el_bruto_la_lista_se_ve_igual', async () => {
    alPedir(urlVentas, falla);
    alPedir(urlProductos, () => HttpResponse.json(PRODUCTOS));
    renderizarApp(abrir);

    expect(filas(await tabla())[0]).toEqual(['Lomo saltado', '1,200', 'S/ 240.00']);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each(['ventas', 'productos'])(
    'Mientras_%s_es_de_las_fechas_anteriores_no_hay_porcentaje',
    async (lenta) => {
      let abrirPaso = () => {};
      const espera = new Promise<void>((r) => (abrirPaso = r));
      let cambio = false;
      const consultas = alPedir(urlVentas, async () => {
        if (cambio && lenta === 'ventas') await espera;
        return HttpResponse.json(ventas({ bruto: cambio ? 640 : 320 }));
      });
      alPedir(urlProductos, async () => {
        if (cambio && lenta === 'productos') await espera;
        return HttpResponse.json(PRODUCTOS);
      });
      renderizarApp(abrir);
      await screen.findByRole('columnheader', { name: '% del total' });

      cambio = true;
      await userEvent.click(screen.getByRole('button', { name: '7 días' }));
      await waitFor(() => expect(consultas).toHaveLength(2));
      await act(() => delay(50)); // la consulta rápida ya llegó
      expect(screen.queryByRole('columnheader', { name: '% del total' })).not.toBeInTheDocument();

      abrirPaso();
      await screen.findByRole('columnheader', { name: '% del total' });
      expect(filas(await tabla())[0]!.at(-1)).toBe('37.5%');
    },
  );

  it('Productos_vacio_y_error', async () => {
    let sana = false;
    conVentas();
    alPedir(urlProductos, () => (sana ? HttpResponse.json([]) : falla()));
    renderizarApp(abrir);

    await screen.findByRole('alert');
    sana = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay ventas en esas fechas.')).toBeInTheDocument();
  });
});

describe('PA-51 Reportes: meseros', () => {
  it('Meseros_con_pedidos_total_y_ticket', async () => {
    const deVentas = conVentas();
    alPedir(urlMeseros, () => HttpResponse.json(MESEROS));
    renderizarApp(`/reportes?vista=meseros&${RANGO}`);

    expect(filas(await screen.findByRole('table', { name: 'Ventas por mesero' }))).toEqual([
      ['Luis Rojas', '6', 'S/ 210.00', 'S/ 35.00'],
      ['Eva Díaz', '2', 'S/ 90.00', 'S/ 45.00'],
    ]);
    expect(screen.getByRole('note')).toHaveTextContent('en un delivery, de quien lo registró');
    expect(deVentas).toEqual([]); // solo se pide la pestaña abierta
  });

  it('El_rango_se_conserva_al_cambiar_de_pestana', async () => {
    conVentas();
    const consultas = alPedir(urlMeseros, () => HttpResponse.json(MESEROS));
    const router = renderizarApp(`/reportes?${RANGO}`);
    await cifras();

    await userEvent.click(pestana('Meseros'));
    await screen.findByRole('table', { name: 'Ventas por mesero' });
    expect(consultas).toEqual([{ Desde: '2026-12-22', Hasta: HOY }]);
    expect(router.state.location.search).toBe(`?${RANGO}&vista=meseros`);

    await userEvent.click(pestana('Resumen'));
    expect(await cifras()).toBeInTheDocument();
    expect(router.state.location.search).toBe(`?${RANGO}`);
  });

  it('Meseros_vacio_y_error', async () => {
    let sana = false;
    alPedir(urlMeseros, () => (sana ? HttpResponse.json([]) : falla()));
    renderizarApp('/reportes?vista=meseros');

    await screen.findByRole('alert');
    sana = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay ventas en esas fechas.')).toBeInTheDocument();
  });
});

describe('PA-54 Reportes: cajas', () => {
  it('Muestra_atendido_y_cobrado_por_caja', async () => {
    const consultas = alPedir(urlCajas, () => HttpResponse.json(CAJAS));
    renderizarApp(`/reportes?vista=cajas&${RANGO}`);

    expect(filas(await screen.findByRole('table', { name: 'Ventas por caja' }))).toEqual([
      ['Ana Torres · 24/12/2026 08:00', '5', 'S/ 200.00', 'S/ 90.00'],
      ['Eva Díaz · 23/12/2026 08:00', '0', 'S/ 0.00', 'S/ 210.00'],
      ['Sin caja registrada', '3', 'S/ 100.00', 'S/ 0.00'], // Pedidos_sin_caja_en_su_fila
    ]);
    expect(screen.getByRole('note')).toHaveTextContent('aunque el pedido se abriera con otra');
    expect(consultas).toEqual([{ Desde: '2026-12-22', Hasta: HOY }]);
  });

  it('Cajas_vacio_y_error', async () => {
    let sana = false;
    alPedir(urlCajas, () => (sana ? HttpResponse.json([]) : falla()));
    renderizarApp('/reportes?vista=cajas');

    await screen.findByRole('alert');
    sana = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay ventas en esas fechas.')).toBeInTheDocument();
  });
});
