import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const target = process.env.API_URL ?? 'http://localhost:8090';

export default defineConfig({
  plugins: [react()],
  // During development the pages come from Vite and the data from the app in Docker.
  server: { proxy: { '/api': target, '/hubs': { target, ws: true } } },
});
