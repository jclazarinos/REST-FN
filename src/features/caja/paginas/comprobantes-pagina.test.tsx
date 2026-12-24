import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { ComprobanteResumenDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { comprobante } from '../datos-de-prueba';

const url = `${config.apiUrl}/api/comprobantes`;
const BUSCAR = 'Buscar por número (B001-124)';

function conSesion(permisos: string[] = permisosDeRol.cajero) {
  iniciarSesion(crearAuth({ permisos }));
}

/** Responde la lista y anota los parámetros de cada consulta. */
function enElServidor(items: ComprobanteResumenDto[], total = items.length) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(url, ({ request }) => {
      consultas.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ items, pagina: 1, tamano: 20, total });
    }),
  );
  return consultas;
}

const filas = async () =>
  within(await screen.findByRole('list', { name: 'Comprobantes' })).getAllByRole('listitem');

describe('PA-40 Comprobantes', () => {
  it('Lista_los_comprobantes_con_su_estado', async () => {
    conSesion();
    enElServidor([
      comprobante({ clienteNombre: 'Rosa Díaz' }),
      comprobante({ id: 'c2', estadoSunat: 'Pendiente' }),
      comprobante({ id: 'c3', estadoSunat: 'Rechazado' }),
      comprobante({ id: 'c4', estado: 'Anulado', bajaPendiente: true }),
      comprobante({ id: 'c5', estado: 'Anulado' }),
      comprobante({ id: 'c6', tipo: 'NotaVenta', numero: 'NV01-7', estadoSunat: null }),
    ]);
    renderizarApp('/comprobantes');

    const [aceptada, pendiente, rechazada, conBaja, anulada, nota] = await filas();
    expect(aceptada).toHaveTextContent(
      'Boleta B001-123 19/12/2026 15:05 · Rosa Díaz S/ 145.50 Aceptado por SUNAT',
    );
    expect(within(aceptada!).getByRole('link')).toHaveAttribute('href', '/comprobantes/comp-1');
    expect(pendiente).toHaveTextContent('Sin cliente');
    expect(pendiente).toHaveTextContent('Pendiente de envío a SUNAT');
    expect(rechazada).toHaveTextContent('Rechazado por SUNAT');
    expect(conBaja).toHaveTextContent('Baja pendiente en SUNAT');
    expect(anulada).toHaveTextContent(/Anulado$/);
    expect(nota).toHaveTextContent(/Nota de venta NV01-7 .* Emitido$/);
  });

  it('Los_filtros_van_en_la_url_y_en_la_consulta', async () => {
    conSesion();
    const consultas = enElServidor([comprobante()], 45);
    const router = renderizarApp('/comprobantes?pagina=2');
    await filas();
    expect(consultas[0]).toEqual({ Pagina: '2', Tamano: '20' });

    fireEvent.change(screen.getByLabelText('Día'), { target: { value: '2026-12-19' } });
    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'Nota de venta');
    await userEvent.type(screen.getByLabelText(BUSCAR), 'NV01-7');

    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({
        Pagina: '1',
        Tamano: '20',
        Fecha: '2026-12-19',
        Tipo: 'NotaVenta',
        Numero: 'NV01-7',
      }),
    );
    expect(router.state.location.search).toBe('?fecha=2026-12-19&tipo=NotaVenta&numero=NV01-7');

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Pagina: '2', Numero: 'NV01-7' }));
  });

  it.each([
    ['Emitidos', { Estado: 'Emitido' }],
    ['Anulados', { Estado: 'Anulado' }],
    ['Pendientes de SUNAT', { Estado: 'Emitido', EstadoSunat: 'Pendiente' }],
    ['Rechazados', { Estado: 'Emitido', EstadoSunat: 'Rechazado' }],
    ['Baja pendiente', { BajaPendiente: 'true' }],
  ])('Accesos_directos_de_SUNAT: %s', async (texto, filtro) => {
    conSesion();
    const consultas = enElServidor([comprobante()]);
    renderizarApp('/comprobantes');
    await filas();

    await userEvent.click(screen.getByRole('button', { name: texto }));
    await waitFor(() => expect(consultas.at(-1)).toEqual({ Pagina: '1', Tamano: '20', ...filtro }));
    expect(screen.getByRole('button', { name: texto })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('Un_numero_mal_escrito_no_se_consulta', async () => {
    conSesion();
    const consultas = enElServidor([comprobante()], 45);
    renderizarApp('/comprobantes?numero=B001');

    expect(await screen.findByText(/Escribe el número completo/)).toBeInTheDocument();
    expect(consultas).toHaveLength(0);

    await userEvent.type(screen.getByLabelText(BUSCAR), '-123');
    await waitFor(() => expect(consultas.at(-1)).toMatchObject({ Numero: 'B001-123' }));
    expect(await filas()).toHaveLength(1);
    expect(consultas).toHaveLength(1);

    await userEvent.type(screen.getByLabelText(BUSCAR), 'x');
    expect(await screen.findByText(/Escribe el número completo/)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Comprobantes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Páginas' })).not.toBeInTheDocument();
  });

  it('Una_url_mal_escrita_no_filtra', async () => {
    conSesion();
    const consultas = enElServidor([comprobante()]);
    renderizarApp('/comprobantes?fecha=2026-13-45&tipo=Ticket&estado=otro');
    await filas();
    expect(consultas).toEqual([{ Pagina: '1', Tamano: '20' }]);
  });

  it('Vacio_y_sin_resultados', async () => {
    conSesion();
    enElServidor([]);
    renderizarApp('/comprobantes');
    expect(
      await screen.findByText('Aún no hay comprobantes. Se emiten al cobrar una cuenta.'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Rechazados' }));
    expect(
      await screen.findByText('Ningún comprobante coincide con esos filtros.'),
    ).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    conSesion();
    servidor.use(http.get(url, () => HttpResponse.json({ status: 500 }, { status: 500 })));
    renderizarApp('/comprobantes');
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });

    enElServidor([comprobante()]);
    await userEvent.click(reintentar);
    expect(await filas()).toHaveLength(1);
  });

  it('Quien_solo_anula_entra', async () => {
    conSesion(['comprobantes.anular']);
    enElServidor([comprobante()]);
    renderizarApp('/comprobantes');
    expect(await filas()).toHaveLength(1);
  });

  it('Sin_permiso_no_entra', async () => {
    conSesion(permisosDeRol.mesero);
    const consultas = enElServidor([comprobante()]);
    renderizarApp('/comprobantes');
    expect(await screen.findByText(/no tienes permiso/i)).toBeInTheDocument();
    expect(consultas).toHaveLength(0);
  });
});
