import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    esbuildOptions: {
      supported: {
        bigint: false,
        'top-level-await': false,
      }
    }
  },
  worker: {
    format: 'es',
  },
  build: {
    rollupOptions: {
      output: {
        // Ensure worker files are properly named
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name.includes('Worker') || chunkInfo.name.includes('worker')) {
            return 'assets/[name]-[hash].js';
          }
          return 'assets/[name]-[hash].js';
        },
      },
    },
  },
})
