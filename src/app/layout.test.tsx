import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { config } from '@/compartido/config';
import { iniciarSesion, sesionActual } from '@/features/auth';
import { crearAuth, localMiraflores, localPrincipal, permisosDeRol } from '@/test/datos';
import { renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { SECCIONES } from './secciones';

function entrarComo(rol: keyof typeof permisosDeRol, nombreRol: string) {
  iniciarSesion(
    crearAuth({ local: { ...localPrincipal, rol: nombreRol }, permisos: permisosDeRol[rol] }),
  );
}

const etiquetasDe = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('link')
    .map((a) => a.textContent);

const menuPrincipal = () => screen.getByRole('navigation', { name: 'Menú principal' });
const menuInferior = () => screen.getByRole('navigation', { name: 'Menú inferior' });

describe('PA-03 (b) Cabecera y menú por permisos', () => {
  it('Mesero_ve_solo_Salon_y_Cocina', async () => {
    entrarComo('mesero', 'Mesero');
    renderizarApp('/');

    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });
    // Tiene cuentas.dividir, pero divide la cuenta desde el pedido: no ve Caja.
    expect(etiquetasDe(menuPrincipal())).toEqual(['Inicio', 'Salón', 'Cocina']);
    expect(etiquetasDe(menuInferior())).toEqual(['Inicio', 'Salón', 'Cocina']);
  });

  it('Cocinero_ve_Cocina_y_Carta', async () => {
    entrarComo('cocinero', 'Cocinero');
    renderizarApp('/');

    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });
    expect(etiquetasDe(menuPrincipal())).toEqual(['Inicio', 'Cocina', 'Carta']);
  });

  it('Sin_pantalla_no_aparece_Cocina', async () => {
    iniciarSesion(
      crearAuth({
        local: { ...localPrincipal, pantallaCocina: false },
        permisos: permisosDeRol.mesero,
      }),
    );
    const router = renderizarApp('/');

    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });
    expect(etiquetasDe(menuPrincipal())).toEqual(['Inicio', 'Salón']);
    expect(etiquetasDe(menuInferior())).toEqual(['Inicio', 'Salón']);
    // Por la dirección se llega, pero no consulta la cola: explica por qué está vacía.
    await act(() => router.navigate('/cocina'));
    expect(await screen.findByRole('note')).toHaveTextContent(
      'Este local trabaja sin pantalla de cocina',
    );
  });

  it('Super_admin_ve_todo', async () => {
    iniciarSesion(
      crearAuth({ esSuperAdmin: true, permisos: [], local: { ...localPrincipal, rol: null } }),
    );
    renderizarApp('/');

    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });
    expect(etiquetasDe(menuPrincipal())).toEqual(SECCIONES.map((s) => s.etiqueta));
  });

  it('El_menu_depende_de_los_permisos_y_no_del_nombre_del_rol', async () => {
    // Un rol renombrado por el dueño ("Mozo") con los permisos de mesero ve lo mismo que un mesero.
    entrarComo('mesero', 'Mozo');
    renderizarApp('/');

    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });
    expect(etiquetasDe(menuPrincipal())).toEqual(['Inicio', 'Salón', 'Cocina']);
  });

  it('La_seccion_abierta_se_marca_activa', async () => {
    entrarComo('administradorLocal', 'Administrador de local');
    renderizarApp('/administracion');

    expect(await screen.findByRole('heading', { name: 'Administración' })).toBeInTheDocument();
    expect(within(menuPrincipal()).getByRole('link', { name: 'Administración' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(menuPrincipal()).getByRole('link', { name: 'Inicio' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('Una_seccion_sin_permiso_por_URL_muestra_403_dentro_del_armazon', async () => {
    entrarComo('mesero', 'Mesero');
    renderizarApp('/caja');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('Local principal'); // la cabecera sigue
  });

  it('Con_muchas_secciones_la_barra_inferior_agrupa_el_resto_en_Mas', async () => {
    entrarComo('administradorLocal', 'Administrador de local');
    renderizarApp('/');
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    expect(etiquetasDe(menuInferior())).toEqual(['Inicio', 'Salón', 'Cocina', 'Delivery']);
    await userEvent
      .setup()
      .click(within(menuInferior()).getByRole('button', { name: 'Más secciones' }));

    const opciones = (await screen.findAllByRole('menuitem')).map((o) => o.textContent);
    expect(opciones).toEqual([
      'Reservas',
      'Caja',
      'Comprobantes',
      'Carta',
      'Inventario',
      'Clientes',
      'Reportes',
      'Administración',
    ]);
  });

  it('La_cabecera_muestra_usuario_local_y_rol', async () => {
    entrarComo('cajero', 'Cajero');
    renderizarApp('/');
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    const cabecera = screen.getByRole('banner');
    expect(cabecera).toHaveTextContent('Local principal');
    expect(cabecera).toHaveTextContent('Cajero');
    expect(cabecera).toHaveTextContent('Ana Torres');
  });

  it('Cambiar_local_solo_aparece_con_varios_locales', async () => {
    entrarComo('mesero', 'Mesero');
    renderizarApp('/');
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });
    expect(screen.queryByRole('link', { name: 'Cambiar de local' })).not.toBeInTheDocument();
  });

  it('Cambiar_local_lleva_a_elegir_local', async () => {
    iniciarSesion(
      crearAuth({
        localesDisponibles: [localPrincipal, localMiraflores],
        permisos: permisosDeRol.mesero,
      }),
    );
    const router = renderizarApp('/');
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    await userEvent.setup().click(screen.getByRole('link', { name: 'Cambiar de local' }));

    expect(await screen.findByRole('heading', { name: 'Elige tu local' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/elegir-local');
  });

  it('Cerrar_sesion_vuelve_al_login', async () => {
    entrarComo('mesero', 'Mesero');
    // PA-04: el botón también revoca el token en el servidor (los detalles, en features/auth/salir.test.tsx).
    servidor.use(
      http.post(`${config.apiUrl}/api/auth/logout`, () => new HttpResponse(null, { status: 204 })),
    );
    const router = renderizarApp('/cocina');
    await screen.findByRole('heading', { name: 'Cocina' });

    await userEvent.setup().click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    expect(await screen.findByRole('heading', { name: 'RestSistem' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toBeNull(); // la siguiente persona no vuelve a /cocina
    expect(sesionActual()).toBeNull();
  });
});
