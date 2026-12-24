import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // @ts-expect-error: vitest 3 trae los tipos de una versión anterior de Vite
  plugins: [react()],
  test: {
    // Las pruebas nunca usan el Supabase real de .env.local.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
    // Las rutas largas de la clave superan los 5 s en equipos lentos.
    testTimeout: 20_000,
  },
})
