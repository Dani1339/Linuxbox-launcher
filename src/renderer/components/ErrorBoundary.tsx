import { Component, type ErrorInfo, type ReactNode } from 'react';
import { translate, type Language } from '../../shared/i18n';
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

    const language: Language =
      typeof document !== 'undefined' &&
      document.documentElement.lang === 'es'
        ? 'es'
        : 'en';
    return (
      <div className="crash-screen">
        <span className="crash-screen__mark">
          <LinuxboxMark size={38} />
        </span>
        <h1>{translate(language, 'Linuxbox encontró un problema')}</h1>
        <p>
          {translate(
            language,
            'La interfaz se detuvo antes de terminar de dibujarse. Reinicia la aplicación para volver al inicio.'
          )}
        </p>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => window.location.reload()}
        >
          {translate(language, 'Reiniciar Linuxbox')}
        </button>
      </div>
    );
  }
}
