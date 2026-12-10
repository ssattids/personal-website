import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // docker-compose.dev.yml publishes this port to the Mac. Inside Docker, Vite has to listen on every address to be reached.
  server: {
    host: true,
    port: 3000,
    strictPort: true,
  },
})
