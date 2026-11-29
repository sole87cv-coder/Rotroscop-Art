/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: '/Rotroscop-Art/',
  plugins: [react()],
  server: {
    // Deixa o celular na mesma rede acessar o dev server.
    // A câmera exige HTTPS — ver seção "Rodar no celular" do README.
    host: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
})
