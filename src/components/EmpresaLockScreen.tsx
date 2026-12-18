import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Droplets,
  ExternalLink,
  Layers,
  Loader2,
  LogOut,
  MessageCircle,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { OPERATOR_LEGAL_INFO, buildSupportWhatsAppUrl } from '../data/legalInfo';
import {
  createMercadoPagoCheckout,
  CreateMercadoPagoCheckoutResponse,
  fetchMercadoPagoStatus,
  verifyMercadoPagoPayment,
} from '../services/mercadopagoClient';
import { BillingCycle, PlanTierId } from '../types/lavafacil';
import {
  TIER_CATALOG,
  TIER_LIST,
  getEmpresaPlanFullLabel,
  getTierNumericPrice,
  isEmpresaExpired,
  resolveEmpresaBillingCycle,
  resolveEmpresaPlanTier,
  tierToBaseEmpresaPlan,
} from '../utils/plans';
import { APP_ROUTES } from '../utils/routes';
import { BottomSheet } from './BottomSheet';
import { PlansShowcase } from './PlansShowcase';

function formatDueDateBR(ymd?: string): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd.trim())) return '';
  const [y, m, d] = ymd.trim().split('-');
  return `${d}/${m}/${y}`;
}

interface EmpresaLockScreenProps {
  onNavigate?: (path: string) => void;
}

