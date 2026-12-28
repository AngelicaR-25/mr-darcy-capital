import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ErrorBoundary } from '../src/boundary'

it('un error de render activa el mensaje con botón para recargar', () => {
  expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ failed: true })
  const ok = new ErrorBoundary({ children: 'contenido' })
  expect(ok.render()).toBe('contenido')
  const caido = new ErrorBoundary({ children: 'contenido' })
  caido.state = { failed: true }
  const html = renderToStaticMarkup(<>{caido.render()}</>)
  expect(html).toContain('Algo salió mal')
  expect(html).toMatch(/<button[^>]*>Recargar<\/button>/)
  expect(html).not.toContain('contenido')
})
