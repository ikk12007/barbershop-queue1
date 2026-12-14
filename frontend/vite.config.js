import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [vue(), tailwindcss()],
    server: {
      host: 'localhost',
      port: 3000,
      strictPort: false,
      // Same origin in dev too, so the browser never needs CORS locally.
      proxy: {
        '/api': { target: env.VITE_DEV_PROXY || 'http://localhost:4000', changeOrigin: true },
        '/health': { target: env.VITE_DEV_PROXY || 'http://localhost:4000', changeOrigin: true },
      },
    },
    test: { environment: 'jsdom', include: ['src/**/*.test.js'] },
  };
});
