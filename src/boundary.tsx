import { Component, type ReactNode } from 'react'

/** Si un error de render tumba la app, muestra un mensaje y deja recargar en vez de una pantalla en blanco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="wait" role="alert">
        <p className="error">Algo salió mal y la app no pudo seguir. Tus datos guardados no se perdieron.</p>
        <button className="secondary" onClick={() => location.reload()}>
          Recargar
        </button>
      </main>
    )
  }
}
