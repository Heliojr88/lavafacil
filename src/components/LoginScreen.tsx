import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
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
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatPhoneDisplay } from '../data/fipeCatalog';
import { OPERATOR_LEGAL_INFO, buildSupportWhatsAppUrl } from '../data/legalInfo';
import { IS_DEMO_MODE_ENABLED } from '../utils/appConfig';
import { APP_ROUTES } from '../utils/routes';
import { BottomSheet } from './BottomSheet';

interface LoginScreenProps {
  onBackToLanding?: () => void;
  onNavigate?: (path: string) => void;
}

export function LoginScreen({ onBackToLanding, onNavigate }: LoginScreenProps) {
  const {
    state,
    theme,
    toggleTheme,
    login,
    loginWithGoogle,
    verifyPendingSuperAdminEmail,
    resendVerificationEmail,
    requestPasswordReset,
    showToast,
    cloudStatus,
    firebaseConfigured,
    isInitialLoading,
  } = useLavaFacil();

  // Login form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<
    string | null
  >(null);
  const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);

  // Forgot password modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotUser, setForgotUser] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSentEmail, setForgotSentEmail] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');
    setPendingVerificationEmail(null);
    setIsSubmitting(true);
    try {
      const result = await login(identifier, password);
      if (!result.ok) {
        if (result.needsEmailVerification && result.verificationEmail) {
          setPendingVerificationEmail(result.verificationEmail);
        }
        if (result.error) {
          setErrorMsg(result.error);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isGoogleSubmitting || isSubmitting) return;
    setErrorMsg('');
    setPendingVerificationEmail(null);
    setIsGoogleSubmitting(true);
    try {
      const result = await loginWithGoogle();
      if (!result.ok && result.error) {
        setErrorMsg(result.error);
      }
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const handleConfirmEmailVerification = async () => {
    if (isVerifyingEmail) return;
    setErrorMsg('');
    setIsVerifyingEmail(true);
    try {
      const res = await verifyPendingSuperAdminEmail();
      if (res.ok) {
        setPendingVerificationEmail(null);
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setIsVerifyingEmail(false);
    }
  };

  const handleResendVerification = async () => {
    const res = await resendVerificationEmail();
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleQuickFill = (user: string, pass: string, label: string) => {
    setIdentifier(user);
    setPassword(pass);
    setErrorMsg('');
    setPendingVerificationEmail(null);
    showToast(`Dados de ${label} preenchidos. Toque em Entrar!`, 'info');
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotLoading) return;
    if (!forgotUser.trim()) {
      showToast('Informe seu usuário ou e-mail.', 'warning');
      return;
    }
    setForgotError('');
    setForgotLoading(true);
    try {
      const res = await requestPasswordReset(forgotUser);
      if (res.ok && res.sentTo) {
        setForgotSentEmail(res.sentTo);
        setForgotSent(true);
        return;
      }
      if (res.isInternalUsername || !firebaseConfigured) {
        setForgotSentEmail(null);
        setForgotSent(true);
        return;
      }
      if (res.error) {
        setForgotError(res.error);
      }
    } finally {
      setForgotLoading(false);
    }
  };

  const closeForgotModal = () => {
    setForgotOpen(false);
    setForgotUser('');
    setForgotSent(false);
    setForgotError('');
    setForgotSentEmail(null);
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-background luxury-glow-bg text-foreground transition-colors">
      {/* Top Bar */}
      <header className="w-full border-b border-border bg-surface-glass">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-8">
          <div className="flex items-center gap-3">
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface/70 px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-primary" />
                <span>Voltar ao site</span>
              </button>
            )}
            <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-muted-foreground">
              <span
                className={`h-2 w-2 rounded-full ${
                  cloudStatus === 'connected'
                    ? 'bg-emerald-400'
                    : cloudStatus === 'connecting'
                    ? 'bg-primary'
                    : 'bg-accent'
                }`}
              />
              <span className={onBackToLanding ? 'hidden sm:inline' : ''}>
                {cloudStatus === 'connected'
                  ? 'Nuvem Conectada'
                  : cloudStatus === 'connecting'
                  ? 'Conectando...'
                  : 'Modo Local/Offline'}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'light'
                ? 'Mudar para modo escuro'
                : 'Mudar para modo claro'
            }
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface/70 px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-4 w-4" />
                <span className="hidden sm:inline">Escuro</span>
              </>
            ) : (
              <>
                <Sun className="h-4 w-4 text-accent" />
                <span className="hidden sm:inline">Claro</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Container */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        <div
          className={`grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-10 ${
            IS_DEMO_MODE_ENABLED ? '' : 'lg:items-center'
          }`}
        >
          {/* Brand Presentation Column */}
          <div className="text-center lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:pt-2 lg:text-left">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary/15 text-primary shadow-[0_0_24px_color-mix(in_oklch,var(--primary)_28%,transparent)] lg:mx-0">
              <Droplets className="h-7 w-7" />
            </div>
            <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              LavaFácil
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Plataforma de Gestão para Lava-Jatos em tempo real para computador, tablet e celular.
            </p>
            <div className="mt-5 hidden space-y-2.5 border-t border-border pt-5 text-sm text-muted-foreground lg:block">
              <p className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Controle de pátio por placa com alertas ao vivo</span>
              </p>
              <p className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>Comissões da equipe, estoque e taxas de maquininha</span>
              </p>
              <p className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                <span>Relatórios gerenciais completos em PDF</span>
              </p>
            </div>
          </div>

          {/* Auth Card Column (Área de Membros / Login) */}
          <div
            className={`space-y-4 lg:col-span-7 lg:col-start-6 lg:row-start-1 ${
              IS_DEMO_MODE_ENABLED ? 'lg:row-span-2' : ''
            }`}
          >
            {isInitialLoading ? (
              <div className="luxury-card space-y-4 rounded-2xl p-5 shadow-2xl">
                <div className="h-4 w-40 animate-pulse rounded-md bg-background/80" />
                <div className="h-12 w-full animate-pulse rounded-xl bg-background/80" />
                <div className="h-12 w-full animate-pulse rounded-xl bg-background/80" />
                <div className="h-12 w-full animate-pulse rounded-xl bg-primary/20" />
                <p className="text-center text-xs font-medium text-muted-foreground">
                  Sincronizando acessos com a nuvem...
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="luxury-card space-y-4 rounded-2xl p-5 shadow-2xl sm:p-6"
              >
                <div className="border-b border-border pb-3">
                  <h2 className="font-display text-lg font-extrabold text-foreground">
                    Área de Membros
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Entre com seu usuário ou e-mail e senha para acessar o painel.
                  </p>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-3 text-sm font-medium text-rose-200"
                  >
                    <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-400" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-user"
                    className="mb-1.5 block text-sm font-semibold text-foreground"
                  >
                    Usuário ou e-mail
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="login-user"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Digite seu usuário ou e-mail"
                      className="luxury-input min-h-[48px] w-full rounded-xl pr-4 pl-10 text-base"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-semibold text-foreground"
                    >
                      Senha
                    </label>
                    <button
                      type="button"
                      onClick={() => setForgotOpen(true)}
                      className="min-h-[32px] text-xs font-semibold text-primary hover:underline"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Digite sua senha"
                      className="luxury-input min-h-[48px] w-full rounded-xl pr-12 pl-10 text-base"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute top-1/2 right-1 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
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
                  disabled={isSubmitting || isGoogleSubmitting}
                  className="btn-electric flex min-h-[52px] w-full items-center justify-center rounded-xl px-5 text-base disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? 'Entrando...' : 'Entrar no Sistema'}
                </button>

                {pendingVerificationEmail && (
                  <div className="space-y-3 rounded-xl border border-primary/35 bg-primary/10 p-3.5 text-xs text-foreground">
                    <div className="flex items-start gap-2">
                      <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <div>
                        <p className="font-bold">
                          Confirmação pendente em {pendingVerificationEmail}
                        </p>
                        <p className="mt-0.5 text-muted-foreground">
                          Abra sua caixa de entrada e clique no link de verificação enviado para liberar o painel. Ou entre direto pelo Google abaixo.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isVerifyingEmail}
                        onClick={() => void handleConfirmEmailVerification()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-bold text-slate-950 transition-opacity hover:opacity-90 disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isVerifyingEmail ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {isVerifyingEmail
                            ? 'Verificando...'
                            : 'Já confirmei no e-mail — Entrar'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResendVerification()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-foreground hover:border-primary/40"
                      >
                        Reenviar confirmação
                      </button>
                    </div>
                  </div>
                )}

                {firebaseConfigured && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span className="h-px flex-1 bg-border" />
                      <span>ou</span>
                      <span className="h-px flex-1 bg-border" />
                    </div>
                    <button
                      type="button"
                      disabled={isGoogleSubmitting || isSubmitting}
                      onClick={() => void handleGoogleLogin()}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-surface/80 px-4 text-sm font-bold text-foreground transition-colors hover:border-primary/45 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-4.5 w-4.5 shrink-0"
                        aria-hidden="true"
                      >
                        <path
                          fill="#EA4335"
                          d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.5 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                        />
                        <path
                          fill="#4285F4"
                          d="M20.9 10.7H12v3.4h5.1c-.4 1.6-1.9 3.9-5.1 3.9-3.1 0-5.6-2.5-5.6-5.7s2.5-5.7 5.6-5.7c1.8 0 3 .7 3.7 1.4l2.4-2.3C16.5 4.2 14.4 3.3 12 3.3c-4.8 0-8.7 3.9-8.7 8.7s3.9 8.7 8.7 8.7c5 0 8.9-3.5 8.9-8.5 0-.6 0-1.1-.1-1.5z"
                          opacity="0.15"
                        />
                      </svg>
                      <span>
                        {isGoogleSubmitting
                          ? 'Conectando com Google...'
                          : 'Entrar com Google (Super Admin / Conta Google)'}
                      </span>
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>

          {/* Discreet Quick Test Access Card (only rendered when explicitly enabled in dev/test env) */}
          {IS_DEMO_MODE_ENABLED && (
            <div className="luxury-card rounded-2xl p-4 lg:col-span-5 lg:col-start-1 lg:row-start-2">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <KeyRound className="h-3.5 w-3.5 text-primary" />
                  <span>Acesso Rápido para Teste</span>
                </span>
                <span className="text-[11px] text-muted-foreground">
                  1 clique para preencher
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleQuickFill('hjdf1988@gmail.com', '123456', 'Super Admin')
                  }
                  className="luxury-card-hover flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-border bg-background/55 px-3 py-2 text-left"
                >
                  <span className="flex items-center gap-1 text-xs font-bold text-foreground">
                    <Crown className="h-3.5 w-3.5 text-accent" />
                    <span>Super Admin</span>
                  </span>
                  <span className="font-kpi text-[11px] text-muted-foreground">
                    hjdf1988@gmail.com · 123456
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleQuickFill('admin', '123456', 'Modelo A (Pro)')
                  }
                  className="luxury-card-hover flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-border bg-background/55 px-3 py-2 text-left"
                >
                  <span className="flex items-center gap-1 text-xs font-bold text-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    <span>Modelo A (Pro)</span>
                  </span>
                  <span className="font-kpi text-[11px] text-muted-foreground">
                    admin · 123456
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleQuickFill('basico', '123456', 'Modelo Básico')
                  }
                  className="luxury-card-hover flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-border bg-background/55 px-3 py-2 text-left"
                >
                  <span className="flex items-center gap-1 text-xs font-bold text-foreground">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    <span>Modelo Básico</span>
                  </span>
                  <span className="font-kpi text-[11px] text-muted-foreground">
                    basico · 123456
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleQuickFill('joao', '123456', 'Funcionário Modelo A')
                  }
                  className="luxury-card-hover flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-border bg-background/55 px-3 py-2 text-left"
                >
                  <span className="flex items-center gap-1 text-xs font-bold text-foreground">
                    <User className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Lavador Modelo A</span>
                  </span>
                  <span className="font-kpi text-[11px] text-muted-foreground">
                    joao · 123456
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleQuickFill('caixa', '123456', 'Caixa Modelo A')
                  }
                  className="luxury-card-hover flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-border bg-background/55 px-3 py-2 text-left"
                >
                  <span className="flex items-center gap-1 text-xs font-bold text-foreground">
                    <CreditCard className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Caixa Modelo A</span>
                  </span>
                  <span className="font-kpi text-[11px] text-muted-foreground">
                    caixa · 123456
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleQuickFill('adminb', '123456', 'Modelo B Pendente')
                  }
                  className="luxury-card-hover flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-border bg-background/55 px-3 py-2 text-left"
                >
                  <span className="flex items-center gap-1 text-xs font-bold text-foreground">
                    <Clock className="h-3.5 w-3.5 text-accent" />
                    <span>Modelo B (Pendente)</span>
                  </span>
                  <span className="font-kpi text-[11px] text-muted-foreground">
                    adminb · 123456
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="pb-6 text-center text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-2 px-4 sm:flex-row sm:gap-4">
          <span>
            {OPERATOR_LEGAL_INFO.brandPlatform} · {OPERATOR_LEGAL_INFO.nomeFantasia}
          </span>
          <div className="flex items-center gap-3">
            <a
              href={APP_ROUTES.PRIVACY}
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate(APP_ROUTES.PRIVACY);
                }
              }}
              className="hover:text-foreground hover:underline"
            >
              Política de Privacidade
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={APP_ROUTES.TERMS}
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate(APP_ROUTES.TERMS);
                }
              }}
              className="hover:text-foreground hover:underline"
            >
              Termos de Uso
            </a>
          </div>
        </div>
      </footer>

      {/* Forgot Password Modal */}
      <BottomSheet
        open={forgotOpen}
        onClose={closeForgotModal}
        title="Recuperar Senha"
        subtitle="Envie um link de redefinição para seu e-mail ou veja orientações"
      >
        {!forgotSent ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Informe seu e-mail (ex.: Super Admin ou proprietário) para receber o link de redefinição de senha, ou digite seu usuário interno.
            </p>
            {forgotError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2.5 text-xs font-medium text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{forgotError}</span>
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Usuário ou e-mail *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={forgotUser}
                onChange={(e) => {
                  setForgotUser(e.target.value);
                  setForgotError('');
                }}
                placeholder="Ex: hjdf1988@gmail.com ou joao"
                className="luxury-input min-h-[48px] w-full rounded-xl px-4 text-base"
              />
            </div>

            <button
              type="submit"
              disabled={forgotLoading}
              className="btn-electric flex min-h-[50px] w-full items-center justify-center rounded-xl px-4 text-sm disabled:opacity-60"
            >
              {forgotLoading ? 'Enviando...' : 'Recuperar / Redefinir Senha'}
            </button>
          </form>
        ) : forgotSentEmail ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-4 text-foreground">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="space-y-1.5 text-sm">
                <p className="font-bold">Link enviado para {forgotSentEmail}</p>
                <p className="text-muted-foreground">
                  Confira sua caixa de entrada e a pasta de spam para definir uma nova senha e acessar o painel.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeForgotModal}
              className="btn-electric flex min-h-[48px] w-full items-center justify-center rounded-xl text-sm"
            >
              Voltar para o Login
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-4 text-foreground">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="space-y-1.5 text-sm">
                <p className="font-bold">Como recuperar o acesso de "{forgotUser}"</p>
                <p className="text-muted-foreground">
                  <strong className="text-foreground">Funcionários e Caixa:</strong> solicite ao administrador do seu lava-jato que ative a troca obrigatória no menu{' '}
                  <em>Equipe &rarr; Editar &rarr; Redefinir Senha</em>.
                </p>
                <p className="text-muted-foreground">
                  <strong className="text-foreground">Proprietários:</strong> entre em contato com o suporte oficial pelo e-mail{' '}
                  <a
                    href={`mailto:${OPERATOR_LEGAL_INFO.emailOficial}`}
                    className="font-semibold text-sky-700 hover:underline dark:text-primary"
                  >
                    {OPERATOR_LEGAL_INFO.emailOficial}
                  </a>{' '}
                  ou WhatsApp{' '}
                  <a
                    href={buildSupportWhatsAppUrl(
                      `Olá! Preciso recuperar o acesso de proprietário para o usuário "${forgotUser}" no LavaFácil.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    {OPERATOR_LEGAL_INFO.responsavelTelefoneDisplay}
                  </a>
                  {state.shopSettings.phone
                    ? ` (telefone da loja: ${formatPhoneDisplay(state.shopSettings.phone)})`
                    : ''}
                  .
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeForgotModal}
              className="btn-electric flex min-h-[48px] w-full items-center justify-center rounded-xl text-sm"
            >
              Voltar para o Login
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
