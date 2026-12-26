import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { LocalDisponibleDto } from '@/api/generado/modelos';
import { config } from '@/compartido/config';
import { candadoDeOtraPestana } from '@/test/candado';
import { crearAuth, localMiraflores, localPrincipal, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { CLAVE_REFRESH, iniciarSesion, NOMBRE_CANAL, refreshToken, sesionActual } from '../sesion';

const urlCambiarLocal = `${config.apiUrl}/api/auth/cambiar-local`;

function problema(status: number, cuerpo: Record<string, unknown>) {
  return HttpResponse.json(
    { status, ...cuerpo },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Recién logueado con dos locales y sin elegir (o, con `local`, llegando desde la cabecera). */
function sesionConDosLocales(local: LocalDisponibleDto | null = null) {
  iniciarSesion(
    crearAuth({
      accessToken: 'A1',
      refreshToken: 'R1',
      local,
      localesDisponibles: [localPrincipal, localMiraflores],
      permisos: local ? permisosDeRol.mesero : [],
    }),
  );
}

/** cambiar-local que responde como el backend: tokens nuevos y los permisos de Cajero en Miraflores. */
function cambiarLocalCorrecto() {
  const cuerpos: unknown[] = [];
  servidor.use(
    http.post(urlCambiarLocal, async ({ request }) => {
      cuerpos.push(await request.json());
      return HttpResponse.json(
        crearAuth({
          accessToken: 'A2',
          refreshToken: 'R2',
          local: localMiraflores,
          localesDisponibles: [localPrincipal, localMiraflores],
          permisos: permisosDeRol.cajero,
        }),
      );
    }),
  );
  return cuerpos;
}

const botonDe = (nombre: string) => screen.getByRole('button', { name: new RegExp(nombre) });
const menuPrincipal = () => screen.getByRole('navigation', { name: 'Menú principal' });

describe('PA-02 Elegir local', () => {
  it('Elegir_local_cambia_los_permisos_del_menu', async () => {
    sesionConDosLocales();
    const cuerpos = cambiarLocalCorrecto();
    const router = renderizarApp('/elegir-local');
    expect(await screen.findByText('Hola, Ana Torres')).toBeInTheDocument();
    expect(within(botonDe('Miraflores')).getByText('Cajero')).toBeInTheDocument();

    await userEvent.setup().click(botonDe('Miraflores'));

    expect(await screen.findByRole('heading', { name: 'Hola, Ana Torres' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    // Cajero en Miraflores: ve Caja (un mesero no la vería).
    expect(within(menuPrincipal()).getByRole('link', { name: 'Caja' })).toBeInTheDocument();
    expect(cuerpos).toEqual([{ refreshToken: 'R1', localId: localMiraflores.id }]);
    expect(refreshToken()).toBe('R2');
    expect(sesionActual()?.local?.id).toBe(localMiraflores.id);
  });

  it('Super_admin_ve_todos_los_locales', async () => {
    const locales = [
      { ...localPrincipal, rol: null },
      { ...localMiraflores, rol: null },
      {
        id: '0193c0de-0000-7000-8000-000000000003',
        nombre: 'San Isidro',
        rol: null,
        deliveryHabilitado: false,
        reservasHabilitadas: false,
        pantallaCocina: false,
      },
    ];
    iniciarSesion(
      crearAuth({ esSuperAdmin: true, local: null, localesDisponibles: locales, permisos: [] }),
    );
    renderizarApp('/elegir-local');

    await screen.findByRole('heading', { name: 'Elige tu local' });
    const botones = screen.getAllByRole('button', { name: /Super admin/ });
    expect(
      botones.map(
        (b) => within(b).getByText(/^(Local principal|Miraflores|San Isidro)$/).textContent,
      ),
    ).toEqual(['Local principal', 'Miraflores', 'San Isidro']);
    botones.forEach((b) => expect(b).toBeEnabled());
  });

  it('El_local_actual_se_marca_y_no_se_puede_elegir', async () => {
    sesionConDosLocales(localPrincipal);
    let llamadas = 0;
    servidor.use(
      http.post(urlCambiarLocal, () => {
        llamadas++;
        return HttpResponse.json(crearAuth());
      }),
    );
    renderizarApp('/elegir-local');
    await screen.findByRole('heading', { name: 'Elige tu local' });

    const actual = botonDe('Local principal');
    expect(actual).toHaveTextContent('Actual');
    expect(actual).toBeDisabled();
    expect(actual).toHaveAttribute('aria-current', 'true');
    expect(botonDe('Miraflores')).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Volver' })).toHaveAttribute('href', '/');
    // Con local ya elegido no hace falta la salida de emergencia.
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument();

    await userEvent.setup().click(actual);
    expect(llamadas).toBe(0);
  });

  it('Error_401_vuelve_al_login', async () => {
    sesionConDosLocales();
    servidor.use(
      http.post(urlCambiarLocal, () =>
        problema(401, { title: 'No autorizado', detail: 'La sesión expiró.' }),
      ),
    );
    const router = renderizarApp('/elegir-local');
    await screen.findByRole('heading', { name: 'Elige tu local' });

    await userEvent.setup().click(botonDe('Miraflores'));

    expect(await screen.findByRole('status')).toHaveTextContent('Tu sesión venció.');
    expect(router.state.location.pathname).toBe('/login');
    expect(sesionActual()).toBeNull();
    expect(localStorage.getItem(CLAVE_REFRESH)).toBeNull();
  });

  it('Error_403_muestra_el_mensaje_del_backend', async () => {
    sesionConDosLocales();
    servidor.use(
      http.post(urlCambiarLocal, () =>
        problema(403, { title: 'Acceso denegado', detail: 'No tienes acceso a ese local.' }),
      ),
    );
    const router = renderizarApp('/elegir-local');
    await screen.findByRole('heading', { name: 'Elige tu local' });

    await userEvent.setup().click(botonDe('Miraflores'));

    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes acceso a ese local.');
    expect(router.state.location.pathname).toBe('/elegir-local');
    // El backend valida antes de revocar: la sesión y su refresh token siguen sirviendo.
    expect(sesionActual()).not.toBeNull();
    expect(refreshToken()).toBe('R1');
    expect(botonDe('Miraflores')).toBeEnabled();
  });

  it('Sin_conexion_muestra_aviso', async () => {
    sesionConDosLocales();
    servidor.use(http.post(urlCambiarLocal, () => HttpResponse.error()));
    const router = renderizarApp('/elegir-local');
    await screen.findByRole('heading', { name: 'Elige tu local' });
    const usuario = userEvent.setup();

    await usuario.click(botonDe('Miraflores'));

    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión con el servidor');
    expect(sesionActual()).not.toBeNull();
    expect(refreshToken()).toBe('R1');

    // Vuelve la red: "Reintentar" repite la misma elección.
    const cuerpos = cambiarLocalCorrecto();
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(cuerpos).toEqual([{ refreshToken: 'R1', localId: localMiraflores.id }]);
  });

  it('Cambiar_local_vacia_la_cache', async () => {
    sesionConDosLocales(localPrincipal);
    cambiarLocalCorrecto();
    const queryClient = crearQueryClientDePrueba();
    queryClient.setQueryData(['mesas'], ['mesa del Local principal']);
    renderizarApp('/elegir-local', { queryClient });
    await screen.findByRole('heading', { name: 'Elige tu local' });

    // Renovar el token en el MISMO local no vacía nada.
    iniciarSesion(
      crearAuth({ ...sesionActual()!, accessToken: 'A1-renovado', refreshToken: 'R1' }),
    );
    expect(queryClient.getQueryData(['mesas'])).toEqual(['mesa del Local principal']);

    await userEvent.setup().click(botonDe('Miraflores'));
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });
    expect(queryClient.getQueryData(['mesas'])).toBeUndefined();

    // Otra pestaña vuelve al Local principal: esta recibe la sesión por BroadcastChannel y también vacía.
    queryClient.setQueryData(['mesas'], ['mesa de Miraflores']);
    const otra = new BroadcastChannel(NOMBRE_CANAL);
    otra.postMessage({ tipo: 'sesion', sesion: { ...sesionActual()!, local: localPrincipal } });
    otra.close();
    await vi.waitFor(() => expect(queryClient.getQueryData(['mesas'])).toBeUndefined());
  });

  it('Cambiar_local_espera_el_candado_del_refresh', async () => {
    sesionConDosLocales();
    const orden: string[] = [];
    servidor.use(
      http.post(urlCambiarLocal, async ({ request }) => {
        const { refreshToken: usado } = (await request.json()) as { refreshToken: string };
        orden.push(`cambiar-local con ${usado}`);
        return HttpResponse.json(crearAuth({ local: localMiraflores, refreshToken: 'R3' }));
      }),
    );
    // Otra pestaña tiene el candado: está renovando y rota el refresh token R1 → R2.
    candadoDeOtraPestana(async () => {
      orden.push('la otra pestaña renueva');
      localStorage.setItem(CLAVE_REFRESH, 'R2');
    });
    const router = renderizarApp('/elegir-local');
    await screen.findByRole('heading', { name: 'Elige tu local' });

    await userEvent.setup().click(botonDe('Miraflores'));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'));
    // Esperó su turno y leyó el token DENTRO del candado: R2, no el R1 que la otra pestaña ya gastó.
    expect(orden).toEqual(['la otra pestaña renueva', 'cambiar-local con R2']);
  });
});
