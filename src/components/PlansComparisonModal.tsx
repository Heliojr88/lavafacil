import React, { useEffect, useState } from 'react';
import {
  Clock,
  CreditCard,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  createMercadoPagoCheckout,
  CreateMercadoPagoCheckoutResponse,
  fetchMercadoPagoStatus,
  verifyMercadoPagoPayment,
} from '../services/mercadopagoClient';
import { BillingCycle, PlanTierId } from '../types/lavafacil';
import {
  buildUpgradeWhatsAppUrl,
  getTierNumericPrice,
  getTierPriceLabel,
  TIER_CATALOG,
  tierToBaseEmpresaPlan,
} from '../utils/plans';
import { BottomSheet } from './BottomSheet';
import { PlansShowcase } from './PlansShowcase';

interface PlansComparisonModalProps {
  open: boolean;
  onClose: () => void;
  initialTier?: PlanTierId;
  highlightFeature?: string;
}

export function PlansComparisonModal({
  open,
  onClose,
  initialTier,
  highlightFeature,
}: PlansComparisonModalProps) {
  const {
    activeEmpresa,
    currentUser,
    currentPlanTier,
    currentBillingCycle,
    planCapabilities,
    trialInfo,
    activeUsersCount,
    firebaseConfigured,
    showToast,
  } = useLavaFacil();

  const [cycle, setCycle] = useState<BillingCycle>(currentBillingCycle);
  const [selectedTier, setSelectedTier] = useState<PlanTierId>(
    initialTier || currentPlanTier
  );
  const [mpConfigured, setMpConfigured] = useState<boolean | null>(null);
  const [mpSandbox, setMpSandbox] = useState(true);
  const [creating, setCreating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [checkout, setCheckout] =
    useState<CreateMercadoPagoCheckoutResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setCycle(currentBillingCycle);
    setSelectedTier(initialTier || currentPlanTier);
    setCheckout(null);
    setErrorMsg('');
  }, [open, initialTier, currentPlanTier, currentBillingCycle]);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    void fetchMercadoPagoStatus()
      .then((res) => {
        if (!mounted) return;
        setMpConfigured(res.configured);
        setMpSandbox(res.sandbox);
      })
      .catch(() => {
        if (mounted) setMpConfigured(false);
      });
    return () => {
      mounted = false;
    };
  }, [open]);

  const isAdmin = currentUser?.role === 'admin';
  const canCheckout =
    isAdmin && Boolean(activeEmpresa?.id) && firebaseConfigured;

  const selectedMeta = TIER_CATALOG[selectedTier];
  const selectedPrice = getTierNumericPrice(selectedTier, cycle);
  const selectedPriceLabel = getTierPriceLabel(selectedTier, cycle);

  const whatsappUrl = buildUpgradeWhatsAppUrl({
    empresaName: activeEmpresa?.nomeFantasia,
    userName: currentUser?.name,
    featureName: highlightFeature,
    targetTier: selectedTier,
    billingCycle: cycle,
  });

  const handleSelectTier = (tier: PlanTierId, chosenCycle: BillingCycle) => {
    setSelectedTier(tier);
    setCycle(chosenCycle);
    setCheckout(null);
    setErrorMsg('');
  };

  const handleStartCheckout = async () => {
    if (!activeEmpresa?.id || creating) return;
    setErrorMsg('');
    setCreating(true);
    try {
      const res = await createMercadoPagoCheckout({
        empresaId: activeEmpresa.id,
        planId: tierToBaseEmpresaPlan(selectedTier),
        planTier: selectedTier,
        billingCycle: cycle,
      });
      setCheckout(res);
      showToast(
        `Checkout ${selectedMeta.title} (${cycle === 'anual' ? 'Anual' : 'Mensal'}) pronto!`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o link de pagamento agora.';
      setErrorMsg(msg);
      showToast(msg, 'warning');
    } finally {
      setCreating(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!activeEmpresa?.id || verifying) return;
    setErrorMsg('');
    setVerifying(true);
    try {
      const res = await verifyMercadoPagoPayment({
        empresaId: activeEmpresa.id,
      });
      if (res.status === 'approved') {
        showToast('Assinatura atualizada com sucesso!');
        onClose();
      } else {
        setErrorMsg(res.message);
        showToast(res.message, 'info');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível verificar o pagamento no momento.';
      setErrorMsg(msg);
      showToast(msg, 'warning');
    } finally {
      setVerifying(false);
    }
  };

  const subtitle = highlightFeature
    ? `Comparativo completo · Recurso destacado: ${highlightFeature}`
    : 'Compare Básico, Intermediário e Completo, alterne entre Mensal e Anual (2 meses grátis) e faça upgrade sem perder dados.';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Planos e Comparativo LavaFácil"
      subtitle={subtitle}
      maxWidthClass="sm:max-w-5xl"
    >
      <div className="space-y-6">
        {/* Resumo do plano atual da loja */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-background/60 p-3.5 sm:grid-cols-3">
          <div>
            <span className="text-[11px] font-semibold text-muted-foreground">
              Plano atual da loja
            </span>
            <p className="font-display mt-0.5 text-sm font-extrabold text-foreground">
              {TIER_CATALOG[currentPlanTier].title} ·{' '}
              {currentBillingCycle === 'anual' ? 'Anual' : 'Mensal'}
            </p>
          </div>

          <div>
            <span className="text-[11px] font-semibold text-muted-foreground">
              Usuários ativos na equipe
            </span>
            <p className="font-kpi tabular-nums mt-0.5 flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Users className="h-3.5 w-3.5 text-primary" />
              <span>
                {activeUsersCount} de{' '}
                {planCapabilities.maxActiveUsers ?? 'Ilimitado'}
              </span>
            </p>
          </div>

          <div>
            <span className="text-[11px] font-semibold text-muted-foreground">
              Status de acesso
            </span>
            {trialInfo.isTrial ? (
              <p className="font-kpi tabular-nums mt-0.5 flex items-center gap-1.5 text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                <Clock className="h-3.5 w-3.5" />
                <span>
                  Teste grátis ({trialInfo.daysRemaining}{' '}
                  {trialInfo.daysRemaining === 1 ? 'dia' : 'dias'})
                </span>
              </p>
            ) : (
              <p className="font-kpi tabular-nums mt-0.5 text-sm font-extrabold text-foreground">
                {activeEmpresa?.dueDate
                  ? `Vencimento: ${activeEmpresa.dueDate.split('-').reverse().join('/')}`
                  : 'Ativo'}
              </p>
            )}
          </div>
        </div>

        {/* Barra de ação do plano selecionado */}
        <div className="rounded-2xl border border-primary/35 bg-primary/8 p-4">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-primary">
                Plano selecionado para assinatura ou upgrade
              </p>
              <p className="font-display mt-0.5 text-base font-extrabold text-foreground">
                {selectedMeta.title} ({cycle === 'anual' ? 'Anual · 2 meses grátis' : 'Mensal'}) —{' '}
                <span className="font-kpi tabular-nums text-sky-700 dark:text-primary">
                  {selectedPriceLabel}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canCheckout && mpConfigured !== false && (
                <>
                  {!checkout ? (
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => {
                        void handleStartCheckout();
                      }}
                      className="btn-electric inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold disabled:opacity-60 sm:text-sm"
                    >
                      {creating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CreditCard className="h-4 w-4" />
                      )}
                      <span>
                        {creating
                          ? 'Gerando Checkout...'
                          : `Pagar R$ ${selectedPrice.toFixed(2).replace('.', ',')} (Pix/Cartão)`}
                      </span>
                    </button>
                  ) : (
                    <>
                      <a
                        href={checkout.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950 sm:text-sm"
                      >
                        <ExternalLink className="h-4 w-4" />
                        <span>Abrir Checkout Mercado Pago</span>
                      </a>
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => {
                          void handleVerifyPayment();
                        }}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 text-xs font-bold text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
                      >
                        {verifying ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>Já paguei</span>
                      </button>
                    </>
                  )}
                </>
              )}

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-luxury-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold sm:text-sm"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Solicitar pelo WhatsApp</span>
              </a>
            </div>
          </div>

          {(errorMsg || (mpConfigured && mpSandbox && canCheckout)) && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              {errorMsg ? (
                <p className="text-amber-700 dark:text-amber-300">{errorMsg}</p>
              ) : (
                <span />
              )}
              {mpConfigured && mpSandbox && canCheckout && (
                <span className="rounded border border-accent/40 bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-accent">
                  Mercado Pago Sandbox
                </span>
              )}
            </div>
          )}
        </div>

        {/* Showcase com 3 planos + tabela categorizada */}
        <PlansShowcase
          mode="app"
          billingCycle={cycle}
          onBillingCycleChange={(next) => {
            setCycle(next);
            setCheckout(null);
            setErrorMsg('');
          }}
          currentTier={currentPlanTier}
          selectedTier={selectedTier}
          isTrial={trialInfo.isTrial}
          trialDaysRemaining={trialInfo.daysRemaining ?? undefined}
          activeUsersCount={activeUsersCount}
          onSelectTier={handleSelectTier}
          showComparisonTable
          compact
        />
      </div>
    </BottomSheet>
  );
}
