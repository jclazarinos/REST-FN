/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Los estilos no se procesan en los tests, salvo las lecturas ?raw (paleta.test.ts lee index.css como texto).
    css: { include: [/\.css\?raw$/] },
    restoreMocks: true,
    // Un proceso por archivo: BroadcastChannel (sesión entre pestañas, RF-02) cruza los hilos de un mismo proceso
    // y un test podría cerrar la sesión de otro que corre en paralelo.
    pool: 'forks',
  },
});
