import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
    // Proxy /api to the backend so requests are same-origin.
    // HttpOnly auth cookies then work without CORS credential juggling.
    // The /socket.io entry that used to sit here is gone with the Socket.IO
    // server — chat polls REST, because serverless functions cannot hold a
    // socket open.
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
