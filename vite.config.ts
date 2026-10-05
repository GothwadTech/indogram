import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    base: '/',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        util: path.resolve(__dirname, 'src/lib/util-polyfill.ts'),
        'node:util': path.resolve(__dirname, 'src/lib/util-polyfill.ts'),
        events: 'events',
        'node:events': 'events',
        os: path.resolve(__dirname, 'src/lib/os-polyfill.ts'),
        'node:os': path.resolve(__dirname, 'src/lib/os-polyfill.ts'),
        crypto: 'crypto-browserify',
        'node:crypto': 'crypto-browserify',
        stream: 'stream-browserify',
        'node:stream': 'stream-browserify',
        path: 'path-browserify',
        'node:path': 'path-browserify',
        'ts-custom-error': path.resolve(__dirname, 'src/lib/custom-error-polyfill.ts'),
      },
      dedupe: ['react', 'react-dom'],
    },
    define: {
      global: 'globalThis',
      'process.env': {},
    },
    optimizeDeps: {
      include: ['events', 'buffer', 'crypto-browserify', 'stream-browserify', 'path-browserify'],
      esbuildOptions: {
        define: {
          global: 'globalThis',
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
    },
  };
});
