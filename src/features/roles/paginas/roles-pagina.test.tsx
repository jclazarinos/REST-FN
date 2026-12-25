import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { iniciarSesion } from '@/features/auth';
import { crearAuth, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { crearRol, entrarDuenio, entrarGestor, urlRoles } from '../datos-de-prueba';

const RUTA = '/administracion/roles';

describe('PA-52 Roles', () => {
  it('Lista_los_roles_con_permisos_y_asignaciones', async () => {
    entrarGestor();
    servidor.use(
      http.get(urlRoles, () =>
        HttpResponse.json([
          crearRol({ id: 'cajero', nombre: 'Cajero', esSistema: true, asignaciones: 3 }),
          crearRol({ asignaciones: 1, permisos: ['cocina.ver'] }),
          crearRol({ id: 'rol-2', nombre: 'Vacío', descripcion: null, permisos: [] }),
        ]),
      ),
    );
    renderizarApp('/administracion');
    await userEvent.click(await screen.findByRole('link', { name: /^Roles y permisos/ }));

    const lista = await screen.findByRole('list', { name: 'Roles' });
    const nombres = within(lista)
      .getAllByRole('link')
      .map((l) => l.textContent.replace(/\s+/g, ' ').trim());
    expect(nombres).toEqual([
      'Cajero Turno de noche 2 permisos · 3 asignaciones Rol base',
      'Encargado Turno de noche 1 permiso · 1 asignación',
      'Vacío Sin permisos · 0 asignaciones',
    ]);
    expect(within(lista).getByRole('link', { name: /Cajero/ })).toHaveAttribute(
      'href',
      `${RUTA}/cajero`,
    );
    expect(screen.getByRole('link', { name: 'Nuevo rol' })).toHaveAttribute(
      'href',
      `${RUTA}/nuevo`,
    );
  });

  it('Error_muestra_reintentar', async () => {
    entrarDuenio();
    let pedidas = 0;
    servidor.use(
      http.get(urlRoles, () =>
        ++pedidas === 1 ? HttpResponse.error() : HttpResponse.json([crearRol()]),
      ),
    );
    renderizarApp(RUTA);
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('link', { name: /Encargado/ })).toBeInTheDocument();
  });

  it.each([RUTA, `${RUTA}/nuevo`, `${RUTA}/rol-1`])(
    'Sin_roles_gestionar_no_entra (%s)',
    async (ruta) => {
      iniciarSesion(crearAuth({ permisos: permisosDeRol.administradorLocal }));
      renderizarApp(ruta);
      expect(await screen.findByText(/No tienes permiso/)).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /rol/i })).not.toBeInTheDocument();
    },
  );
});
