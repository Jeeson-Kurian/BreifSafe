import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        // Keep the Firebase SDK and the OCR engine in their own cached chunks.
        manualChunks: {
          firebase: ['firebase/app', 'firebase/app-check', 'firebase/ai'],
        },
      },
    },
  },
  server: {
    port: 5173,
  },
});
