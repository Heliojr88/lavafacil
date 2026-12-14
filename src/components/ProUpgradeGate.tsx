import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Crown,
  ExternalLink,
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
import { buildUpgradeWhatsAppUrl } from '../utils/plans';

interface ProUpgradeGateProps {
  featureName?: string;
  compact?: boolean;
  onClose?: () => void;
}

const PRO_HIGHLIGHTS = [
  'Controle completo de Estoque com alertas de reposição',
  'Taxas de Maquininha configuráveis (Pix, Débito e Crédito 1x a 12x)',
  'Financeiro Completo com gastos, lucro real e previsão mês a mês',
  'Relatórios Gerenciais em PDF com CNPJ e cabeçalho oficial',
];

export function ProUpgradeGate({
  featureName,
  compact = false,
  onClose,
}: ProUpgradeGateProps) {
  const { activeEmpresa, currentUser, firebaseConfigured, showToast } =
    useLavaFacil();

  const [mpConfigured, setMpConfigured] = useState<boolean | null>(null);
  const [mpSandbox, setMpSandbox] = useState(true);
  const [creating, setCreating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [checkout, setCheckout] =
    useState<CreateMercadoPagoCheckoutResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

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

  const canCheckout =
    currentUser?.role === 'admin' &&
    Boolean(activeEmpresa?.id) &&
    firebaseConfigured;

  const whatsappUrl = buildUpgradeWhatsAppUrl({
    empresaName: activeEmpresa?.nomeFantasia,
    userName: currentUser?.name,
    featureName,
  });

  const handleStartUpgradeCheckout = async () => {
    if (!activeEmpresa?.id || creating) return;
    setErrorMsg('');
    setCreating(true);
    try {
      const res = await createMercadoPagoCheckout({
        empresaId: activeEmpresa.id,
        planId: 'gestao_total',
      });
      setCheckout(res);
      showToast('Checkout Gestão Total Pro pronto!');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o checkout do plano Pro.';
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
        showToast('Upgrade para Gestão Total Pro confirmado!');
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
            PRO
          </span>
        </div>

        {featureName && (
          <p className="mt-3 text-xs font-bold uppercase tracking-wider text-accent">
            {featureName}
          </p>
        )}

        <h2
          className={`font-display mt-1.5 font-extrabold tracking-tight text-foreground ${
            compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'
          }`}
        >
          Recurso exclusivo do plano Gestão Total Pro
        </h2>

        <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
          Recurso exclusivo do plano Gestão Total Pro — Faça upgrade para liberar Estoque, Taxas de Maquininha, Previsão Mês a Mês e Relatórios em PDF
        </p>
      </div>

      <div className="mt-5 rounded-xl border border-border bg-background/60 p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
            <Crown className="h-3.5 w-3.5 text-accent" />
            <span>Plano Gestão Total Pro</span>
          </span>
          <span className="font-kpi text-xs font-extrabold text-primary">
            R$ 79,90/mês
          </span>
        </div>

        <ul className="space-y-2">
          {PRO_HIGHLIGHTS.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2 text-xs text-muted-foreground"
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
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
                  ? 'Gerando Checkout Pro...'
                  : 'Assinar Gestão Total Pro — R$ 79,90/mês'}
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
                <span>Pagar R$ 79,90 no Checkout Pro</span>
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
                    : 'Já paguei · Liberar recursos Pro'}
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
  );
}
