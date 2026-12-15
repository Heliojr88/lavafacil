import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Droplets,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';

export function ForcePasswordChangeScreen() {
  const {
    currentUser,
    activeEmpresa,
    isRecepcionista,
    hasSessionInitialPassword,
    theme,
    toggleTheme,
    completeMandatoryPasswordChange,
    logout,
  } = useLavaFacil();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasMinLength = newPassword.trim().length >= 6;
  const matchesConfirm =
    newPassword.length > 0 && newPassword === confirmPassword;
  const differsFromTypedCurrent = hasSessionInitialPassword
    ? true
    : !currentPassword || newPassword !== currentPassword;

  const roleLabel =
    currentUser?.role === 'super_admin'
      ? 'Super Admin'
      : currentUser?.role === 'admin'
      ? 'Administrador'
      : currentUser?.role === 'caixa'
      ? 'Caixa'
      : isRecepcionista
      ? 'Recepcionista'
      : 'Funcionário';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');

    if (!hasSessionInitialPassword && !currentPassword) {
      setErrorMsg(
        'Informe a senha provisória atual fornecida pelo administrador.'
      );
      return;
    }
    if (!hasMinLength) {
      setErrorMsg('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (!hasSessionInitialPassword && newPassword === currentPassword) {
      setErrorMsg('A nova senha não pode ser igual à senha inicial.');
      return;
    }
    if (!matchesConfirm) {
      setErrorMsg('A confirmação de senha não confere.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await completeMandatoryPasswordChange({
        currentPassword: hasSessionInitialPassword ? undefined : currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="luxury-glow-bg flex min-h-screen w-full flex-col bg-background text-foreground transition-colors">
      {/* Header */}
      <header className="bg-surface-glass w-full border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary">
              <Droplets className="h-4.5 w-4.5" />
            </div>
            <div className="leading-tight">
              <span className="font-display block text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                LavaFácil
              </span>
              <span className="text-[11px] font-semibold text-muted-foreground">
                Segurança de Primeiro Acesso
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'light'
                  ? 'Mudar para modo escuro'
                  : 'Mudar para modo claro'
              }
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-border bg-surface/75 text-foreground transition-colors hover:border-primary/40"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4 text-accent" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                void logout();
              }}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-border bg-surface/75 px-3 text-xs font-bold text-foreground transition-colors hover:border-rose-500/40 hover:bg-rose-500/12 hover:text-rose-700 dark:hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <div className="luxury-card rounded-2xl p-6 shadow-2xl sm:p-7">
          <div className="flex items-start gap-3.5 border-b border-border pb-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/40 bg-accent/15 text-amber-800 dark:text-accent">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Troca obrigatória de senha
              </p>
              <h1 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                Definir Nova Senha
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Olá, <strong className="text-foreground">{currentUser?.name}</strong> (
                {roleLabel}
                {activeEmpresa ? ` · ${activeEmpresa.nomeFantasia}` : ''}). Para
                liberar o acesso ao sistema, substitua a senha provisória inicial
                por uma senha pessoal.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/12 px-3.5 py-3 text-sm font-medium text-rose-700 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-rose-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            {!hasSessionInitialPassword && (
              <div>
                <label
                  htmlFor="force-current-pass"
                  className="mb-1.5 block text-sm font-semibold text-foreground"
                >
                  Senha provisória atual *
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="force-current-pass"
                    type={showCurrent ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Digite a senha inicial cadastrada"
                    className="luxury-input min-h-[48px] w-full rounded-xl pr-11 pl-10 text-base"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    aria-label={showCurrent ? 'Ocultar senha' : 'Ver senha'}
                    className="absolute top-1/2 right-2 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {showCurrent ? (
                      <EyeOff className="h-4.5 w-4.5" />
                    ) : (
                      <Eye className="h-4.5 w-4.5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="force-new-pass"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                Nova senha *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="force-new-pass"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  autoFocus={hasSessionInitialPassword}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo de 6 caracteres"
                  className="luxury-input min-h-[48px] w-full rounded-xl pr-11 pl-10 text-base"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Ocultar senha' : 'Ver senha'}
                  className="absolute top-1/2 right-2 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showNew ? (
                    <EyeOff className="h-4.5 w-4.5" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="force-confirm-pass"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                Confirmar nova senha *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="force-confirm-pass"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="luxury-input min-h-[48px] w-full rounded-xl pr-11 pl-10 text-base"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Ocultar senha' : 'Ver senha'}
                  className="absolute top-1/2 right-2 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showConfirm ? (
                    <EyeOff className="h-4.5 w-4.5" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-border bg-background/60 p-3.5 text-xs">
              <p className="font-bold text-foreground">Requisitos de segurança</p>
              <p
                className={`flex items-center gap-2 ${
                  hasMinLength
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-muted-foreground'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Pelo menos 6 caracteres</span>
              </p>
              <p
                className={`flex items-center gap-2 ${
                  differsFromTypedCurrent
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Diferente da senha provisória inicial</span>
              </p>
              <p
                className={`flex items-center gap-2 ${
                  matchesConfirm
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-muted-foreground'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Confirmação idêntica à nova senha</span>
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-electric flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-bold disabled:cursor-not-allowed disabled:opacity-60"
            >
              <KeyRound className="h-4.5 w-4.5" />
              <span>
                {isSubmitting
                  ? 'Salvando nova senha...'
                  : 'Definir Nova Senha e Entrar'}
              </span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
