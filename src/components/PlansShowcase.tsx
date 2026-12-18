import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  Minus,
  Sparkles,
  Users,
} from 'lucide-react';
import { BillingCycle, PlanTierId } from '../types/lavafacil';
import {
  PLAN_COMPARISON_CATEGORIES,
  TIER_CATALOG,
  TIER_LIST,
} from '../utils/plans';

interface PlansShowcaseProps {
  mode?: 'landing' | 'app';
  billingCycle?: BillingCycle;
  onBillingCycleChange?: (cycle: BillingCycle) => void;
  currentTier?: PlanTierId | null;
  selectedTier?: PlanTierId | null;
  isTrial?: boolean;
  trialDaysRemaining?: number;
  activeUsersCount?: number;
  onSelectTier?: (tier: PlanTierId, cycle: BillingCycle) => void;
  showComparisonTable?: boolean;
  compact?: boolean;
}

export function PlansShowcase({
  mode = 'landing',
  billingCycle: controlledCycle,
  onBillingCycleChange,
  currentTier = null,
  selectedTier = null,
  isTrial = false,
  trialDaysRemaining = 0,
  activeUsersCount,
  onSelectTier,
  showComparisonTable = true,
  compact = false,
}: PlansShowcaseProps) {
  const [internalCycle, setInternalCycle] = useState<BillingCycle>('mensal');
  const activeCycle = controlledCycle ?? internalCycle;

  const handleCycleChange = (next: BillingCycle) => {
    setInternalCycle(next);
    onBillingCycleChange?.(next);
  };

  return (
    <div className={compact ? 'space-y-6' : 'space-y-10'}>
      {/* Controles de Ciclo + Selo 7 dias grátis */}
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div
          role="group"
          aria-label="Ciclo de cobrança"
          className="inline-flex w-full items-center rounded-xl border border-border bg-background/70 p-1 sm:w-auto"
        >
          <button
            type="button"
            onClick={() => handleCycleChange('mensal')}
            aria-pressed={activeCycle === 'mensal'}
            className={`min-h-[42px] flex-1 rounded-lg px-4 text-xs font-bold whitespace-nowrap transition-all sm:flex-none sm:text-sm ${
              activeCycle === 'mensal'
                ? 'bg-primary text-slate-950 shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Mensal
          </button>
          <button
            type="button"
            onClick={() => handleCycleChange('anual')}
            aria-pressed={activeCycle === 'anual'}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xs font-bold whitespace-nowrap transition-all sm:flex-none sm:text-sm ${
              activeCycle === 'anual'
                ? 'bg-accent text-slate-950 shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <span>Anual</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                activeCycle === 'anual'
                  ? 'bg-slate-950/15 text-slate-950'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              2 meses grátis
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          <Sparkles className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          {mode === 'app' && isTrial ? (
            <span>
              Teste grátis ativo ·{' '}
              <strong className="font-kpi">
                {trialDaysRemaining} {trialDaysRemaining === 1 ? 'dia restante' : 'dias restantes'}
              </strong>
            </span>
          ) : (
            <span>
              <strong>7 dias grátis</strong> para testar qualquer plano sem compromisso
            </span>
          )}
        </div>
      </div>

      {/* Cards dos 3 planos */}
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
        {TIER_LIST.map((tier) => {
          const isCurrent = mode === 'app' && currentTier === tier.id;
          const isSelected = selectedTier === tier.id;
          const isRecommended = tier.recommended;
          const isCompleto = tier.id === 'completo';
          const mainPrice =
            activeCycle === 'anual'
              ? tier.annualPriceLabel
              : tier.monthlyPriceLabel;
          const periodSuffix = activeCycle === 'anual' ? '/ano' : '/mês';

          const ctaLabel =
            mode === 'landing'
              ? `Testar 7 dias grátis`
              : isCurrent && !isTrial
              ? `Renovar ${tier.title}`
              : isSelected
              ? `Selecionado · ${tier.title}`
              : `Escolher ${tier.title}`;

          return (
            <article
              key={tier.id}
              className={`luxury-card relative flex flex-col justify-between rounded-2xl transition-all ${
                compact ? 'p-5' : 'p-6'
              } ${
                isSelected
                  ? 'border-primary ring-2 ring-primary/35'
                  : isRecommended
                  ? 'border-accent/70 shadow-[0_0_36px_-12px_color-mix(in_oklch,var(--accent)_28%,transparent)]'
                  : isCompleto
                  ? 'border-primary/40'
                  : ''
              }`}
            >
              <div>
                {/* Cabeçalho de audiência e selo */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      isRecommended
                        ? 'text-amber-700 dark:text-accent'
                        : isCompleto
                        ? 'text-sky-700 dark:text-primary'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {tier.audienceLabel}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {isCurrent && (
                      <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        {isTrial ? 'Atual (Teste)' : 'Plano Atual'}
                      </span>
                    )}
                    {isRecommended && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                        <Crown className="h-3 w-3" />
                        Recomendado
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="font-display mt-2.5 text-2xl font-extrabold text-foreground">
                  {tier.title}
                </h3>
                <p className="mt-1 min-h-[40px] text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {tier.shortDesc}
                </p>

                {/* Preço com tabular-nums */}
                <div className="mt-4 border-y border-border py-4">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={`font-kpi tabular-nums text-3xl font-extrabold sm:text-4xl ${
                        isRecommended
                          ? 'text-amber-700 dark:text-accent'
                          : isCompleto
                          ? 'text-sky-700 dark:text-primary'
                          : 'text-foreground'
                      }`}
                    >
                      {mainPrice}
                    </span>
                    <span className="text-xs font-semibold text-muted-foreground sm:text-sm">
                      {periodSuffix}
                    </span>
                  </div>

                  {activeCycle === 'anual' ? (
                    <div className="mt-1.5 space-y-0.5 text-xs">
                      <p className="font-semibold text-foreground">
                        Equivalente a{' '}
                        <span className="font-kpi tabular-nums font-extrabold">
                          {tier.annualMonthlyEquivalentLabel}/mês
                        </span>{' '}
                        · pague 10 meses e use 12
                      </p>
                      <p className="font-bold text-emerald-700 dark:text-emerald-400">
                        {tier.annualSavingsLabel}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Ou{' '}
                      <span className="font-kpi tabular-nums font-semibold text-foreground">
                        {tier.annualPriceLabel}/ano
                      </span>{' '}
                      no anual (2 meses grátis)
                    </p>
                  )}

                  {/* Limite de usuários */}
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      <span>{tier.userLimitLabel}</span>
                    </span>
                    {mode === 'app' && typeof activeUsersCount === 'number' && (
                      <span className="font-kpi tabular-nums text-[11px] font-semibold text-muted-foreground">
                        Você usa: {activeUsersCount}
                      </span>
                    )}
                  </div>
                </div>

                {/* Lista de benefícios */}
                <ul className="mt-4 space-y-2.5 text-xs sm:text-sm">
                  {tier.highlights.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-foreground/90"
                    >
                      <CheckCircle2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isRecommended
                            ? 'text-amber-600 dark:text-accent'
                            : 'text-primary'
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {onSelectTier && (
                <button
                  type="button"
                  onClick={() => onSelectTier(tier.id, activeCycle)}
                  className={`mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold transition-all ${
                    isRecommended
                      ? 'btn-luxury-primary'
                      : isSelected
                      ? 'bg-primary text-slate-950 shadow-sm'
                      : 'btn-electric'
                  }`}
                >
                  <span>{ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </article>
          );
        })}
      </div>

      {/* Tabela "Compare os planos" em 4 categorias */}
      {showComparisonTable && (
        <div className="luxury-card overflow-hidden rounded-2xl">
          <div className="border-b border-border px-5 py-4 sm:px-6">
            <h3 className="font-display text-lg font-extrabold text-foreground sm:text-xl">
              Compare os planos
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              Recursos separados por área operacional para escolher sem dúvida.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-background/60">
                  <th className="w-[40%] px-5 py-3.5 font-display text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
                    Recurso
                  </th>
                  {TIER_LIST.map((tier) => (
                    <th
                      key={tier.id}
                      className={`w-[20%] px-4 py-3.5 text-center ${
                        tier.recommended ? 'bg-accent/8' : ''
                      }`}
                    >
                      <div className="font-display text-sm font-extrabold text-foreground">
                        {tier.title}
                      </div>
                      <div className="font-kpi tabular-nums mt-0.5 text-[11px] font-bold text-muted-foreground">
                        {activeCycle === 'anual'
                          ? `${tier.annualMonthlyEquivalentLabel}/mês eq.`
                          : `${tier.monthlyPriceLabel}/mês`}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {PLAN_COMPARISON_CATEGORIES.map((category) => (
                  <React.Fragment key={category.id}>
                    <tr className="border-y border-border bg-surface/80">
                      <td
                        colSpan={4}
                        className="px-5 py-2.5 font-display text-xs font-extrabold uppercase tracking-wider text-sky-700 dark:text-primary"
                      >
                        {category.title}
                      </td>
                    </tr>
                    {category.rows.map((row) => (
                      <tr
                        key={row.label}
                        className="border-b border-border/70 transition-colors hover:bg-background/35"
                      >
                        <td className="px-5 py-3 font-medium text-foreground/95">
                          {row.label}
                        </td>
                        {(['basico', 'intermediario', 'completo'] as const).map(
                          (tierId) => {
                            const cell = row.values[tierId];
                            const isRec = TIER_CATALOG[tierId].recommended;
                            return (
                              <td
                                key={tierId}
                                className={`px-4 py-3 text-center ${
                                  isRec ? 'bg-accent/4' : ''
                                }`}
                              >
                                {cell.included ? (
                                  <span className="inline-flex items-center justify-center gap-1.5 font-semibold text-foreground">
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    <span>{cell.text}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center justify-center gap-1 text-muted-foreground/75">
                                    <Minus className="h-3.5 w-3.5 shrink-0" />
                                    <span className="sr-only">Não incluído</span>
                                  </span>
                                )}
                              </td>
                            );
                          }
                        )}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
