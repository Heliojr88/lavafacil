import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Erro capturado pelo ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background luxury-glow-bg p-4 text-foreground">
          <div className="luxury-card w-full max-w-md space-y-4 rounded-2xl border-rose-500/35 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-lg font-extrabold text-foreground">
              Algo deu errado na conexão
            </h1>
            <p className="text-sm text-muted-foreground">
              Não foi possível concluir a operação no momento. Recarregue o aplicativo para tentar novamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-electric inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Recarregar LavaFácil</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
