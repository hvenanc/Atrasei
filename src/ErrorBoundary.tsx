import { Component, type ReactNode } from 'react';
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main className="app-state page-error" role="alert"><h1>Não foi possível carregar esta página</h1><p>Atualize a página para tentar novamente.</p><button onClick={() => window.location.reload()}>Atualizar página</button></main>;
    return this.props.children;
  }
}
