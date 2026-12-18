import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clienteHttp } from '@/api/cliente-http';
import { config } from '@/compartido/config';
import { candadoDeOtraPestana } from '@/test/candado';
import { crearAuth, localMiraflores, localPrincipal, permisosDeRol } from '@/test/datos';
import { crearQueryClientDePrueba, renderizarApp } from '@/test/renderizar';
import { servidor } from '@/test/servidor';
import { CLAVE_REFRESH, iniciarSesion, NOMBRE_CANAL, sesionActual } from './sesion';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

/** /api/auth/logout como el backend (204 siempre); guarda los tokens que recibe. */
function logoutCorrecto() {
  const tokens: string[] = [];
  servidor.use(
    http.post(url('/api/auth/logout'), async ({ request }) => {
      tokens.push(((await request.json()) as { refreshToken: string }).refreshToken);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return tokens;
}

function entrarComoMesero() {
  iniciarSesion(crearAuth({ refreshToken: 'R1', permisos: permisosDeRol.mesero }));
}

/** Caché con datos de la sesión: una query y una mutation (p. ej. un pago a medio registrar). */
function cacheConDatos() {
  const queryClient = crearQueryClientDePrueba();
  queryClient.setQueryData(['mesas'], ['mesa 1']);
  queryClient.getMutationCache().build(queryClient, { mutationKey: ['pagar'] });
  return queryClient;
}

function cacheVacia(queryClient: ReturnType<typeof cacheConDatos>) {
  expect(queryClient.getQueryData(['mesas'])).toBeUndefined();
  expect(queryClient.getMutationCache().findAll({ mutationKey: ['pagar'] })).toHaveLength(0);
}

const pulsarCerrarSesion = () =>
  userEvent.setup().click(screen.getByRole('button', { name: 'Cerrar sesión' }));

/** El login, sin recordar la página de origen ni avisar que venció: la persona salió. */
async function enElLoginTrasSalir(router: ReturnType<typeof renderizarApp>) {
  expect(await screen.findByRole('heading', { name: 'RestSistem' })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe('/login');
  expect(router.state.location.state).toBeNull();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(sesionActual()).toBeNull();
  expect(localStorage.getItem(CLAVE_REFRESH)).toBeNull();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PA-04 Cerrar sesión', () => {
  it('Cerrar_sesion_revoca_el_refresh_token_y_vuelve_al_login', async () => {
    entrarComoMesero();
    const tokens = logoutCorrecto();
    const router = renderizarApp('/cocina');
    await screen.findByRole('heading', { name: 'Cocina' });

    await pulsarCerrarSesion();

    await enElLoginTrasSalir(router);
    await vi.waitFor(() => expect(tokens).toEqual(['R1']));
  });

  it('Cerrar_sesion_vacia_la_cache', async () => {
    entrarComoMesero();
    logoutCorrecto();
    const queryClient = cacheConDatos();
    const router = renderizarApp('/', { queryClient });
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    await pulsarCerrarSesion();

    await enElLoginTrasSalir(router);
    cacheVacia(queryClient);
  });

  it('Cerrar_sesion_en_otra_pestana_sale_aqui_y_vacia_la_cache', async () => {
    entrarComoMesero();
    // Sin logoutCorrecto(): esta pestaña no debe llamar al backend (MSW rompería el test); lo hizo la otra.
    const queryClient = cacheConDatos();
    const router = renderizarApp('/', { queryClient });
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    // Como cerrarSesion() en la otra pestaña: borra el token del localStorage (compartido) y después avisa.
    localStorage.removeItem(CLAVE_REFRESH);
    const otra = new BroadcastChannel(NOMBRE_CANAL);
    otra.postMessage({ tipo: 'cerrada', voluntario: true });
    otra.close();

    await enElLoginTrasSalir(router);
    cacheVacia(queryClient);
  });

  it('Sin_conexion_igual_cierra_la_sesion', async () => {
    entrarComoMesero();
    servidor.use(http.post(url('/api/auth/logout'), () => HttpResponse.error()));
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const router = renderizarApp('/');
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    await pulsarCerrarSesion();

    await enElLoginTrasSalir(router);
    await vi.waitFor(() => expect(aviso).toHaveBeenCalledOnce());
  });

  it('Error_500_igual_cierra_la_sesion', async () => {
    entrarComoMesero();
    servidor.use(
      http.post(url('/api/auth/logout'), () =>
        HttpResponse.json({ status: 500, title: 'Error interno' }, { status: 500 }),
      ),
    );
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const router = renderizarApp('/');
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    await pulsarCerrarSesion();

    await enElLoginTrasSalir(router);
    await vi.waitFor(() => expect(aviso).toHaveBeenCalledOnce());
  });

  it('Cerrar_sesion_espera_el_candado_del_refresh', async () => {
    entrarComoMesero();
    const orden: string[] = [];
    servidor.use(
      http.post(url('/api/auth/logout'), async ({ request }) => {
        const { refreshToken } = (await request.json()) as { refreshToken: string };
        orden.push(`logout con ${refreshToken}`);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    // Otra pestaña tiene el candado: está renovando y rota el refresh token R1 → R2.
    candadoDeOtraPestana(async () => {
      orden.push('la otra pestaña renueva');
      localStorage.setItem(CLAVE_REFRESH, 'R2');
    });
    const router = renderizarApp('/');
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    await pulsarCerrarSesion();

    await enElLoginTrasSalir(router);
    // Esperó su turno y revocó el token VIGENTE (R2); con R1, el R2 quedaría vivo en el servidor.
    await vi.waitFor(() => expect(orden).toEqual(['la otra pestaña renueva', 'logout con R2']));
  });

  it('Sesion_vencida_tambien_vacia_la_cache', async () => {
    iniciarSesion(crearAuth({ accessToken: 'VIEJO', refreshToken: 'R-REVOCADO' }));
    servidor.use(
      http.get(url('/api/carta'), () => new HttpResponse(null, { status: 401 })),
      http.post(url('/api/auth/refresh'), () => new HttpResponse(null, { status: 401 })),
    );
    const queryClient = cacheConDatos();
    const router = renderizarApp('/', { queryClient });
    await screen.findByRole('heading', { name: 'Hola, Ana Torres' });

    // Una petición con el token vencido y un refresh revocado: la sesión se cierra sola.
    await clienteHttp('/api/carta').catch(() => undefined);

    expect(await screen.findByRole('status')).toHaveTextContent('Tu sesión venció.');
    expect(router.state.location.pathname).toBe('/login');
    cacheVacia(queryClient);
  });

  it('Desde_elegir_local_tambien_revoca', async () => {
    iniciarSesion(
      crearAuth({
        refreshToken: 'R1',
        local: null,
        localesDisponibles: [localPrincipal, localMiraflores],
        permisos: [],
      }),
    );
    const tokens = logoutCorrecto();
    const router = renderizarApp('/elegir-local');
    await screen.findByRole('heading', { name: 'Elige tu local' });

    await pulsarCerrarSesion();

    await enElLoginTrasSalir(router);
    await vi.waitFor(() => expect(tokens).toEqual(['R1']));
  });
});
