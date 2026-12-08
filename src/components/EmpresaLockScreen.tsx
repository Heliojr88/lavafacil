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
    <div className="flex min-h-screen w-full flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <header className="w-full border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between px-4 sm:px-6 md:h-16 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950">
              <Droplets className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              LavaFácil
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          {isPending ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-400">
                {justRegisteredEmpresa ? (
                  <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Clock className="h-7 w-7" />
                )}
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  {justRegisteredEmpresa
                    ? 'Cadastro recebido com sucesso!'
                    : 'Acesso aguardando ativação'}
                </h1>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {justRegisteredEmpresa
                    ? 'Cadastro recebido com sucesso! Seu acesso está aguardando ativação pelo administrador da plataforma. Assim que o pagamento da mensalidade for confirmado, seu painel será liberado.'
                    : 'Seu acesso está aguardando ativação pelo administrador da plataforma. Assim que o pagamento da mensalidade for confirmado, seu painel será liberado.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-400">
                <ShieldAlert className="h-7 w-7" />
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Acesso temporariamente suspenso
                </h1>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Acesso temporariamente suspenso — mensalidade pendente. Entre em contato com o suporte para reativar.
                </p>
              </div>
            </div>
          )}

          {activeEmpresa && (
            <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 px-4 text-left text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Lava-Jato</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {activeEmpresa.nomeFantasia}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Plano</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {getEmpresaPlanFullLabel(activeEmpresa.plano)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">Usuário</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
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
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-sm font-bold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
            >
              <MessageCircle className="h-4.5 w-4.5" />
              <span>Falar com o suporte no WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => {
                void logout();
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair da Conta</span>
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400 dark:text-slate-500">
          LavaFácil · Plataforma SaaS para Lava-Jatos
        </p>
      </div>
    </div>
  );
}
