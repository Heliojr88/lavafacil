import React from 'react';
import { CheckCircle2, Crown, Lock, MessageCircle } from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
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
  const { activeEmpresa, currentUser } = useLavaFacil();

  const whatsappUrl = buildUpgradeWhatsAppUrl({
    empresaName: activeEmpresa?.nomeFantasia,
    userName: currentUser?.name,
    featureName,
  });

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

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-luxury-primary flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm"
        >
          <MessageCircle className="h-4.5 w-4.5" />
          <span>Solicitar Upgrade no WhatsApp</span>
        </a>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-border bg-surface/70 px-4 text-sm font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
          >
            Fechar
          </button>
        )}
      </div>
    </div>
  );
}
