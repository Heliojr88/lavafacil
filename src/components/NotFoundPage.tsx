import React from 'react';
import {
  ArrowLeft,
  Compass,
  Droplets,
  Home,
  LogIn,
  Moon,
  Sun,
} from 'lucide-react';
import { OPERATOR_LEGAL_INFO } from '../data/legalInfo';
import { APP_ROUTES } from '../utils/routes';

interface NotFoundPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  isAuthenticated: boolean;
  invalidPath: string;
  onNavigate: (path: string) => void;
}

export function NotFoundPage({
  theme,
  onToggleTheme,
  isAuthenticated,
  invalidPath,
  onNavigate,
}: NotFoundPageProps) {
  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      onNavigate(APP_ROUTES.HOME);
    }
  };

  return (
    <div className="luxury-glow-bg flex min-h-screen w-full flex-col bg-background text-foreground transition-colors">
      <header className="bg-surface-glass w-full border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16">
          <a
            href={APP_ROUTES.HOME}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(APP_ROUTES.HOME);
            }}
            className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary">
              <Droplets className="h-4 w-4" />
            </div>
            <span className="font-display text-base font-extrabold tracking-tight text-foreground">
              {OPERATOR_LEGAL_INFO.brandPlatform}
            </span>
          </a>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'light'
                ? 'Mudar para modo escuro'
                : 'Mudar para modo claro'
            }
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-border bg-surface/70 text-foreground transition-colors hover:border-primary/40"
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4 text-accent" />
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <section className="luxury-card rounded-2xl p-7 text-center shadow-2xl sm:p-9">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary/15 text-primary">
            <Compass className="h-7 w-7" />
          </div>

          <p className="font-kpi mt-4 text-sm font-extrabold uppercase tracking-widest text-sky-700 dark:text-primary">
            Erro 404
          </p>
          <h1 className="font-display mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Página não encontrada
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            O endereço{' '}
            <code className="font-kpi rounded-md border border-border bg-background/70 px-1.5 py-0.5 text-xs text-foreground">
              {invalidPath}
            </code>{' '}
            não existe ou foi movido. Use um dos atalhos abaixo para continuar navegando com segurança.
          </p>

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => onNavigate(APP_ROUTES.HOME)}
              className="btn-electric inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-sm font-bold"
            >
              <Home className="h-4 w-4" />
              <span>{isAuthenticated ? 'Voltar ao Painel' : 'Voltar ao Início'}</span>
            </button>

            <button
              type="button"
              onClick={handleBack}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border bg-surface/75 px-4 text-sm font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Página anterior</span>
            </button>

            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onNavigate(APP_ROUTES.LOGIN)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-primary/40 bg-primary/12 px-4 text-sm font-bold text-sky-800 transition-colors hover:bg-primary/20 dark:text-primary"
              >
                <LogIn className="h-4 w-4" />
                <span>Fazer Login</span>
              </button>
            )}
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-4 border-t border-border pt-5 text-xs text-muted-foreground">
            <a
              href={APP_ROUTES.PRIVACY}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(APP_ROUTES.PRIVACY);
              }}
              className="font-semibold hover:text-foreground hover:underline"
            >
              Política de Privacidade
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={APP_ROUTES.TERMS}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(APP_ROUTES.TERMS);
              }}
              className="font-semibold hover:text-foreground hover:underline"
            >
              Termos de Uso
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
