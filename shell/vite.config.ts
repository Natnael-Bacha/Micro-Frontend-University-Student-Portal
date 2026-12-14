import { federation } from '@module-federation/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const trimTrailingSlash = (value: string): string => value.replace(/\/$/, '');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');

  const remote = (name: string, url: string) => ({
    type: 'module' as const,
    name,
    entry: `${trimTrailingSlash(url)}/remoteEntry.js`,
  });

  return {
    plugins: [
      federation({
        name: 'shell',
        dts: false,
        remotes: {
          courses: remote('courses_mfe', env.VITE_COURSES_REMOTE_URL || 'http://localhost:5001'),
          grades: remote('grades_mfe', env.VITE_GRADES_REMOTE_URL || 'http://localhost:5002'),
          payments: remote('payments_mfe', env.VITE_PAYMENTS_REMOTE_URL || 'http://localhost:5003'),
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
      port: 3000,
      strictPort: true,
      cors: true,
    },
    preview: {
      port: 3000,
      strictPort: true,
    },
  };
});
