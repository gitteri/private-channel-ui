import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Some @solana/* packages reference `global`; alias to globalThis for the browser.
export default defineConfig({
  plugins: [react()],
  define: {
    global: 'globalThis',
    // The generated clients reference process.env.NODE_ENV (Node-ism).
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  server: {
    port: 5173,
    host: true,
  },
});
