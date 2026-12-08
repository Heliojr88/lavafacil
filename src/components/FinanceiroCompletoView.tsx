import React, { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Banknote,
  CalendarRange,
  CheckCircle2,
  Clock,
  CreditCard,
  Package,
  Percent,
  QrCode,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatCurrencyBRL, formatPercentBR } from '../data/fipeCatalog';
import { FinancePeriod } from '../types/lavafacil';

const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

type PaymentGroupKey =
  | 'Pix'
  | 'Dinheiro'
  | 'Cartão de Débito'
  | 'Cartão de Crédito';

interface ParsedPayment {
  group: PaymentGroupKey;
  isCreditCard: boolean;
  installments: number;
}

function parsePaymentMethod(raw: string): ParsedPayment {
  const lower = raw.toLowerCase();
  if (lower.includes('pix')) {
    return { group: 'Pix', isCreditCard: false, installments: 1 };
  }
  if (lower.includes('dinheiro')) {
    return { group: 'Dinheiro', isCreditCard: false, installments: 1 };
  }
  if (lower.includes('débito') || lower.includes('debito')) {
    return { group: 'Cartão de Débito', isCreditCard: false, installments: 1 };
  }
  const match = lower.match(/(\d+)\s*x/);
  if (lower.includes('crédito') || lower.includes('credito') || match) {
    const qty = match ? Math.max(1, Math.min(12, parseInt(match[1], 10))) : 1;
    return { group: 'Cartão de Crédito', isCreditCard: true, installments: qty };
  }
  if (lower.includes('cartão') || lower.includes('cartao')) {
    return { group: 'Cartão de Débito', isCreditCard: false, installments: 1 };
  }
  return { group: 'Pix', isCreditCard: false, installments: 1 };
}

function isWithinCompletePeriod(isoDate: string, period: FinancePeriod): boolean {
  const target = new Date(isoDate);
  const now = new Date();

  if (period === 'hoje') {
    return (
      target.getFullYear() === now.getFullYear() &&
      target.getMonth() === now.getMonth() &&
      target.getDate() === now.getDate()
    );
  }

  if (period === 'semana') {
    const endOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999
    );
    const startSevenDaysAgo = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 6,
      0,
      0,
      0,
      0
    );
    return target >= startSevenDaysAgo && target <= endOfToday;
  }

  if (period === 'mes') {
    return (
      target.getFullYear() === now.getFullYear() &&
      target.getMonth() === now.getMonth()
    );
  }

  return target.getFullYear() === now.getFullYear();
}

function monthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function FinanceiroCompletoView() {
  const { state, markStaffCommissionsPaid } = useLavaFacil();
  const [period, setPeriod] = useState<FinancePeriod>('mes');

  const periodTransactions = useMemo(
    () =>
      state.transactions
        .filter((t) => isWithinCompletePeriod(t.date, period))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [state.transactions, period]
  );

  const periodCompletedOrders = useMemo(
    () =>
      state.orders.filter(
        (o) =>
          o.status === 'Concluído' &&
          isWithinCompletePeriod(o.completedAt || o.createdAt, period)
      ),
    [state.orders, period]
  );

  const periodIncomes = useMemo(
    () => periodTransactions.filter((t) => t.type === 'entrada'),
    [periodTransactions]
  );

  // 1. Summary numbers (Gross, Machine Fees, Expenses, Real Net Profit)
  const summary = useMemo(() => {
    const faturamentoBruto = periodIncomes.reduce(
      (sum, t) => sum + (t.grossAmount ?? t.amount),
      0
    );

    const taxasMaquininha = periodIncomes.reduce(
      (sum, t) => sum + (t.feeAmount ?? 0),
      0
    );

    const totalRecebidoLiquido = periodIncomes.reduce(
      (sum, t) => sum + (t.netAmount ?? t.amount),
      0
    );

    const totalDespesas = periodTransactions
      .filter((t) => t.type === 'saida')
      .reduce((sum, t) => sum + t.amount, 0);

    const lucroLiquidoReal = totalRecebidoLiquido - totalDespesas;

    const productExpenses = periodTransactions.filter(
      (t) => t.type === 'saida' && t.category === 'Produtos'
    );
    const gastosEstoque = productExpenses.reduce((sum, t) => sum + t.amount, 0);

    const feeSalesCount = periodIncomes.filter(
      (t) => (t.feeAmount ?? 0) > 0
    ).length;

    return {
      faturamentoBruto,
      taxasMaquininha,
      feeSalesCount,
      totalRecebidoLiquido,
      totalDespesas,
      lucroLiquidoReal,
      gastosEstoque,
      productExpensesCount: productExpenses.length,
    };
  }, [periodIncomes, periodTransactions]);

  // 2. Team commissions breakdown with A pagar / Pago status
  const staffCommissions = useMemo(() => {
    const map = new Map<
      string,
      {
        staffId: string;
        name: string;
        total: number;
        pendingAmount: number;
        paidAmount: number;
        pendingOrderIds: string[];
        servicesCount: number;
      }
    >();

    for (const order of periodCompletedOrders) {
      if (!order.staffId || order.commissionPercent <= 0) continue;
      const basePrice = order.grossAmount ?? order.price;
      const commValue =
        Math.round(basePrice * (order.commissionPercent / 100) * 100) / 100;
      if (commValue <= 0) continue;

      const member = state.staff.find((s) => s.id === order.staffId);
      const staffName = member?.name || 'Funcionário';
      const existing = map.get(order.staffId) || {
        staffId: order.staffId,
        name: staffName,
        total: 0,
        pendingAmount: 0,
        paidAmount: 0,
        pendingOrderIds: [],
        servicesCount: 0,
      };

      existing.total += commValue;
      existing.servicesCount += 1;
      if (order.commissionSettled) {
        existing.paidAmount += commValue;
      } else {
        existing.pendingAmount += commValue;
        existing.pendingOrderIds.push(order.id);
      }

      map.set(order.staffId, existing);
    }

    const list = Array.from(map.values()).sort((a, b) => b.total - a.total);
    const totalFromOrders = list.reduce((s, item) => s + item.total, 0);
    const totalPending = list.reduce((s, item) => s + item.pendingAmount, 0);

    return { list, totalFromOrders, totalPending };
  }, [periodCompletedOrders, state.staff]);

  // 3. Payment methods breakdown for selected period (Net + Gross/Fee)
  const paymentBreakdown = useMemo(() => {
    const totals: Record<
      PaymentGroupKey,
      { net: number; gross: number; fee: number }
    > = {
      Pix: { net: 0, gross: 0, fee: 0 },
      Dinheiro: { net: 0, gross: 0, fee: 0 },
      'Cartão de Débito': { net: 0, gross: 0, fee: 0 },
      'Cartão de Crédito': { net: 0, gross: 0, fee: 0 },
    };

    for (const trx of periodIncomes) {
      const parsed = parsePaymentMethod(trx.paymentMethod);
      const net = trx.netAmount ?? trx.amount;
      const gross = trx.grossAmount ?? trx.amount;
      const fee = trx.feeAmount ?? 0;
      totals[parsed.group].net += net;
      totals[parsed.group].gross += gross;
      totals[parsed.group].fee += fee;
    }

    const totalNetAll = Object.values(totals).reduce((s, v) => s + v.net, 0);
    return {
      totalNetAll,
      items: [
        {
          key: 'Pix' as const,
          label: 'Pix',
          ...totals.Pix,
          icon: QrCode,
          barColor: 'bg-emerald-500 dark:bg-emerald-400',
        },
        {
          key: 'Dinheiro' as const,
          label: 'Dinheiro',
          ...totals.Dinheiro,
          icon: Banknote,
          barColor: 'bg-amber-500 dark:bg-amber-400',
        },
        {
          key: 'Cartão de Débito' as const,
          label: 'Cartão de Débito',
          ...totals['Cartão de Débito'],
          icon: CreditCard,
          barColor: 'bg-sky-500 dark:bg-sky-400',
        },
        {
          key: 'Cartão de Crédito' as const,
          label: 'Cartão de Crédito',
          ...totals['Cartão de Crédito'],
          icon: CreditCard,
          barColor: 'bg-indigo-500 dark:bg-indigo-400',
        },
      ],
    };
  }, [periodIncomes]);

  // 4. Month-by-month receivables forecast using NET amounts after machine fees
  const monthlyForecast = useMemo(() => {
    const bucketMap = new Map<
      string,
      { aVista: number; parcelasCartao: number }
    >();

    for (const trx of state.transactions) {
      if (trx.type !== 'entrada') continue;
      const dt = new Date(trx.date);
      const startYear = dt.getFullYear();
      const startMonth = dt.getMonth();
      const parsed = parsePaymentMethod(trx.paymentMethod);
      const netValue = trx.netAmount ?? trx.amount;
      const installmentsCount = trx.installments ?? parsed.installments;

      if (!parsed.isCreditCard) {
        const key = monthKey(startYear, startMonth);
        const cur = bucketMap.get(key) || { aVista: 0, parcelasCartao: 0 };
        cur.aVista += netValue;
        bucketMap.set(key, cur);
      } else {
        const n = Math.max(1, Math.min(12, installmentsCount));
        const baseCents = Math.floor((netValue * 100) / n);
        const totalCents = Math.round(netValue * 100);
        const remainderCents = totalCents - baseCents * n;

        for (let i = 0; i < n; i++) {
          const targetDate = new Date(startYear, startMonth + i, 1);
          const key = monthKey(
            targetDate.getFullYear(),
            targetDate.getMonth()
          );
          const cur = bucketMap.get(key) || { aVista: 0, parcelasCartao: 0 };
          const parcelValue =
            (baseCents + (i === 0 ? remainderCents : 0)) / 100;
          cur.parcelasCartao += parcelValue;
          bucketMap.set(key, cur);
        }
      }
    }

    const now = new Date();
    const months: Array<{
      key: string;
      monthLabel: string;
      relativeLabel: string;
      aVista: number;
      parcelasCartao: number;
      total: number;
    }> = [];

    for (let offset = 0; offset < 12; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const key = monthKey(d.getFullYear(), d.getMonth());
      const data = bucketMap.get(key) || { aVista: 0, parcelasCartao: 0 };
      const total = data.aVista + data.parcelasCartao;

      const relativeLabel =
        offset === 0
          ? 'Mês Atual'
          : offset === 1
            ? 'Próximo Mês'
            : `+${offset} Meses`;

      months.push({
        key,
        monthLabel: `${MONTH_SHORT_PT[d.getMonth()]}/${d.getFullYear()}`,
        relativeLabel,
        aVista: data.aVista,
        parcelasCartao: data.parcelasCartao,
        total,
      });
    }

    const maxTotal = Math.max(1, ...months.map((m) => m.total));
    const totalFutureCard = months
      .slice(1)
      .reduce((s, m) => s + m.parcelasCartao, 0);

    return { months, maxTotal, totalFutureCard };
  }, [state.transactions]);

  const periodOptions: Array<{ id: FinancePeriod; label: string }> = [
    { id: 'hoje', label: 'Hoje' },
    { id: 'semana', label: 'Esta Semana' },
    { id: 'mes', label: 'Este Mês' },
    { id: 'anual', label: 'Visão Anual (Mês a Mês)' },
  ];

  const periodHeadline: Record<FinancePeriod, string> = {
    hoje: 'de hoje',
    semana: 'desta semana',
    mes: 'deste mês',
    anual: 'do ano',
  };

  return (
    <div className="space-y-5">
      {/* Period selector */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        {periodOptions.map((opt) => {
          const active = period === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`min-h-[42px] rounded-lg px-2 text-xs font-bold leading-tight transition-colors ${
                active
                  ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Main summary cards */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {/* Faturamento Bruto */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Faturamento Bruto ({periodHeadline[period]})
            </span>
            <TrendingUp className="h-5 w-5 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {formatCurrencyBRL(summary.faturamentoBruto)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Total cobrado dos clientes
          </p>
        </div>

        {/* Taxas de Maquininha */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Taxas de Maquininha
            </span>
            <Percent className="h-5 w-5 text-rose-600 dark:text-rose-400" />
          </div>
          <p className="font-mono-num mt-1.5 text-2xl font-bold text-rose-700 dark:text-rose-400">
            - {formatCurrencyBRL(summary.taxasMaquininha)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.feeSalesCount}{' '}
            {summary.feeSalesCount === 1
              ? 'recebimento com taxa'
              : 'recebimentos com taxa'}
          </p>
        </div>

        {/* Lucro Líquido Real */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Lucro Líquido Real (No bolso)
            </span>
            <Wallet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p
            className={`font-mono-num mt-1.5 text-2xl font-bold ${
              summary.lucroLiquidoReal >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatCurrencyBRL(summary.lucroLiquidoReal)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Líquido {formatCurrencyBRL(summary.totalRecebidoLiquido)} − Despesas{' '}
            {formatCurrencyBRL(summary.totalDespesas)}
          </p>
        </div>
      </div>

      {/* Gastos com Estoque e Produtos */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Gastos com Estoque e Produtos
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Reposições da aba Estoque e compras de materiais {periodHeadline[period]}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono-num text-xl font-bold text-rose-700 dark:text-rose-400">
              {formatCurrencyBRL(summary.gastosEstoque)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary.productExpensesCount}{' '}
              {summary.productExpensesCount === 1 ? 'compra' : 'compras'}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Comissões da Equipe */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Comissões da Equipe ({periodHeadline[period]})
              </h3>
            </div>
            {staffCommissions.list.length > 0 && (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {staffCommissions.list
                  .map(
                    (s) =>
                      `${s.name.split(' ')[0]}: ${formatCurrencyBRL(s.total)}`
                  )
                  .join(' | ')}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="font-mono-num text-lg font-bold text-slate-900 dark:text-white">
              {formatCurrencyBRL(staffCommissions.totalFromOrders)}
            </p>
            {staffCommissions.totalPending > 0 && (
              <p className="font-mono-num text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                A pagar: {formatCurrencyBRL(staffCommissions.totalPending)}
              </p>
            )}
          </div>
        </div>

        {staffCommissions.list.length === 0 ? (
          <p className="pt-3 text-xs text-slate-500 dark:text-slate-400">
            Nenhuma comissão gerada neste período.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 pt-1 dark:divide-slate-800">
            {staffCommissions.list.map((item) => {
              const hasPending = item.pendingOrderIds.length > 0;
              return (
                <div
                  key={item.staffId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.servicesCount}{' '}
                      {item.servicesCount === 1 ? 'serviço' : 'serviços'} · Total{' '}
                      <strong className="font-mono-num text-slate-700 dark:text-slate-200">
                        {formatCurrencyBRL(item.total)}
                      </strong>
                      {hasPending && item.paidAmount > 0
                        ? ` (${formatCurrencyBRL(item.paidAmount)} já pago)`
                        : ''}
                    </p>
                  </div>

                  {hasPending ? (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        <Clock className="h-3.5 w-3.5" />
                        <span>A pagar ({formatCurrencyBRL(item.pendingAmount)})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          markStaffCommissionsPaid(
                            item.staffId,
                            item.pendingOrderIds
                          )
                        }
                        className="min-h-[38px] rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                      >
                        Marcar como pago
                      </button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Pago</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Detalhamento por Forma de Pagamento */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Detalhamento por Forma de Pagamento ({periodHeadline[period]})
          </h3>
          <span className="font-mono-num text-xs font-bold text-slate-500 dark:text-slate-400">
            Líquido: {formatCurrencyBRL(paymentBreakdown.totalNetAll)}
          </span>
        </div>

        <div className="space-y-3">
          {paymentBreakdown.items.map((item) => {
            const Icon = item.icon;
            const pct =
              paymentBreakdown.totalNetAll > 0
                ? Math.round((item.net / paymentBreakdown.totalNetAll) * 100)
                : 0;
            return (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                    <Icon className="h-3.5 w-3.5 text-slate-400" />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatCurrencyBRL(item.net)}{' '}
                    <span className="font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${item.barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {item.fee > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Bruto: {formatCurrencyBRL(item.gross)} · Taxa:{' '}
                    <span className="text-rose-600 dark:text-rose-400">
                      -{formatCurrencyBRL(item.fee)}
                    </span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
        </section>
      </div>

      {/* Previsão de Recebimentos (Mês a Mês) — valores líquidos após taxa */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Previsão de Recebimentos (Mês a Mês)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Valores líquidos reais na conta (já descontando as taxas da maquininha)
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Parcelas líquidas a cair
            </p>
            <p className="font-mono-num text-sm font-bold text-sky-700 dark:text-sky-400">
              {formatCurrencyBRL(monthlyForecast.totalFutureCard)}
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="mb-3 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500 dark:bg-emerald-400" />
            <span>À vista (Pix / Dinheiro / Débito)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-500 dark:bg-sky-400" />
            <span>Parcelas líquidas do cartão</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {monthlyForecast.months.map((m, idx) => {
            const aVistaPct =
              monthlyForecast.maxTotal > 0
                ? (m.aVista / monthlyForecast.maxTotal) * 100
                : 0;
            const cardPct =
              monthlyForecast.maxTotal > 0
                ? (m.parcelasCartao / monthlyForecast.maxTotal) * 100
                : 0;

            return (
              <div
                key={m.key}
                className={`rounded-xl border p-3 ${
                  idx === 0
                    ? 'border-sky-200 bg-sky-50/60 dark:border-sky-900 dark:bg-sky-950/20'
                    : 'border-slate-100 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/30'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                      {m.monthLabel}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        idx === 0
                          ? 'text-sky-700 dark:text-sky-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      · {m.relativeLabel}
                    </span>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                    {formatCurrencyBRL(m.total)}
                  </span>
                </div>

                {/* Stacked bar */}
                <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  {aVistaPct > 0 && (
                    <div
                      className="h-full bg-emerald-500 dark:bg-emerald-400"
                      style={{ width: `${aVistaPct}%` }}
                    />
                  )}
                  {cardPct > 0 && (
                    <div
                      className="h-full bg-sky-500 dark:bg-sky-400"
                      style={{ width: `${cardPct}%` }}
                    />
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    À vista:{' '}
                    <strong className="font-mono-num text-emerald-700 dark:text-emerald-400">
                      {formatCurrencyBRL(m.aVista)}
                    </strong>
                  </span>
                  <span>
                    Parcelas cartão:{' '}
                    <strong className="font-mono-num text-sky-700 dark:text-sky-400">
                      {formatCurrencyBRL(m.parcelasCartao)}
                    </strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Histórico de Entradas com Bruto, Taxa e Líquido */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Entradas do Período ({periodIncomes.length})
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Valores já com taxa descontada
          </span>
        </div>

        {periodIncomes.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nenhuma entrada registrada neste período.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {periodIncomes.map((trx) => {
              const dt = new Date(trx.date);
              const dateLabel = dt.toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
              });
              const netVal = trx.netAmount ?? trx.amount;
              const grossVal = trx.grossAmount ?? trx.amount;
              const feeVal = trx.feeAmount ?? 0;
              const feePct = trx.feePercent ?? 0;

              return (
                <div
                  key={trx.id}
                  className="flex items-start justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <ArrowUpCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {trx.description}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {dateLabel} · {trx.paymentMethod}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Líquido:{' '}
                        <strong className="font-mono-num text-emerald-700 dark:text-emerald-400">
                          {formatCurrencyBRL(netVal)}
                        </strong>
                        {feeVal > 0
                          ? ` | Bruto: ${formatCurrencyBRL(grossVal)} - Taxa ${formatPercentBR(feePct)}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-num shrink-0 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    + {formatCurrencyBRL(netVal)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
