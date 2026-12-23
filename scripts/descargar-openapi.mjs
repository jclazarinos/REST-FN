// Descarga el OpenAPI del backend (en Development) a openapi/restsistem.json.
// Uso: npm run api:descargar  [URL base opcional; por defecto VITE_API_URL o http://localhost:5241]
// Luego: npm run api   (regenera src/api/generado)
import { mkdir, writeFile } from 'node:fs/promises';

const base = (process.argv[2] || process.env.VITE_API_URL || 'http://localhost:5241').replace(
  /\/+$/,
  '',
);
const url = `${base}/openapi/v1.json`;
const destino = new URL('../openapi/restsistem.json', import.meta.url);

let respuesta;
try {
  respuesta = await fetch(url, { signal: AbortSignal.timeout(10_000) });
} catch (e) {
  console.error(
    `✗ No se pudo conectar a ${url}. ¿Está el backend corriendo (dotnet run)?\n  ${e.message}`,
  );
  process.exit(1);
}
if (!respuesta.ok) {
  console.error(
    `✗ ${url} respondió ${respuesta.status}. El OpenAPI solo se publica en Development.`,
  );
  process.exit(1);
}

const documento = await respuesta.json();
await mkdir(new URL('../openapi/', import.meta.url), { recursive: true });
// Los comentarios del backend llegan con \r\n si se compiló en Windows y con \n desde el contenedor (Linux): se guardan
// siempre con \n, para que el diff del contrato muestre solo lo que cambió.
const conSaltosUnix = (_clave, valor) =>
  typeof valor === 'string' ? valor.replaceAll('\r\n', '\n') : valor;
await writeFile(destino, JSON.stringify(documento, conSaltosUnix, 2) + '\n');
const rutas = Object.keys(documento.paths ?? {}).length;
console.log(
  `✓ openapi/restsistem.json actualizado (${rutas} rutas, OpenAPI ${documento.openapi}).`,
);
