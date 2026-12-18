import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Car,
  Lock,
  Plus,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatCurrencyBRL, formatPercentBR } from '../data/fipeCatalog';
import {
  PaymentMethod,
  TransactionCategory,
  WashOrder,
} from '../types/lavafacil';
import { BottomSheet } from './BottomSheet';
import { FinanceiroCompletoView } from './FinanceiroCompletoView';
import { ProUpgradeGate } from './ProUpgradeGate';
import { RefundOrderSheet } from './RefundOrderSheet';
import { RelatoriosView } from './RelatoriosView';

type FinanceSubTab = 'simples' | 'completo' | 'relatorios';
type SimpleFinancePeriod = 'hoje' | 'semana' | 'mes';

function isWithinPeriod(isoDate: string, period: SimpleFinancePeriod): boolean {
  const target = new Date(isoDate);
  const now = new Date();

  if (period === 'hoje') {
    return (
      target.getFullYear() === now.getFullYear() &&
      target.getMonth() === now.getMonth() &&
      target.getDate() === now.getDate()
    );
  }

  const diffMs = now.getTime() - target.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  if (period === 'semana') {
    return diffDays <= 7;
  }
  return (
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth()
  );
}

export function FinanceiroView() {
  const { state, isAdmin, isCaixa, isPro, addExpense, showToast } = useLavaFacil();
  const [subTab, setSubTab] = useState<FinanceSubTab>('simples');
  const [period, setPeriod] = useState<'hoje' | 'semana' | 'mes'>('hoje');
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [orderToRefund, setOrderToRefund] = useState<WashOrder | null>(null);

  // Expense form
  const [category, setCategory] = useState<TransactionCategory>('Produtos');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Pix');

  const periodTransactions = useMemo(() => {
    return state.transactions
      .filter(
        (t) =>
          isWithinPeriod(t.date, period) &&
          (!isCaixa || t.type === 'entrada' || t.category === 'Estorno')
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [state.transactions, period, isCaixa]);

  const summary = useMemo(() => {
    const entrouBruto = periodTransactions
      .filter((t) => t.type === 'entrada')
      .reduce((sum, t) => sum + t.amount, 0);

    const estornos = periodTransactions
      .filter((t) => t.type === 'saida' && t.category === 'Estorno')
      .reduce((sum, t) => sum + t.amount, 0);

    const entrou = isCaixa ? Math.max(0, entrouBruto - estornos) : entrouBruto;

    const saiu = isCaixa
      ? 0
      : periodTransactions
          .filter((t) => t.type === 'saida')
          .reduce((sum, t) => sum + t.amount, 0);

    const saldo = entrou - saiu;

    const carrosLavados = state.orders.filter(
      (o) =>
        o.status === 'Concluído' &&
        isWithinPeriod(o.completedAt || o.createdAt, period)
    ).length;

    return { entrou, saiu, saldo, carrosLavados };
  }, [periodTransactions, state.orders, period, isCaixa]);

  if (!isAdmin && !isCaixa) {
    return (
      <div className="luxury-card rounded-2xl p-8 text-center">
        <p className="font-display text-base font-bold text-foreground">
          Área exclusiva do Administrador e Caixa
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          O faturamento e os lançamentos financeiros ficam disponíveis apenas para perfis autorizados.
        </p>
      </div>
    );
  }

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(',', '.'));
    if (!description.trim() || isNaN(numericAmount) || numericAmount <= 0) {
      showToast('Preencha a descrição e um valor maior que zero.', 'warning');
      return;
    }

    addExpense({
      category,
      description,
      amount: numericAmount,
      paymentMethod,
    });

    setDescription('');
    setAmount('');
    setCategory('Produtos');
    setPaymentMethod('Pix');
    setExpenseSheetOpen(false);
  };

  const periodLabels: Record<'hoje' | 'semana' | 'mes', string> = {
    hoje: 'Hoje',
    semana: 'Na semana',
    mes: 'No mês',
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs: Financeiro Simples vs Financeiro Completo vs Relatórios (Admin Only) */}
      {isAdmin && (
        <div className="no-print luxury-card grid grid-cols-3 gap-1.5 rounded-2xl p-1.5">
          <button
            type="button"
            onClick={() => setSubTab('simples')}
            className={`min-h-[44px] rounded-xl px-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              subTab === 'simples'
                ? 'bg-primary text-white shadow-sm dark:text-slate-950'
                : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
            }`}
          >
            Simples
          </button>
          <button
            type="button"
            onClick={() => setSubTab('completo')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              subTab === 'completo'
                ? 'bg-primary text-white shadow-sm dark:text-slate-950'
                : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
            }`}
          >
            <span>Completo</span>
            {!isPro && (
              <span className="inline-flex items-center gap-0.5 rounded bg-accent/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-accent">
                <Lock className="h-2.5 w-2.5" />
                PRO
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('relatorios')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              subTab === 'relatorios'
                ? 'bg-primary text-white shadow-sm dark:text-slate-950'
                : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
            }`}
          >
            <span>Relatórios</span>
            {!isPro && (
              <span className="inline-flex items-center gap-0.5 rounded bg-accent/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-accent">
                <Lock className="h-2.5 w-2.5" />
                PRO
              </span>
            )}
          </button>
        </div>
      )}

      {isAdmin && subTab === 'completo' ? (
        isPro ? (
          <FinanceiroCompletoView />
        ) : (
          <ProUpgradeGate featureName="Financeiro Completo e Previsão Mês a Mês" />
        )
      ) : isAdmin && subTab === 'relatorios' ? (
        isPro ? (
          <RelatoriosView />
        ) : (
          <ProUpgradeGate featureName="Relatórios Gerenciais em PDF" />
        )
      ) : (
        <>
          {/* Header + Period selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
                {isCaixa ? 'Financeiro Simples (Caixa)' : 'Financeiro Simples'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {isCaixa
                  ? 'Resumo das entradas recebidas e total de lavagens concluídas no período'
                  : isPro
                  ? 'Tudo que entrou e saiu sem complicação'
                  : 'Resumo básico das entradas e atendimentos concluídos'}
              </p>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setExpenseSheetOpen(true)}
                className={`flex min-h-[46px] items-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-all active:scale-[0.98] whitespace-nowrap ${
                  isPro
                    ? 'bg-rose-600 text-white hover:bg-rose-500 dark:bg-rose-500 dark:text-slate-950'
                    : 'border border-accent/40 bg-accent/15 text-amber-800 hover:bg-accent/25 dark:text-accent'
                }`}
              >
                {isPro ? (
                  <Plus className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span>Nova saída / gasto</span>
                {!isPro && (
                  <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                    PRO
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Period segmented filter */}
          <div className="luxury-card grid grid-cols-3 gap-1.5 rounded-xl p-1">
            {(['hoje', 'semana', 'mes'] as SimpleFinancePeriod[]).map((p) => {
              const active = period === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-primary text-white shadow-sm dark:text-slate-950'
                      : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
                  }`}
                >
                  {periodLabels[p]}
                </button>
              );
            })}
          </div>

      {/* Summary cards */}
      <div
        className={`grid gap-3 ${
          isCaixa ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {!isCaixa && (
          <div className="luxury-card luxury-card-hover col-span-2 rounded-2xl p-4 lg:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Saldo do período (Entrou - Saiu)
              </span>
              <Wallet className="h-5 w-5 text-sky-700 dark:text-primary" />
            </div>
            <p
              className={`font-kpi mt-1.5 text-3xl font-extrabold ${
                summary.saldo >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCurrencyBRL(summary.saldo)}
            </p>
          </div>
        )}

        <div className="luxury-card luxury-card-hover rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {isCaixa ? 'Total recebido no período' : 'Faturamento bruto'}
            </span>
            <ArrowUpCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-kpi mt-1.5 text-xl font-bold text-foreground">
            {formatCurrencyBRL(summary.entrou)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Entradas de lavagens confirmadas
          </p>
        </div>

        {!isCaixa && (
          <div className="luxury-card luxury-card-hover rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">
                Gastos e saídas
              </span>
              <ArrowDownCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            </div>
            <p className="font-kpi mt-1.5 text-xl font-bold text-rose-600 dark:text-rose-400">
              {formatCurrencyBRL(summary.saiu)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Produtos, contas e equipe
            </p>
          </div>
        )}

        <div
          className={`luxury-card luxury-card-hover flex items-center justify-between rounded-2xl p-4 lg:block ${
            isCaixa ? '' : 'col-span-2 lg:col-span-1'
          }`}
        >
          <div>
            <span className="text-xs font-semibold text-muted-foreground">
              Total de carros lavados ({periodLabels[period].toLowerCase()})
            </span>
            <p className="font-kpi mt-1 text-2xl font-bold text-foreground">
              {summary.carrosLavados}
            </p>
          </div>
          <Car className="h-6 w-6 text-sky-700 dark:text-primary" />
        </div>
      </div>

      {/* History */}
      <section aria-label="Histórico financeiro" className="space-y-3">
        <h3 className="font-display text-base font-bold text-foreground">
          {isCaixa
            ? `Recebimentos registrados (${periodTransactions.length})`
            : `Histórico de entradas e saídas (${periodTransactions.length})`}
        </h3>

        {periodTransactions.length === 0 ? (
          <div className="luxury-card rounded-2xl border-dashed p-8 text-center">
            <p className="text-sm font-semibold text-muted-foreground">
              Nenhuma movimentação registrada neste período.
            </p>
          </div>
        ) : (
          <div className="luxury-card divide-y divide-border rounded-2xl">
            {periodTransactions.map((trx) => {
              const isIncome = trx.type === 'entrada';
              const isEstorno = trx.category === 'Estorno';
              const dt = new Date(trx.date);
              const dateLabel = dt.toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
              });
              const timeLabel = dt.toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              });
              const netValue = trx.netAmount ?? trx.amount;
              const hasFee = isIncome && (trx.feeAmount ?? 0) > 0 && (trx.grossAmount ?? 0) > 0;
              const relatedOrder = trx.orderId
                ? state.orders.find((o) => o.id === trx.orderId)
                : undefined;
              const isOrderRefunded = relatedOrder?.status === 'Estornado';
              const canRefund =
                isAdmin &&
                isIncome &&
                trx.category === 'Lavagem' &&
                relatedOrder?.status === 'Concluído';

              return (
                <div
                  key={trx.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {isIncome ? (
                      <ArrowUpCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <ArrowDownCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {trx.description}
                        </p>
                        {isIncome && isOrderRefunded && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            <RotateCcw className="h-2.5 w-2.5" />
                            Estornado
                          </span>
                        )}
                        {isEstorno && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                            Estorno
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {dateLabel} às {timeLabel} · {trx.category} · {trx.paymentMethod}
                      </p>
                      {isPro && hasFee && (
                        <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                          Líquido:{' '}
                          <strong className="font-kpi text-emerald-700 dark:text-emerald-400">
                            {formatCurrencyBRL(netValue)}
                          </strong>{' '}
                          | Bruto:{' '}
                          <span className="font-kpi">
                            {formatCurrencyBRL(trx.grossAmount!)}
                          </span>{' '}
                          - Taxa {formatPercentBR(trx.feePercent ?? 0)}
                        </p>
                      )}
                      {isEstorno && trx.refundedByName && (
                        <p className="mt-0.5 text-[11px] text-rose-700/90 dark:text-rose-300/90">
                          Estornado por: {trx.refundedByName.split(' ')[0]}
                        </p>
                      )}
                      {isIncome && (trx.createdByName || trx.completedByName) && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground/80">
                          {trx.createdByName
                            ? `Lançado por: ${trx.createdByName.split(' ')[0]}${
                                trx.createdAtRef
                                  ? ` às ${new Date(trx.createdAtRef).toLocaleTimeString('pt-BR', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}`
                                  : ''
                              }`
                            : ''}
                          {trx.createdByName && trx.completedByName ? ' · ' : ''}
                          {trx.completedByName
                            ? `Finalizado por: ${trx.completedByName.split(' ')[0]} às ${timeLabel}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`font-kpi text-sm font-bold ${
                        isIncome
                          ? isOrderRefunded
                            ? 'text-muted-foreground line-through'
                            : 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isIncome ? '+' : '-'} {formatCurrencyBRL(netValue)}
                    </span>
                    {canRefund && relatedOrder && (
                      <button
                        type="button"
                        onClick={() => setOrderToRefund(relatedOrder)}
                        aria-label={`Estornar ${trx.description}`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Estornar</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* New Expense Bottom Sheet (Admin Only, gated for planos Básico e Intermediário) */}
      {isAdmin && (
      <BottomSheet
        open={expenseSheetOpen}
        onClose={() => setExpenseSheetOpen(false)}
        title={
          isPro ? 'Registrar Nova Saída / Gasto' : 'Recurso do Plano Completo'
        }
        subtitle={
          isPro
            ? 'Compra de produto, água, luz ou pagamento de equipe'
            : 'Lançamento de despesas e controle completo de caixa'
        }
      >
        {!isPro ? (
          <ProUpgradeGate
            compact
            featureName="Lançamento de Despesas e Gastos"
            onClose={() => setExpenseSheetOpen(false)}
          />
        ) : (
        <form onSubmit={handleCreateExpense} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Tipo de gasto
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  'Produtos',
                  'Água e Luz',
                  'Comissão / Equipe',
                  'Outros',
                ] as TransactionCategory[]
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[46px] rounded-xl border px-3 text-sm font-bold transition-colors ${
                    category === cat
                      ? 'border-primary bg-primary text-white dark:text-slate-950'
                      : 'border-border bg-background/60 text-foreground hover:border-primary/40'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Descrição do gasto *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Galão 5L de shampoo, Conta de luz, Diária..."
              className="luxury-input w-full min-h-[48px] rounded-xl px-4 text-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Valor (R$) *
              </label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="luxury-input font-kpi w-full min-h-[48px] rounded-xl px-4 text-lg font-bold"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Pago com
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethod)
                }
                className="luxury-input w-full min-h-[48px] rounded-xl px-3 text-sm font-semibold"
              >
                <option value="Pix">Pix</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Cartão">Cartão</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-rose-600 px-5 text-base font-bold text-white hover:bg-rose-500 dark:bg-rose-500 dark:text-slate-950"
          >
            Salvar Saída
          </button>
        </form>
        )}
      </BottomSheet>
      )}
        </>
      )}

      <RefundOrderSheet
        order={orderToRefund}
        onClose={() => setOrderToRefund(null)}
      />
    </div>
  );
}
