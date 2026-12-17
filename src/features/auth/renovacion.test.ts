import { http, HttpResponse, delay } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi } from '@/api/error-api';
import { clienteHttp } from '@/api/cliente-http';
import { config } from '@/compartido/config';
import { crearAuth } from '@/test/datos';
import { servidor } from '@/test/servidor';
import {
  accessToken,
  CLAVE_REFRESH,
  iniciarSesion,
  NOMBRE_CANAL,
  refreshToken,
  sesionActual,
} from './sesion';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

/** /api/carta acepta solo el token indicado; con otro responde 401 (token vencido). */
function cartaQueAcepta(tokenValido: string) {
  servidor.use(
    http.get(url('/api/carta'), ({ request }) =>
      request.headers.get('Authorization') === `Bearer ${tokenValido}`
        ? HttpResponse.json({ categorias: [] })
        : new HttpResponse(null, { status: 401 }),
    ),
  );
}

/** /api/auth/refresh: rota el token (como el backend) y cuenta las llamadas. */
function refreshQueRota(respuesta: { accessToken: string; refreshToken: string }) {
  const usados: string[] = [];
  servidor.use(
    http.post(url('/api/auth/refresh'), async ({ request }) => {
      const { refreshToken: usado } = (await request.json()) as { refreshToken: string };
      usados.push(usado);
      await delay(20); // que las peticiones concurrentes alcancen a llegar mientras tanto
      return HttpResponse.json(crearAuth(respuesta));
    }),
  );
  return usados;
}

/** Simula navigator.locks: `mientrasEspera` corre como si otra pestaña tuviera el candado antes que esta. */
function candadoDeOtraPestana(mientrasEspera: () => Promise<void>) {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: async (_nombre: string, tarea: () => Promise<unknown>) => {
        await mientrasEspera();
        return tarea();
      },
    },
  });
}

/** navigator.locks exclusivo como el del navegador: una tarea a la vez; pedirlo anidado se bloquearía. */
function candadoExclusivo() {
  let cola: Promise<unknown> = Promise.resolve();
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_nombre: string, tarea: () => Promise<unknown>) => {
        const turno = cola.then(tarea);
        cola = turno.catch(() => undefined);
        return turno;
      },
    },
  });
}

/** "La otra pestaña": un canal propio con el mismo nombre. */
async function otraPestanaEnvia(mensaje: unknown) {
  const otra = new BroadcastChannel(NOMBRE_CANAL);
  otra.postMessage(mensaje);
  otra.close();
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'locks');
});

