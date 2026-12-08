import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const envFile = new URL('../../.env', import.meta.url)
const envPort = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')).PORT : undefined
const apiPort = Number(process.env.PORT ?? envPort ?? 3000)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': `http://127.0.0.1:${apiPort}`,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
})
