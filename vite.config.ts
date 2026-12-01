import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Caminhos relativos: funciona em https://techjoaodias.github.io/sistema-chamada-ibarc/
  // (GitHub Pages) e também na raiz de qualquer outro host.
  base: './',
  plugins: [react(), tailwindcss()],
});
