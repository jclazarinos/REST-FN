import { defineConfig, type InputTransformerFn } from 'orval';

/**
 * RF-05: el contrato se genera, no se escribe.
 * Entrada: la copia versionada del OpenAPI (openapi/restsistem.json), que se actualiza con
 * `npm run api:descargar` (backend corriendo). Así generar no depende de tener el backend arriba,
 * y cada cambio de contrato se ve como un diff en el commit.
 * Salida: src/api/generado (NO se edita a mano; se regenera con `npm run api`).
 */
/**
 * Parche acotado a un defecto del OpenAPI del backend: parámetros de ruta declarados con otra
 * capitalización que su segmento (`Tipo` frente a `{tipo}` en /api/documentos/{tipo}/{numero}).
 * OpenAPI distingue mayúsculas y orval 8 rechaza el spec. Se renombra el parámetro al segmento.
 * Cuando el backend lo corrija, deja de aplicarse solo (y deja de avisar): entonces se puede borrar.
 */
const corregirParametrosDeRuta: InputTransformerFn = (spec) => {
  for (const [ruta, item] of Object.entries(spec.paths ?? {})) {
    const segmentos = [...ruta.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);
    for (const operacion of Object.values(item ?? {})) {
      const parametros = (operacion as { parameters?: unknown[] })?.parameters;
      if (!Array.isArray(parametros)) continue;
      for (const p of parametros as { in?: string; name?: string }[]) {
        if (p.in !== 'path' || !p.name || segmentos.includes(p.name)) continue;
        const segmento = segmentos.find((s) => s.toLowerCase() === p.name!.toLowerCase());
        if (segmento) {
          console.warn(
            `⚠ OpenAPI: parámetro "${p.name}" → "${segmento}" en ${ruta} (corregir en el backend)`,
          );
          p.name = segmento;
        }
      }
    }
  }
  return spec;
};

const entrada = {
  target: './openapi/restsistem.json',
  override: { transformer: corregirParametrosDeRuta },
};

export default defineConfig({
  restsistem: {
    input: entrada,
    output: {
      target: './src/api/generado/endpoints',
      schemas: './src/api/generado/modelos',
      mode: 'tags-split',
      client: 'react-query',
      httpClient: 'fetch',
      clean: true,
      formatter: 'prettier',
      override: {
        mutator: { path: './src/api/cliente-http.ts', name: 'clienteHttp' },
        // Los hooks devuelven el DTO; los errores llegan como ErrorApi lanzado por el mutator.
        fetch: { includeHttpResponseReturnType: false },
        // GET → useQuery; POST/PUT/DELETE → useMutation (criterio por defecto). signal: TanStack Query cancela.
        query: { signal: true },
      },
    },
  },
  restsistemZod: {
    input: entrada,
    output: {
      target: './src/api/generado/zod',
      mode: 'tags-split',
      client: 'zod',
      fileExtension: '.zod.ts',
      clean: true,
      formatter: 'prettier',
    },
  },
});
