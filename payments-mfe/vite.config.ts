import { federation } from '@module-federation/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    federation({
      name: 'payments_mfe',
      filename: 'remoteEntry.js',
      dts: false,
      exposes: {
        './App': './src/App.tsx',
      },
      shared: {
        react: { singleton: true },
        'react-dom': { singleton: true },
      },
    }),
    react(),
    tailwindcss(),
  ],
  server: {
    port: 5003,
    strictPort: true,
    cors: true,
    origin: 'http://localhost:5003',
  },
  preview: {
    port: 5003,
    strictPort: true,
  },
});
