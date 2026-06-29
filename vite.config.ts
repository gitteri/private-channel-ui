import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// When deployed under a subpath (artifact registry serves at /{app}/), the build
// is run with BASE_PATH set so assets resolve under that prefix. Locally it's
// unset → base '/'.
const basePath = process.env.BASE_PATH ? process.env.BASE_PATH.replace(/\/+$/, '') + '/' : '/';

// Some @solana/* packages reference `global`; alias to globalThis for the browser.
export default defineConfig({
  base: basePath,
  plugins: [react()],
  define: {
    global: 'globalThis',
    // The generated clients reference process.env.NODE_ENV (Node-ism).
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  server: {
    port: 5173,
    strictPort: true,
    host: true,
  },
});
