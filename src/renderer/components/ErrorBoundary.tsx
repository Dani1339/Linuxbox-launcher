import { Component, type ErrorInfo, type ReactNode } from 'react';
import { LinuxboxMark } from './LinuxboxMark';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Linuxbox renderer failed:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.failed) {
      return this.props.children;
    }

    return (
      <div className="crash-screen">
        <span className="crash-screen__mark">
          <LinuxboxMark size={38} />
        </span>
        <h1>Linuxbox encontró un problema</h1>
        <p>
          La interfaz se detuvo antes de terminar de dibujarse. Reinicia la
          aplicación para volver al inicio.
        </p>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => window.location.reload()}
        >
          Reiniciar Linuxbox
        </button>
      </div>
    );
  }
}
