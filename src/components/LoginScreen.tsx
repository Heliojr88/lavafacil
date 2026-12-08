import React, { useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Droplets,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatCnpjMask,
  formatPhoneDisplay,
  formatPhoneMask,
} from '../data/fipeCatalog';
import { EmpresaPlan } from '../types/lavafacil';
import { PLAN_LIST } from '../utils/plans';
import { BottomSheet } from './BottomSheet';

type AuthScreenMode = 'login' | 'signup';

export function LoginScreen() {
  const {
    state,
    theme,
    toggleTheme,
    login,
    registerEmpresa,
    showToast,
    cloudStatus,
    isInitialLoading,
  } = useLavaFacil();

  const [mode, setMode] = useState<AuthScreenMode>('login');

  // Login form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Self-signup form
  const [nomeFantasia, setNomeFantasia] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [nomeDono, setNomeDono] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [plano, setPlano] = useState<EmpresaPlan>('patio_organizado');
  const [signupError, setSignupError] = useState('');
  const [isSigningUp, setIsSigningUp] = useState(false);

  // Forgot password modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotUser, setForgotUser] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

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

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSigningUp) return;
    setSignupError('');
    setIsSigningUp(true);
    try {
      const result = await registerEmpresa({
        nomeFantasia,
        cnpj,
        nomeDono,
        email,
        telefone,
        username: signupUsername,
        password: signupPassword,
        plano,
      });
      if (!result.ok && result.error) {
        setSignupError(result.error);
      }
    } finally {
      setIsSigningUp(false);
    }
  };

  const handleQuickFill = (user: string, pass: string, label: string) => {
    setMode('login');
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
    <div className="flex min-h-screen w-full flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between px-4 sm:px-6 md:h-16 lg:px-8">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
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
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-4 w-4" />
                <span className="hidden sm:inline">Escuro</span>
              </>
            ) : (
              <>
                <Sun className="h-4 w-4" />
                <span className="hidden sm:inline">Claro</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Container */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-10">
          {/* Brand Presentation Column */}
          <div className="text-center lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:pt-2 lg:text-left">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-sm lg:mx-0 dark:bg-sky-500 dark:text-slate-950">
              <Droplets className="h-7 w-7" />
            </div>
            <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl dark:text-white">
              LavaFácil
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 sm:text-base dark:text-slate-400">
              Plataforma de Gestão para Lava-Jatos em tempo real para computador, tablet e celular.
            </p>
            <div className="mt-5 hidden space-y-2.5 border-t border-slate-200 pt-5 text-sm text-slate-600 lg:block dark:border-slate-800 dark:text-slate-300">
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Controle de pátio por placa com alertas ao vivo</span>
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Comissões da equipe, estoque e taxas de maquininha</span>
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Relatórios gerenciais completos em PDF</span>
              </p>
            </div>
          </div>

          {/* Auth Card Column (Login / Signup) */}
          <div className="space-y-4 lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:row-span-2">
            {/* Mode Tabs: Entrar / Cadastrar meu Lava-Jato */}
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setSignupError('');
                }}
                className={`min-h-[42px] rounded-lg px-3 text-xs sm:text-sm font-bold transition-colors ${
                  mode === 'login'
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                Entrar no Sistema
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg('');
                }}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs sm:text-sm font-bold transition-colors ${
                  mode === 'signup'
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                <span>Cadastrar Lava-Jato</span>
              </button>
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
          ) : mode === 'login' ? (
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
                    placeholder="Ex: admin, joao ou superadmin"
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

              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg('');
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 text-sm font-bold text-sky-800 transition-colors hover:bg-sky-100 dark:border-sky-900/70 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-950/70"
              >
                <UserPlus className="h-4 w-4" />
                <span>Cadastrar meu Lava-Jato / Criar Conta</span>
              </button>
            </form>
          ) : (
            <form
              onSubmit={handleSignupSubmit}
              className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  Cadastrar meu Lava-Jato
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Crie sua conta de proprietário em menos de 1 minuto.
                </p>
              </div>

              {signupError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs sm:text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>{signupError}</span>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Nome do Lava-Jato (Nome Fantasia) *
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={nomeFantasia}
                    onChange={(e) => setNomeFantasia(e.target.value)}
                    placeholder="Ex: Estética Automotiva Brilho"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-3 pl-10 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    CNPJ (opcional)
                  </label>
                  <input
                    type="text"
                    value={cnpj}
                    onChange={(e) => setCnpj(formatCnpjMask(e.target.value))}
                    placeholder="00.000.000/0001-00"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Telefone / WhatsApp *
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={telefone}
                      onChange={(e) => setTelefone(formatPhoneMask(e.target.value))}
                      placeholder="(11) 99999-9999"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-3 pl-9 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Nome completo do Responsável (Dono) *
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={nomeDono}
                    onChange={(e) => setNomeDono(e.target.value)}
                    placeholder="Ex: Carlos Alberto Souza"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-3 pl-10 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  E-mail *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contato@seulavajato.com.br"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-3 pl-10 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Usuário de acesso *
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={signupUsername}
                    onChange={(e) => setSignupUsername(e.target.value)}
                    placeholder="Ex: carlos"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Senha (mín. 6) *
                  </label>
                  <div className="relative">
                    <input
                      type={showSignupPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="••••••"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-10 pl-3 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword((p) => !p)}
                      aria-label={
                        showSignupPassword ? 'Ocultar senha' : 'Mostrar senha'
                      }
                      className="absolute top-1/2 right-1 flex min-h-[36px] min-w-[36px] -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    >
                      {showSignupPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Plano escolhido *
                </span>
                <div className="grid grid-cols-1 gap-2">
                  {PLAN_LIST.map((opt) => {
                    const selected = plano === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPlano(opt.id)}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          selected
                            ? 'border-sky-600 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-950/40'
                            : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                            {opt.id === 'gestao_total' && (
                              <Crown className="h-3.5 w-3.5 text-amber-500" />
                            )}
                            <span>{opt.title}</span>
                          </span>
                          <span className="font-mono-num text-xs font-extrabold text-sky-700 dark:text-sky-400">
                            {opt.priceLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {opt.shortDesc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSigningUp}
                className="flex min-h-[50px] w-full items-center justify-center rounded-xl bg-sky-600 px-5 text-sm font-bold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                {isSigningUp
                  ? 'Criando cadastro...'
                  : 'Concluir Cadastro do Lava-Jato'}
              </button>
            </form>
          )}

          </div>

          {/* Discreet Quick Test Access Card */}
          <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 lg:col-span-5 lg:col-start-1 lg:row-start-2 dark:border-slate-800 dark:bg-slate-900/80">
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
                onClick={() =>
                  handleQuickFill('superadmin', '123456', 'Super Admin')
                }
                className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-sky-500 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-sky-400"
              >
                <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                  <Crown className="h-3.5 w-3.5 text-amber-500" />
                  <span>Super Admin</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  superadmin · 123456
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickFill('admin', '123456', 'Modelo A (Pro)')
                }
                className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-sky-500 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-sky-400"
              >
                <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Modelo A (Pro)</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  admin · 123456
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickFill('basico', '123456', 'Modelo Básico')
                }
                className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-sky-500 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-sky-400"
              >
                <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                  <Building2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Modelo Básico</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  basico · 123456
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickFill('joao', '123456', 'Funcionário Modelo A')
                }
                className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-sky-500 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-sky-400"
              >
                <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                  <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Lavador Modelo A</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  joao · 123456
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickFill('caixa', '123456', 'Caixa Modelo A')
                }
                className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-emerald-500 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-emerald-400"
              >
                <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                  <CreditCard className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Caixa Modelo A</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  caixa · 123456
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickFill('adminb', '123456', 'Modelo B Pendente')
                }
                className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-amber-500 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-amber-400"
              >
                <span className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                  <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Modelo B (Pendente)</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  adminb · 123456
                </span>
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer className="pb-5 text-center text-xs text-slate-400 dark:text-slate-500">
        LavaFácil · Plataforma SaaS Multi-Empresa
      </footer>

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
              Informe seu usuário ou e-mail cadastrado para registrar a solicitação de nova senha.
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
                placeholder="Ex: joao ou carlos"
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
                  Se você for funcionário, peça ao administrador do seu lava-jato para verificar seu acesso.
                  {state.shopSettings.phone
                    ? ` Contato cadastrado: ${formatPhoneDisplay(state.shopSettings.phone)}.`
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
