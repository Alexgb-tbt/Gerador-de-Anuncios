import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/Gerador-de-Anuncios/',
  server: {
    allowedHosts: ['.westus2.adcproxy.io'],
  },
})
