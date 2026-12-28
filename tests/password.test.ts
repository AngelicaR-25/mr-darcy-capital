import { expect, it } from 'vitest'
import { MIN_PASSWORD, passwordProblem } from '../src/lib/password'

it('exige 12 caracteres al crear o cambiar la contraseña', () => {
  expect(MIN_PASSWORD).toBe(12)
  expect(passwordProblem('a'.repeat(11))).toMatch(/al menos 12/)
  expect(passwordProblem('a'.repeat(12))).toBeNull()
  expect(passwordProblem('🔑'.repeat(11))).not.toBeNull() // cuenta caracteres, no unidades UTF-16
  expect(passwordProblem('🔑'.repeat(12))).toBeNull()
})

it('el inicio de sesión no usa esta regla', async () => {
  const { readFileSync } = await import('node:fs')
  const login = readFileSync('src/access.tsx', 'utf8')
    .split('\n')
    .find((l) => l.includes('signInWithPassword'))!
  expect(login).not.toMatch(/passwordProblem|MIN_PASSWORD/)
})
