import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createApiRouter } from './server/apiRouter.js';
import express from 'express';

function apiMiddlewarePlugin(): Plugin {
  return {
    name: 'chronicle-api-middleware',
    configureServer(server) {
      const apiApp = express();
      apiApp.use(express.json());
      apiApp.use('/api', createApiRouter());
      server.middlewares.use(apiApp);
    },
  };
}

export default defineConfig({
  plugins: [react(), apiMiddlewarePlugin()],
  build: {
    target: 'esnext',
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          echarts: ['echarts'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
