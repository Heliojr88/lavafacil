import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Crown,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  MessageCircle,
  RefreshCw,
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
import { PlansComparisonModal } from './PlansComparisonModal';

interface ProUpgradeGateProps {
  featureName?: string;
  requiredTier?: PlanTierId;
  compact?: boolean;
  onClose?: () => void;
}

export function ProUpgradeGate({
  featureName,
  requiredTier = 'completo',
  compact = false,
  onClose,
}: ProUpgradeGateProps) {
  const {
    activeEmpresa,
    currentUser,
    currentBillingCycle,
    firebaseConfigured,
    showToast,
  } = useLavaFacil();

  const [cycle, setCycle] = useState<BillingCycle>(currentBillingCycle);
  const [plansModalOpen, setPlansModalOpen] = useState(false);
  const [mpConfigured, setMpConfigured] = useState<boolean | null>(null);
  const [mpSandbox, setMpSandbox] = useState(true);
  const [creating, setCreating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [checkout, setCheckout] =
    useState<CreateMercadoPagoCheckoutResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setCycle(currentBillingCycle);
  }, [currentBillingCycle]);

  useEffect(() => {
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
  }, []);

  const targetMeta = TIER_CATALOG[requiredTier];
  const targetPrice = getTierNumericPrice(requiredTier, cycle);
  const targetPriceLabel = getTierPriceLabel(requiredTier, cycle);

  const canCheckout =
    currentUser?.role === 'admin' &&
    Boolean(activeEmpresa?.id) &&
    firebaseConfigured;

  const whatsappUrl = buildUpgradeWhatsAppUrl({
    empresaName: activeEmpresa?.nomeFantasia,
    userName: currentUser?.name,
    featureName,
    targetTier: requiredTier,
    billingCycle: cycle,
  });

  const handleStartUpgradeCheckout = async () => {
    if (!activeEmpresa?.id || creating) return;
    setErrorMsg('');
    setCreating(true);
    try {
      const res = await createMercadoPagoCheckout({
        empresaId: activeEmpresa.id,
        planId: tierToBaseEmpresaPlan(requiredTier),
        planTier: requiredTier,
        billingCycle: cycle,
      });
      setCheckout(res);
      showToast(`Checkout Plano ${targetMeta.title} pronto!`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `Não foi possível gerar o checkout do plano ${targetMeta.title}.`;
      setErrorMsg(msg);
      showToast(msg, 'warning');
    } finally {
      setCreating(false);
    }
  };

  const handleVerifyUpgrade = async () => {
    if (!activeEmpresa?.id || verifying) return;
    setErrorMsg('');
    setVerifying(true);
    try {
      const res = await verifyMercadoPagoPayment({
        empresaId: activeEmpresa.id,
      });
      if (res.status === 'approved') {
        showToast(`Upgrade para Plano ${targetMeta.title} confirmado!`);
        onClose?.();
      } else {
        setErrorMsg(res.message);
        showToast(res.message, 'info');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível confirmar o pagamento no momento.';
      setErrorMsg(msg);
      showToast(msg, 'warning');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <>
      <div
        className={`luxury-card rounded-2xl border-accent/35 shadow-xl ${
          compact ? 'p-4 sm:p-5' : 'mx-auto max-w-2xl p-6 sm:p-8'
        }`}
      >
        <div className="flex flex-col items-center text-center">
          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/40 bg-accent/15 text-accent shadow-[0_0_24px_color-mix(in_oklch,var(--accent)_22%,transparent)]">
            <Lock className="h-6 w-6" />
            <span className="absolute -top-2 -right-2 inline-flex items-center gap-0.5 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950 shadow-xs">
              <Crown className="h-2.5 w-2.5" />
              {requiredTier === 'completo' ? 'COMPLETO' : 'INTERM.'}
            </span>
          </div>

          {featureName && (
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-accent">
              {featureName}
            </p>
          )}

          <h2
            className={`font-display mt-1.5 font-extrabold tracking-tight text-foreground ${
              compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'
            }`}
          >
            Recurso disponível a partir do Plano {targetMeta.title}
          </h2>

          <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
            {targetMeta.shortDesc}
          </p>
        </div>

        {/* Seletor Mensal / Anual + Lista de benefícios do plano alvo */}
        <div className="mt-5 rounded-xl border border-border bg-background/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
              <Crown className="h-3.5 w-3.5 text-accent" />
              <span>
                Plano {targetMeta.title} · {targetMeta.userLimitLabel}
              </span>
            </span>

            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => {
                  setCycle('mensal');
                  setCheckout(null);
                }}
                className={`min-h-[28px] rounded-md px-2 text-[11px] font-bold transition-colors ${
                  cycle === 'mensal'
                    ? 'bg-primary text-slate-950'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Mensal
              </button>
              <button
                type="button"
                onClick={() => {
                  setCycle('anual');
                  setCheckout(null);
                }}
                className={`min-h-[28px] rounded-md px-2 text-[11px] font-bold transition-colors ${
                  cycle === 'anual'
                    ? 'bg-accent text-slate-950'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Anual (-2 meses)
              </button>
            </div>
          </div>

          <p className="font-kpi tabular-nums mb-3 text-lg font-extrabold text-sky-700 dark:text-primary">
            {targetPriceLabel}
          </p>

          <ul className="space-y-2">
            {targetMeta.highlights.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-xs text-muted-foreground"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500 dark:text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {canCheckout && mpConfigured !== false && (
          <div className="mt-4 space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground">
                Ativação automática via Mercado Pago (Pix, Boleto ou Cartão)
              </span>
              {mpConfigured && mpSandbox && (
                <span className="rounded border border-accent/40 bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-accent">
                  Sandbox
                </span>
              )}
            </div>

            {!checkout ? (
              <button
                type="button"
                disabled={creating}
                onClick={() => {
                  void handleStartUpgradeCheckout();
                }}
                className="btn-electric flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : (
                  <CreditCard className="h-4.5 w-4.5" />
                )}
                <span>
                  {creating
                    ? 'Gerando Checkout...'
                    : `Assinar ${targetMeta.title} — R$ ${targetPrice
                        .toFixed(2)
                        .replace('.', ',')}`}
                </span>
              </button>
            ) : (
              <div className="space-y-2">
                <a
                  href={checkout.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>
                    Pagar R$ {checkout.amount.toFixed(2).replace('.', ',')} no Mercado Pago
                  </span>
                </a>
                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => {
                    void handleVerifyUpgrade();
                  }}
                  className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-bold text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
                >
                  {verifying ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {verifying
                      ? 'Consultando pagamento...'
                      : 'Já paguei · Liberar plano agora'}
                  </span>
                </button>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                {errorMsg}
              </p>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-luxury-primary flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm"
          >
            <MessageCircle className="h-4.5 w-4.5" />
            <span>Solicitar Upgrade no WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={() => setPlansModalOpen(true)}
            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface/70 px-4 text-xs font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-surface sm:text-sm"
          >
            <Layers className="h-4 w-4 text-primary" />
            <span>Comparar os 3 planos</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[46px] items-center justify-center rounded-xl border border-border bg-surface/70 px-4 text-sm font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
            >
              Fechar
            </button>
          )}
        </div>
      </div>

      <PlansComparisonModal
        open={plansModalOpen}
        onClose={() => setPlansModalOpen(false)}
        initialTier={requiredTier}
        highlightFeature={featureName}
      />
    </>
  );
}