describe('RF-02 Un solo refresh a la vez', () => {
  it('Tres_peticiones_con_401_hacen_un_solo_refresh', async () => {
    iniciarSesion(crearAuth({ accessToken: 'VIEJO', refreshToken: 'R1' }));
    cartaQueAcepta('NUEVO');
    const usados = refreshQueRota({ accessToken: 'NUEVO', refreshToken: 'R2' });

    const resultados = await Promise.all([
      clienteHttp('/api/carta'),
      clienteHttp('/api/carta'),
      clienteHttp('/api/carta'),
    ]);

    expect(resultados).toEqual([{ categorias: [] }, { categorias: [] }, { categorias: [] }]);
    expect(usados).toEqual(['R1']); // un solo refresh, con el token vigente
    expect(refreshToken()).toBe('R2');
    expect(accessToken()).toBe('NUEVO');
  });

  it('Refresh_fallido_cierra_la_sesion', async () => {
    iniciarSesion(crearAuth({ accessToken: 'VIEJO', refreshToken: 'R-REVOCADO' }));
    cartaQueAcepta('NUEVO');
    servidor.use(
      http.post(url('/api/auth/refresh'), () => new HttpResponse(null, { status: 401 })),
    );

    const error = await clienteHttp('/api/carta').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).status).toBe(401);
    expect(sesionActual()).toBeNull();
    expect(localStorage.getItem(CLAVE_REFRESH)).toBeNull();
  });

  it('Sin_conexion_al_renovar_no_cierra_la_sesion', async () => {
    iniciarSesion(crearAuth({ accessToken: 'VIEJO', refreshToken: 'R1' }));
    cartaQueAcepta('NUEVO');
    servidor.use(http.post(url('/api/auth/refresh'), () => HttpResponse.error()));

    const error = await clienteHttp('/api/carta').catch((e: unknown) => e);

    expect((error as ErrorApi).status).toBe(0);
    expect(sesionActual()).not.toBeNull();
    expect(refreshToken()).toBe('R1');
  });

  it('Si_otra_pestana_ya_renovo_usa_su_token_y_no_gasta_otro_refresh', async () => {
    iniciarSesion(crearAuth({ accessToken: 'VIEJO', refreshToken: 'R1' }));
    cartaQueAcepta('DE-LA-OTRA');
    const usados = refreshQueRota({ accessToken: 'NO-DEBERIA', refreshToken: 'R3' });
    candadoDeOtraPestana(async () => {
      // La otra pestaña renovó primero: rotó el refresh token y avisó con su sesión nueva.
      localStorage.setItem(CLAVE_REFRESH, 'R2');
      await otraPestanaEnvia({
        tipo: 'sesion',
        sesion: { ...sesionActual()!, accessToken: 'DE-LA-OTRA' },
      });
      await vi.waitFor(() => expect(accessToken()).toBe('DE-LA-OTRA'));
    });

    await expect(clienteHttp('/api/carta')).resolves.toEqual({ categorias: [] });
    expect(usados).toEqual([]);
    expect(refreshToken()).toBe('R2');
  });

  it('Dentro_del_candado_usa_el_refresh_token_mas_reciente', async () => {
    iniciarSesion(crearAuth({ accessToken: 'VIEJO', refreshToken: 'R1' }));
    cartaQueAcepta('NUEVO');
    const usados = refreshQueRota({ accessToken: 'NUEVO', refreshToken: 'R3' });
    candadoDeOtraPestana(async () => {
      // La otra pestaña rotó el token, pero su aviso aún no llegó: hay que usar R2, no el R1 ya revocado.
      localStorage.setItem(CLAVE_REFRESH, 'R2');
    });

    await expect(clienteHttp('/api/carta')).resolves.toEqual({ categorias: [] });
    expect(usados).toEqual(['R2']);
  });

  it('Una_sesion_cerrada_en_otra_pestana_se_cierra_aqui', async () => {
    iniciarSesion(crearAuth());

    await otraPestanaEnvia({ tipo: 'cerrada' });

    await vi.waitFor(() => expect(sesionActual()).toBeNull());
  });

  it('Iniciar_sesion_avisa_a_las_otras_pestanas_sin_el_refresh_token', async () => {
    const otra = new BroadcastChannel(NOMBRE_CANAL);
    const recibidos: unknown[] = [];
    otra.addEventListener('message', (e) => recibidos.push(e.data));

    iniciarSesion(crearAuth({ accessToken: 'A1', refreshToken: 'SECRETO-R' }));

    await vi.waitFor(() => expect(recibidos).toHaveLength(1));
    otra.close();
    expect(recibidos[0]).toMatchObject({ tipo: 'sesion', sesion: { accessToken: 'A1' } });
    expect(JSON.stringify(recibidos[0])).not.toContain('SECRETO-R');
  });

  it(
    'Con_un_candado_exclusivo_no_se_bloquea (un solo nivel de candado)',
    { timeout: 2000 },
    async () => {
      iniciarSesion(crearAuth({ accessToken: 'VIEJO', refreshToken: 'R1' }));
      cartaQueAcepta('NUEVO');
      refreshQueRota({ accessToken: 'NUEVO', refreshToken: 'R2' });
      candadoExclusivo();

      await expect(clienteHttp('/api/carta')).resolves.toEqual({ categorias: [] });
    },
  );
});
