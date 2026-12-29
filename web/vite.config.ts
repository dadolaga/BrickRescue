import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // During development the pages come from Vite and the data from the app in Docker.
  server: { proxy: { '/api': process.env.API_URL ?? 'http://localhost:8090' } },
});
