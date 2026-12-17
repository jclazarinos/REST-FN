/** Configuración leída una sola vez de las variables de Vite (`VITE_*`, se fijan al compilar). */
export const config = {
  /** URL base del backend sin barra final. Por defecto, `dotnet run` (puerto 5241). */
  apiUrl: (import.meta.env.VITE_API_URL || 'http://localhost:5241').replace(/\/+$/, ''),
} as const;
