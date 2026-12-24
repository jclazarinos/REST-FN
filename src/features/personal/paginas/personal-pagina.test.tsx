import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { UsuarioDetalleDto } from '@/api/generado/modelos';
import { iniciarSesion } from '@/features/auth';
import { crearAuth } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import {
  crearPersona,
  enMiraflores,
  enPrincipal,
  entrarAdministrador,
  entrarSuperAdmin,
  urlUsuarios,
} from '../datos-de-prueba';

/** Responde la lista y anota los parámetros de cada consulta. */
function enElServidor(items: UsuarioDetalleDto[], total = items.length) {
  const consultas: Record<string, string>[] = [];
  servidor.use(
    http.get(urlUsuarios, ({ request }) => {
      consultas.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ items, pagina: 1, tamano: 20, total });
    }),
  );
  return consultas;
}

const filas = async () =>
  within(await screen.findByRole('list', { name: 'Personal' })).getAllByRole('listitem');

describe('PA-35 Personal', () => {
  it('Lista_el_personal_con_su_rol', async () => {
    entrarAdministrador();
    enElServidor([
      crearPersona(),
      crearPersona({ id: 'per-luis', nombre: 'Luis Paz', activo: false }),
      crearPersona({
        id: 'per-eva',
        nombre: 'Eva Ríos',
        locales: [{ ...enPrincipal, activo: false }],
      }),
    ]);
    renderizarApp('/administracion/personal');

    const [rosa, luis, eva] = await filas();
    expect(rosa).toHaveTextContent(/Rosa Quispe rosa@restsistem\.local Mesero$/);
    expect(within(rosa!).getByRole('link')).toHaveAttribute(
      'href',
      '/administracion/personal/per-rosa',
    );
    expect(luis).toHaveTextContent('Inactiva');
    expect(eva).toHaveTextContent('Mesero (en pausa)');
  });

  it('Super_admin_ve_cada_local_con_su_rol', async () => {
    entrarSuperAdmin();
    enElServidor([
      crearPersona({ locales: [enPrincipal, enMiraflores] }),
      crearPersona({ id: 'per-jefe', nombre: 'Jefe', esSuperAdmin: true, locales: [] }),
      crearPersona({ id: 'per-sin', nombre: 'Sin sede', locales: [] }),
    ]);
    renderizarApp('/administracion/personal');

    const [rosa, jefe, sinLocal] = await filas();
    expect(rosa).toHaveTextContent('Local principal: Mesero');
    expect(rosa).toHaveTextContent('Miraflores: Cajero');
    expect(jefe).toHaveTextContent('Super admin');
    expect(jefe).not.toHaveTextContent('Sin local');
    expect(sinLocal).toHaveTextContent('Sin local');
  });

  it('Buscar_va_en_la_url_y_en_la_consulta', async () => {
    entrarAdministrador();
    const consultas = enElServidor([crearPersona()], 45);
    const router = renderizarApp('/administracion/personal?pagina=2');
    await filas();
    expect(consultas[0]).toEqual({ Pagina: '2', Tamano: '20' });
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Buscar por nombre o correo'), 'rosa');
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({ Pagina: '1', Tamano: '20', Buscar: 'rosa' }),
    );
    expect(router.state.location.search).toBe('?buscar=rosa');

    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() =>
      expect(consultas.at(-1)).toEqual({ Pagina: '2', Tamano: '20', Buscar: 'rosa' }),
    );
  });

  it('Vacio_y_sin_resultados', async () => {
    entrarAdministrador();
    enElServidor([]);
    renderizarApp('/administracion/personal');
    expect(await screen.findByText(/Aún no hay nadie/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Buscar por nombre o correo'), 'zoe');
    expect(await screen.findByText('Nadie coincide con "zoe".')).toBeInTheDocument();
  });

  it('Error_muestra_reintentar', async () => {
    entrarAdministrador();
    servidor.use(http.get(urlUsuarios, () => HttpResponse.error()));
    renderizarApp('/administracion/personal');

    const aviso = await screen.findByRole('alert');
    enElServidor([crearPersona()]);
    await userEvent.click(within(aviso).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Rosa Quispe')).toBeInTheDocument();
  });

  it.each([
    '/administracion/personal',
    '/administracion/personal/nuevo',
    '/administracion/personal/per-rosa',
  ])('Sin_usuarios_gestionar_no_entra %s', async (ruta) => {
    iniciarSesion(crearAuth({ permisos: ['mesas.gestionar'] }));
    renderizarApp(ruta);

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
  });

  it('Se_llega_desde_administracion', async () => {
    entrarAdministrador();
    enElServidor([crearPersona()]);
    const router = renderizarApp('/administracion');
    await userEvent.click(await screen.findByRole('link', { name: /^Personal/ }));

    await filas();
    expect(router.state.location.pathname).toBe('/administracion/personal');
  });
});
