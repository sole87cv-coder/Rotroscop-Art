import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Vitest sem globals: o auto-cleanup do RTL não se registra sozinho.
// Sem isto, o DOM acumula entre testes e as queries acham múltiplos nós.
afterEach(() => {
  cleanup()
})
