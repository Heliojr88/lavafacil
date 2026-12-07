import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Droplets,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Monitor,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatPhoneDisplay } from '../data/fipeCatalog';
import { BottomSheet } from './BottomSheet';

export function LoginScreen() {
  const {
    state,
    theme,
    toggleTheme,
    desktopView,
    toggleDesktopView,
    login,
    showToast,
    cloudStatus,
    isInitialLoading,
  } = useLavaFacil();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotUser, setForgotUser] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const isWide = desktopView === 'wide';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const result = await login(identifier, password);
      if (!result.ok && result.error) {
        setErrorMsg(result.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickFill = (user: string, pass: string, label: string) => {
    setIdentifier(user);
    setPassword(pass);
    setErrorMsg('');
    showToast(`Dados de ${label} preenchidos. Toque em Entrar!`, 'info');
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotUser.trim()) {
      showToast('Informe seu usuário ou e-mail.', 'warning');
      return;
    }
    setForgotSent(true);
  };

  const closeForgotModal = () => {
    setForgotOpen(false);
    setForgotUser('');
    setForgotSent(false);
  };

  return (
    <div className="min-h-screen bg-slate-200 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop top control strip */}
      <div className="hidden md:flex items-center justify-between mx-auto max-w-[430px] pt-4 pb-2 px-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
          <span
            className={`h-2 w-2 rounded-full ${
              cloudStatus === 'connected'
                ? 'bg-emerald-500'
                : cloudStatus === 'connecting'
                ? 'bg-sky-500 animate-pulse'
                : 'bg-amber-500'
            }`}
          />
          <span>
            {cloudStatus === 'connected'
              ? 'Nuvem Conectada'
              : cloudStatus === 'connecting'
              ? 'Conectando...'
              : 'Modo Local/Offline'}
          </span>
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Escuro</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span>Claro</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={toggleDesktopView}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isWide ? (
              <>
                <Smartphone className="h-3.5 w-3.5" />
                <span>Modo celular</span>
              </>
            ) : (
              <>
                <Monitor className="h-3.5 w-3.5" />
                <span>Tela ampla</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main container */}
      <div
        className={
          isWide
            ? 'mx-auto flex min-h-[calc(100vh-56px)] max-w-md flex-col justify-center px-4 py-8'
            : 'mx-auto flex min-h-screen w-full flex-col justify-between bg-slate-50 px-5 py-6 dark:bg-slate-950 md:min-h-[780px] md:max-w-[430px] md:rounded-[34px] md:border-[6px] md:border-slate-800 md:shadow-2xl dark:md:border-slate-700'
        }
      >
        {/* Mobile header theme switch */}
        <div className="flex items-center justify-between md:hidden">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span
              className={`h-2 w-2 rounded-full ${
                cloudStatus === 'connected'
                  ? 'bg-emerald-500'
                  : cloudStatus === 'connecting'
                  ? 'bg-sky-500 animate-pulse'
                  : 'bg-amber-500'
              }`}
            />
            <span>
              {cloudStatus === 'connected'
                ? 'Nuvem Conectada'
                : cloudStatus === 'connecting'
                ? 'Conectando...'
                : 'Modo Local/Offline'}
            </span>
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'light'
                ? 'Mudar para modo escuro'
                : 'Mudar para modo claro'
            }
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            {theme === 'light' ? (
              <Moon className="h-4.5 w-4.5" />
            ) : (
              <Sun className="h-4.5 w-4.5" />
            )}
          </button>
        </div>

        {/* Center login card */}
        <div className="my-auto w-full space-y-5 py-4">
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-sm dark:bg-sky-500 dark:text-slate-950">
              <Droplets className="h-7 w-7" />
            </div>
            <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              LavaFácil
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {state.shopSettings.name} · Entre com seu acesso
            </p>
          </div>

          {isInitialLoading ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="h-4 w-40 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
              <div className="h-12 w-full animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-12 w-full animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-12 w-full animate-pulse rounded-xl bg-sky-200 dark:bg-sky-900/50" />
              <p className="text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                Sincronizando acessos com a nuvem...
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="login-user"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Usuário
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-user"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Ex: admin ou joao"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-4 pl-10 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-sky-400"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  Senha
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="min-h-[32px] text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400"
                >
                  Esqueci minha senha
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-12 pl-10 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute top-1/2 right-1 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-4.5 w-4.5" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-sky-600 px-5 text-base font-bold text-white transition-colors hover:bg-sky-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {isSubmitting ? 'Entrando...' : 'Entrar no Sistema'}
            </button>

            <p className="pt-1 text-center text-xs text-slate-500 dark:text-slate-400">
              Sistema interno fechado · Novos acessos são criados pelo administrador.
            </p>
          </form>
          )}

          {/* Discreet Quick Test Access Card */}
          <div className="rounded-2xl border border-slate-200 bg-white/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                <KeyRound className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>Acesso Rápido para Teste</span>
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                1 clique para preencher
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickFill('admin', '123456', 'Admin')}
                className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-sky-500 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-sky-400"
              >
                <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Admin</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  admin · 123456
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickFill('joao', '123456', 'Funcionário')}
                className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-sky-500 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-sky-400"
              >
                <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                  <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Funcionário</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  joao · 123456
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="pt-2 text-center text-xs text-slate-400 dark:text-slate-500">
          LavaFácil · Gestão de Pátio
        </div>
      </div>

      {/* Forgot Password Modal */}
      <BottomSheet
        open={forgotOpen}
        onClose={closeForgotModal}
        title="Recuperar Senha"
        subtitle="Solicite a redefinição do seu acesso"
      >
        {!forgotSent ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Informe seu usuário ou e-mail cadastrado para enviar um pedido de nova senha ao administrador do lava-jato.
            </p>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Usuário ou e-mail *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={forgotUser}
                onChange={(e) => setForgotUser(e.target.value)}
                placeholder="Ex: joao ou joao@lavafacil.com.br"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <button
              type="submit"
              className="flex min-h-[50px] w-full items-center justify-center rounded-xl bg-sky-600 px-4 text-sm font-bold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
            >
              Solicitar Redefinição
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="text-sm">
                <p className="font-bold">Solicitação registrada para "{forgotUser}"</p>
                <p className="mt-1">
                  Se for funcionário, peça ao administrador ({state.adminProfile.name}) para definir uma nova senha na aba Equipe ou Configurações.
                  {state.shopSettings.phone
                    ? ` Contato do lava-jato: ${formatPhoneDisplay(state.shopSettings.phone)}.`
                    : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeForgotModal}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white dark:bg-slate-100 dark:text-slate-950"
            >
              Voltar para o Login
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
