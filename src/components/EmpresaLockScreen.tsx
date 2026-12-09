import React from 'react';
import {
  CheckCircle2,
  Clock,
  Droplets,
  LogOut,
  MessageCircle,
  Moon,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { getEmpresaPlanFullLabel } from '../utils/plans';

export function EmpresaLockScreen() {
  const {
    activeEmpresa,
    justRegisteredEmpresa,
    currentUser,
    theme,
    toggleTheme,
    logout,
  } = useLavaFacil();

  const isPending = activeEmpresa?.status === 'aguardando_aprovacao';
  const supportPhoneDigits = '5511999990000';
  const supportMsg = encodeURIComponent(
    `Olá! Preciso de suporte sobre o acesso do lava-jato "${activeEmpresa?.nomeFantasia || ''}" no LavaFácil.`
  );

  return (
    <div className="flex min-h-screen w-full flex-col bg-background luxury-glow-bg text-foreground transition-colors">
      <header className="w-full border-b border-border bg-surface-glass">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between px-4 sm:px-6 md:h-16 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary shadow-[0_0_16px_color-mix(in_oklch,var(--primary)_25%,transparent)]">
              <Droplets className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-foreground">
              LavaFácil
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-border bg-surface/70 text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-accent" />}
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <div className="luxury-card rounded-2xl p-6 shadow-2xl sm:p-8">
          {isPending ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/40 bg-accent/15 text-accent">
                {justRegisteredEmpresa ? (
                  <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                ) : (
                  <Clock className="h-7 w-7" />
                )}
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-xl font-extrabold text-foreground">
                  {justRegisteredEmpresa
                    ? 'Cadastro recebido com sucesso!'
                    : 'Acesso aguardando ativação'}
                </h1>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {justRegisteredEmpresa
                    ? 'Cadastro recebido com sucesso! Seu acesso está aguardando ativação pelo administrador da plataforma. Assim que o pagamento da mensalidade for confirmado, seu painel será liberado.'
                    : 'Seu acesso está aguardando ativação pelo administrador da plataforma. Assim que o pagamento da mensalidade for confirmado, seu painel será liberado.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-400">
                <ShieldAlert className="h-7 w-7" />
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-xl font-extrabold text-foreground">
                  Acesso temporariamente suspenso
                </h1>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Acesso temporariamente suspenso — mensalidade pendente. Entre em contato com o suporte para reativar.
                </p>
              </div>
            </div>
          )}

          {activeEmpresa && (
            <div className="mt-5 divide-y divide-border rounded-xl border border-border bg-background/60 px-4 text-left text-xs">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-muted-foreground">Lava-Jato</span>
                <span className="font-bold text-foreground">
                  {activeEmpresa.nomeFantasia}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-muted-foreground">Plano</span>
                <span className="font-semibold text-primary">
                  {getEmpresaPlanFullLabel(activeEmpresa.plano)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-muted-foreground">Usuário</span>
                <span className="font-semibold text-foreground">
                  {currentUser?.name} ({currentUser?.username})
                </span>
              </div>
            </div>
          )}

          <div className="mt-6 space-y-2.5">
            <a
              href={`https://wa.me/${supportPhoneDigits}?text=${supportMsg}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-luxury-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm"
            >
              <MessageCircle className="h-4.5 w-4.5" />
              <span>Falar com o suporte no WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => {
                void logout();
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface/70 px-4 text-sm font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair da Conta</span>
            </button>
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          LavaFácil · Plataforma SaaS para Lava-Jatos
        </p>
      </div>
    </div>
  );
}