export function EmpresaLockScreen({ onNavigate }: EmpresaLockScreenProps) {
  const {
    state,
    activeEmpresa,
    justRegisteredEmpresa,
    currentUser,
    theme,
    toggleTheme,
    showToast,
    firebaseConfigured,
    logout,
  } = useLavaFacil();

  const [selectedTier, setSelectedTier] = useState<PlanTierId>(() =>
    resolveEmpresaPlanTier(activeEmpresa, state.shopSettings)
  );
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(() =>
    resolveEmpresaBillingCycle(activeEmpresa, state.shopSettings)
  );
  const [compareOpen, setCompareOpen] = useState(false);
  const [mpAvailable, setMpAvailable] = useState<boolean | null>(null);
  const [mpSandbox, setMpSandbox] = useState(true);
  const [creatingCheckout, setCreatingCheckout] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [checkoutData, setCheckoutData] =
    useState<CreateMercadoPagoCheckoutResponse | null>(null);
  const [checkoutError, setCheckoutError] = useState('');

  useEffect(() => {
    if (activeEmpresa) {
      setSelectedTier(resolveEmpresaPlanTier(activeEmpresa, state.shopSettings));
      setSelectedCycle(
        resolveEmpresaBillingCycle(activeEmpresa, state.shopSettings)
      );
    }
  }, [activeEmpresa, state.shopSettings]);

  useEffect(() => {
    let active = true;
    void fetchMercadoPagoStatus()
      .then((status) => {
        if (!active) return;
        setMpAvailable(status.configured);
        setMpSandbox(status.sandbox);
      })
      .catch(() => {
        if (active) setMpAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const isPending = activeEmpresa?.status === 'aguardando_aprovacao';
  const isExpired =
    !isPending &&
    activeEmpresa?.status === 'ativo' &&
    Boolean(activeEmpresa?.ativo) &&
    isEmpresaExpired(activeEmpresa);
  const rawDueDate =
    activeEmpresa?.assinaturaProximoVencimento || activeEmpresa?.dueDate;
  const dueDateLabel = formatDueDateBR(rawDueDate);
  const canPayOnline =
    currentUser?.role === 'admin' &&
    Boolean(activeEmpresa?.id) &&
    firebaseConfigured;

  const supportWhatsappUrl = buildSupportWhatsAppUrl(
    `Olá! Preciso de suporte sobre o acesso do lava-jato "${
      activeEmpresa?.nomeFantasia || ''
    }" no LavaFácil (Plano ${TIER_CATALOG[selectedTier].title} ${
      selectedCycle === 'anual' ? 'Anual' : 'Mensal'
    }).`
  );

  const selectedPrice = getTierNumericPrice(selectedTier, selectedCycle);

  const handleCreateCheckout = async () => {
    if (!activeEmpresa?.id || creatingCheckout) return;
    setCheckoutError('');
    setCreatingCheckout(true);
    try {
      const res = await createMercadoPagoCheckout({
        empresaId: activeEmpresa.id,
        planId: tierToBaseEmpresaPlan(selectedTier),
        planTier: selectedTier,
        billingCycle: selectedCycle,
      });
      setCheckoutData(res);
      showToast('Link de pagamento Mercado Pago gerado!');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o pagamento no Mercado Pago.';
      setCheckoutError(msg);
      showToast(msg, 'warning');
    } finally {
      setCreatingCheckout(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!activeEmpresa?.id || verifyingPayment) return;
    setCheckoutError('');
    setVerifyingPayment(true);
    try {
      const res = await verifyMercadoPagoPayment({
        empresaId: activeEmpresa.id,
      });
      if (res.status === 'approved') {
        showToast(res.message || 'Pagamento confirmado! Acesso liberado.');
      } else {
        setCheckoutError(res.message);
        showToast(res.message, 'info');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao consultar confirmação de pagamento.';
      setCheckoutError(msg);
      showToast(msg, 'warning');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const currentCheckoutMatches =
    Boolean(checkoutData) &&
    (checkoutData?.planTier || 'basico') === selectedTier &&
    (checkoutData?.billingCycle || 'mensal') === selectedCycle;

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
            aria-label={
              theme === 'light'
                ? 'Mudar para modo escuro'
                : 'Mudar para modo claro'
            }
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-surface/70 text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4 text-accent" />
            )}
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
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
                    ? 'Cadastro recebido com sucesso! Conclua o pagamento pelo Mercado Pago ou fale com nossa equipe para liberar seu painel.'
                    : 'Seu acesso está aguardando confirmação da assinatura. Assim que o pagamento for aprovado, seu painel é liberado automaticamente.'}
                </p>
              </div>
            </div>
          ) : isExpired ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-accent">
                <Clock className="h-7 w-7" />
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-xl font-extrabold text-foreground">
                  Assinatura vencida — acesso suspenso
                </h1>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  O plano do seu lava-jato venceu
                  {dueDateLabel ? ` em ${dueDateLabel}` : ''}. Renove no ciclo Mensal ou Anual (2 meses grátis) via Pix, Boleto ou Cartão para liberar o sistema imediatamente.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-500 dark:text-rose-400">
                <ShieldAlert className="h-7 w-7" />
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-xl font-extrabold text-foreground">
                  Acesso temporariamente suspenso
                </h1>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Acesso temporariamente suspenso — assinatura pendente. Regularize pelo Mercado Pago ou entre em contato com o suporte para reativar.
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
                <span className="text-muted-foreground">Plano atual</span>
                <span className="font-semibold text-sky-700 dark:text-primary">
                  {getEmpresaPlanFullLabel(
                    activeEmpresa.plano,
                    activeEmpresa,
                    state.shopSettings
                  )}
                </span>
              </div>
              {dueDateLabel && (
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-muted-foreground">Vencimento</span>
                  <span
                    className={`font-kpi tabular-nums font-bold ${
                      isExpired
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-foreground'
                    }`}
                  >
                    {dueDateLabel}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-muted-foreground">Usuário</span>
                <span className="font-semibold text-foreground">
                  {currentUser?.name} ({currentUser?.username})
                </span>
              </div>
            </div>
          )}

          {/* Checkout Pro Mercado Pago para Administrador da loja */}
          {canPayOnline ? (
            <div className="mt-5 space-y-3.5 rounded-2xl border border-primary/30 bg-primary/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-primary">
                  <CreditCard className="h-4 w-4" />
                  <span>Pagamento Automático · Mercado Pago</span>
                </div>
                <div className="flex items-center gap-2">
                  {mpAvailable && mpSandbox && (
                    <span className="rounded-md border border-accent/40 bg-accent/15 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800 dark:text-accent">
                      Sandbox
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setCompareOpen(true)}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-[11px] font-bold text-foreground hover:border-primary/40"
                  >
                    <Layers className="h-3 w-3 text-primary" />
                    <span>Compare os planos</span>
                  </button>
                </div>
              </div>

              {/* Alternância Mensal x Anual */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Ciclo da assinatura"
                  className="inline-flex rounded-xl border border-border bg-surface p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCycle('mensal');
                      setCheckoutData(null);
                      setCheckoutError('');
                    }}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                      selectedCycle === 'mensal'
                        ? 'bg-primary text-slate-950'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Mensal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCycle('anual');
                      setCheckoutData(null);
                      setCheckoutError('');
                    }}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                      selectedCycle === 'anual'
                        ? 'bg-accent text-slate-950'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Anual (2 meses grátis)
                  </button>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {selectedCycle === 'anual'
                    ? 'Pague 10 meses e use 12'
                    : 'Renovação de 30 dias'}
                </span>
              </div>

              {/* 3 Planos */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {TIER_LIST.map((tierOpt) => {
                  const isSelected = selectedTier === tierOpt.id;
                  const priceMain =
                    selectedCycle === 'anual'
                      ? tierOpt.annualPriceLabel
                      : tierOpt.monthlyPriceLabel;
                  return (
                    <button
                      key={tierOpt.id}
                      type="button"
                      onClick={() => {
                        setSelectedTier(tierOpt.id);
                        setCheckoutData(null);
                        setCheckoutError('');
                      }}
                      className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                        isSelected
                          ? tierOpt.recommended
                            ? 'border-accent bg-accent/15 shadow-sm'
                            : 'border-primary bg-primary/15 shadow-sm'
                          : 'border-border bg-surface/70 hover:border-primary/40'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="flex items-center gap-1 text-xs font-extrabold text-foreground">
                            {tierOpt.recommended && (
                              <Crown className="h-3.5 w-3.5 text-accent" />
                            )}
                            <span>{tierOpt.title}</span>
                          </span>
                          {tierOpt.recommended && (
                            <span className="rounded bg-accent px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
                              Recomendado
                            </span>
                          )}
                        </div>
                        <p className="font-kpi tabular-nums mt-1.5 text-sm font-extrabold text-sky-700 dark:text-primary">
                          {priceMain}
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {selectedCycle === 'anual' ? '/ano' : '/mês'}
                          </span>
                        </p>
                      </div>
                      <span className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                        {tierOpt.userLimitLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {mpAvailable === false ? (
                <p className="rounded-xl border border-border bg-surface/70 px-3 py-2 text-xs text-muted-foreground">
                  O checkout online do Mercado Pago ainda não foi habilitado neste servidor. Utilize o botão de WhatsApp abaixo para ativação rápida.
                </p>
              ) : (
                <div className="space-y-2">
                  {!currentCheckoutMatches ? (
                    <button
                      type="button"
                      disabled={creatingCheckout}
                      onClick={() => {
                        void handleCreateCheckout();
                      }}
                      className="btn-electric flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold disabled:opacity-60"
                    >
                      {creatingCheckout ? (
                        <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      ) : (
                        <CreditCard className="h-4.5 w-4.5" />
                      )}
                      <span>
                        {creatingCheckout
                          ? 'Gerando Checkout...'
                          : `Pagar ${TIER_CATALOG[selectedTier].title} — R$ ${selectedPrice
                              .toFixed(2)
                              .replace('.', ',')}`}
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                      <p className="text-xs font-semibold text-foreground">
                        Checkout pronto para{' '}
                        <strong>{checkoutData?.planTitle}</strong> (
                        {checkoutData?.amount.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                        ):
                      </p>
                      <a
                        href={checkoutData?.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                      >
                        <ExternalLink className="h-4 w-4" />
                        <span>Abrir Checkout Pro do Mercado Pago</span>
                      </a>
                      <button
                        type="button"
                        disabled={verifyingPayment}
                        onClick={() => {
                          void handleVerifyPayment();
                        }}
                        className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-xs font-bold text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
                      >
                        {verifyingPayment ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {verifyingPayment
                            ? 'Verificando no Mercado Pago...'
                            : 'Já efetuei o pagamento · Verificar agora'}
                        </span>
                      </button>
                    </div>
                  )}

                  {!currentCheckoutMatches && (
                    <button
                      type="button"
                      disabled={verifyingPayment}
                      onClick={() => {
                        void handleVerifyPayment();
                      }}
                      className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface/70 px-3 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-60"
                    >
                      {verifyingPayment ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      <span>
                        Já paguei pelo Mercado Pago · Conferir liberação
                      </span>
                    </button>
                  )}
                </div>
              )}

              {checkoutError && (
                <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  {checkoutError}
                </p>
              )}
            </div>
          ) : (
            currentUser &&
            currentUser.role !== 'admin' && (
              <p className="mt-5 rounded-xl border border-border bg-background/60 px-4 py-3 text-center text-xs text-muted-foreground">
                Solicite ao administrador do lava-jato para realizar a renovação da assinatura ou entre em contato com o suporte.
              </p>
            )
          )}

          <div className="mt-5 space-y-2.5">
            <a
              href={supportWhatsappUrl}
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

        <div className="mt-4 flex flex-col items-center justify-center gap-1.5 text-center text-xs text-muted-foreground sm:flex-row sm:gap-3">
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
      </div>

      <BottomSheet
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        title="Compare os 3 planos LavaFácil"
        subtitle="Escolha um plano e feche para gerar o pagamento"
        maxWidthClass="sm:max-w-5xl"
      >
        <PlansShowcase
          mode="landing"
          billingCycle={selectedCycle}
          onBillingCycleChange={(c) => {
            setSelectedCycle(c);
            setCheckoutData(null);
          }}
          selectedTier={selectedTier}
          onSelectTier={(tier, cycle) => {
            setSelectedTier(tier);
            setSelectedCycle(cycle);
            setCheckoutData(null);
            setCompareOpen(false);
          }}
          showComparisonTable
          compact
        />
      </BottomSheet>
    </div>
  );
}
