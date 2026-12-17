import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { clienteHttp } from '@/api/cliente-http';
import { config } from '@/compartido/config';
import { cerrarSesion, iniciarSesion } from '@/features/auth';
import { crearAuth } from '@/test/datos';
import { servidor } from '@/test/servidor';

describe('configurarApp (cableado api ↔ auth)', () => {
  it('Las_llamadas_llevan_el_token_de_la_sesion_iniciada', async () => {
    const vistos: (string | null)[] = [];
    servidor.use(
      http.get(`${config.apiUrl}/api/auth/me`, ({ request }) => {
        vistos.push(request.headers.get('Authorization'));
        return HttpResponse.json({});
      }),
    );

    iniciarSesion(crearAuth({ accessToken: 'TOKEN-DE-LA-SESION' }));
    await clienteHttp('/api/auth/me');
    cerrarSesion();
    await clienteHttp('/api/auth/me');

    expect(vistos).toEqual(['Bearer TOKEN-DE-LA-SESION', null]);
  });
});
