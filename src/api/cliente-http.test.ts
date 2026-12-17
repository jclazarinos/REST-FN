import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { config } from '@/compartido/config';
import { servidor } from '@/test/servidor';
import { clienteHttp, configurarClienteHttp } from './cliente-http';
import { ErrorApi } from './error-api';

const url = (ruta: string) => `${config.apiUrl}${ruta}`;

/** Espera que la promesa falle con ErrorApi y lo devuelve ya tipado. */
async function errorDe(promesa: Promise<unknown>): Promise<ErrorApi> {
  const error = await promesa.then(
    () => expect.fail('Se esperaba un ErrorApi'),
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ErrorApi);
  return error as ErrorApi;
}

describe('clienteHttp (mutator de orval)', () => {
  // El cliente no conoce el módulo auth: se le da un proveedor de token falso (lo real lo conecta app/).
  let token: string | null;
  beforeEach(() => {
    token = null;
    configurarClienteHttp({ obtenerToken: () => token, renovarSesion: async () => 'fallida' });
  });

  it('Devuelve_el_cuerpo_JSON_de_una_respuesta_2xx', async () => {
    servidor.use(http.get(url('/api/carta'), () => HttpResponse.json({ categorias: [] })));
    await expect(clienteHttp('/api/carta')).resolves.toEqual({ categorias: [] });
  });

  it('Un_204_devuelve_undefined', async () => {
    servidor.use(http.delete(url('/api/mesas/1'), () => new HttpResponse(null, { status: 204 })));
    await expect(clienteHttp('/api/mesas/1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('Un_error_del_backend_lanza_ErrorApi_con_su_ProblemDetails', async () => {
    servidor.use(
      http.post(url('/api/mesas'), () =>
        HttpResponse.json(
          { title: 'Conflicto', status: 409, detail: 'Ya existe una mesa con ese número.' },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const error = await errorDe(clienteHttp('/api/mesas', { method: 'POST', body: '{}' }));
    expect(error.status).toBe(409);
    expect(error.message).toBe('Ya existe una mesa con ese número.');
  });

  it('Con_sesion_envia_el_access_token_en_Authorization', async () => {
    let autorizacion: string | null = null;
    servidor.use(
      http.get(url('/api/auth/me'), ({ request }) => {
        autorizacion = request.headers.get('Authorization');
        return HttpResponse.json({});
      }),
    );
    token = 'TOKEN-1';

    await clienteHttp('/api/auth/me');

    expect(autorizacion).toBe('Bearer TOKEN-1');
  });

  it('Sin_sesion_no_envia_Authorization', async () => {
    let autorizacion: string | null = 'sin leer';
    servidor.use(
      http.get(url('/api/carta'), ({ request }) => {
        autorizacion = request.headers.get('Authorization');
        return HttpResponse.json({});
      }),
    );

    await clienteHttp('/api/carta');

    expect(autorizacion).toBeNull();
  });

  it('Sin_conexion_lanza_ErrorApi_con_status_0', async () => {
    servidor.use(http.get(url('/api/carta'), () => HttpResponse.error()));
    const error = await errorDe(clienteHttp('/api/carta'));
    expect(error.status).toBe(0);
  });

  describe('RF-02: ante un 401', () => {
    function conRenovacion(resultado: 'renovada' | 'fallida', tokenNuevo = 'NUEVO') {
      const rechazados: string[] = [];
      configurarClienteHttp({
        obtenerToken: () => token,
        renovarSesion: async (rechazado) => {
          rechazados.push(rechazado);
          if (resultado === 'renovada') token = tokenNuevo;
          return resultado;
        },
      });
      return rechazados;
    }

    it('Renueva_y_reintenta_una_vez_con_el_token_nuevo', async () => {
      const vistos: (string | null)[] = [];
      servidor.use(
        http.get(url('/api/carta'), ({ request }) => {
          vistos.push(request.headers.get('Authorization'));
          return request.headers.get('Authorization') === 'Bearer NUEVO'
            ? HttpResponse.json({ ok: true })
            : new HttpResponse(null, { status: 401 });
        }),
      );
      token = 'VIEJO';
      const rechazados = conRenovacion('renovada');

      await expect(clienteHttp('/api/carta')).resolves.toEqual({ ok: true });
      expect(vistos).toEqual(['Bearer VIEJO', 'Bearer NUEVO']);
      expect(rechazados).toEqual(['VIEJO']);
    });

    it('Si_el_reintento_vuelve_a_dar_401_no_hay_bucle', async () => {
      let llamadas = 0;
      servidor.use(
        http.get(url('/api/carta'), () => {
          llamadas++;
          return new HttpResponse(null, { status: 401 });
        }),
      );
      token = 'VIEJO';
      const rechazados = conRenovacion('renovada');

      expect((await errorDe(clienteHttp('/api/carta'))).status).toBe(401);
      expect(llamadas).toBe(2);
      expect(rechazados).toHaveLength(1);
    });

    it('Si_la_renovacion_falla_sube_el_401_sin_reintentar', async () => {
      let llamadas = 0;
      servidor.use(
        http.get(url('/api/carta'), () => {
          llamadas++;
          return new HttpResponse(null, { status: 401 });
        }),
      );
      token = 'VIEJO';
      conRenovacion('fallida');

      expect((await errorDe(clienteHttp('/api/carta'))).status).toBe(401);
      expect(llamadas).toBe(1);
    });

    it.each([
      '/api/auth/login',
      '/api/auth/refresh',
      '/api/auth/cambiar-local',
      '/api/auth/logout',
    ])('Un_401_de_%s_no_dispara_una_renovacion', async (ruta) => {
      servidor.use(http.post(url(ruta), () => new HttpResponse(null, { status: 401 })));
      token = 'VIEJO';
      const rechazados = conRenovacion('renovada');

      expect((await errorDe(clienteHttp(ruta, { method: 'POST', body: '{}' }))).status).toBe(401);
      expect(rechazados).toEqual([]);
    });

    it('Sin_token_un_401_no_dispara_una_renovacion', async () => {
      servidor.use(http.get(url('/api/carta'), () => new HttpResponse(null, { status: 401 })));
      const rechazados = conRenovacion('renovada');

      expect((await errorDe(clienteHttp('/api/carta'))).status).toBe(401);
      expect(rechazados).toEqual([]);
    });
  });
});
