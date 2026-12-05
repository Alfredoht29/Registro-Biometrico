import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://backend:8000',
        changeOrigin: false,
        // Fallback para dev local fuera de docker
        router: () => 'http://127.0.0.1:8000',
      },
      '/storage': {
        target: 'http://backend:8000',
        changeOrigin: false,
        router: () => 'http://127.0.0.1:8000',
      }
    }
  }
});
