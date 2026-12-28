import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
const all = config.headers.find((h: { source: string }) => h.source === '/(.*)').headers as {
  key: string
  value: string
}[]
const header = (k: string) => all.find((h) => h.key === k)?.value ?? ''
const directive = (name: string) =>
  header('Content-Security-Policy')
    .split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith(name + ' ')) ?? ''

it('envía las cabeceras de seguridad en todas las rutas', () => {
  expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'")
  expect(header('X-Content-Type-Options')).toBe('nosniff')
  expect(header('Referrer-Policy')).toBe('no-referrer')
  expect(header('Permissions-Policy')).toMatch(/camera=\(\).*microphone=\(\).*geolocation=\(\)/)
})

it('la CSP no permite código ni estilos en línea', () => {
  const csp = header('Content-Security-Policy')
  expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/)
  expect(directive('default-src')).toBe("default-src 'self'")
  expect(directive('script-src')).toBe("script-src 'self'")
  expect(directive('style-src')).toBe("style-src 'self'")
  expect(directive('object-src')).toBe("object-src 'none'")
  // Cualquier proyecto de Supabase, y nada más. Quien despliega puede acotarlo a su dirección exacta.
  expect(directive('connect-src')).toBe("connect-src 'self' https://*.supabase.co")
})
