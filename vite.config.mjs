import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' so the built renderer loads over file:// inside the packaged app.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173 },
  build: {
    outDir: 'dist',
    target: 'chrome120',
    chunkSizeWarningLimit: 6000
  }
})
