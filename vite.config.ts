import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    watch: {
      // Editors save atomically through hidden temp folders; watching those makes the
      // dev server die with EBUSY on Windows, so keep them out of the watcher.
      ignored: ['**/.*.tmpdir/**', '**/*.tmp'],
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
})
