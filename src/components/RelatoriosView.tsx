import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Car,
  Copy,
  CreditCard,
  Droplets,
  FileDown,
  FileText,
  Loader2,
  Package,
  Users,
  Wallet,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatCurrencyBRL,
  formatPhoneDisplay,
  formatPlateDisplay,
} from '../data/fipeCatalog';
import { generateRelatorioPdf } from '../utils/reportPdfGenerator';
import { ProUpgradeGate } from './ProUpgradeGate';

type ReportPreset = 'hoje' | 'semana' | 'mes' | '30dias' | 'personalizado';
type ReportScope =
  | 'completo'
  | 'financeiro'
  | 'servicos'
  | 'comissoes'
  | 'pagamentos'
  | 'clientes'
  | 'estoque';

const REPORT_TITLES: Record<ReportScope, string> = {
  completo: 'Relatório Gerencial Completo',
  financeiro: 'Relatório de Resumo Financeiro',
  servicos: 'Relatório de Lavagens e Ticket Médio',
  comissoes: 'Relatório de Comissões da Equipe',
  pagamentos: 'Relatório de Meios de Pagamento e Taxas',
  clientes: 'Relatório de Recorrência de Clientes',
  estoque: 'Relatório de Estoque e Consumo',
};

function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateBRFromInput(ymd: string): string {
  const [y, m, d] = ymd.split('-');
  if (!y || !m || !d) return ymd;
  return `${d}/${m}/${y}`;
}

function getPresetRange(preset: Exclude<ReportPreset, 'personalizado'>): {
  start: string;
  end: string;
} {
  const now = new Date();
  const end = toDateInputValue(now);

  if (preset === 'hoje') {
    return { start: end, end };
  }
  if (preset === 'semana') {
    const startDt = new Date(now);
    startDt.setDate(now.getDate() - 6);
    return { start: toDateInputValue(startDt), end };
  }
  if (preset === 'mes') {
    const startDt = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: toDateInputValue(startDt), end };
  }
  const startDt = new Date(now);
  startDt.setDate(now.getDate() - 29);
  return { start: toDateInputValue(startDt), end };
}

function parsePaymentGroup(raw: string): 'Pix' | 'Dinheiro' | 'Cartão de Débito' | 'Cartão de Crédito' {
  const lower = raw.toLowerCase();
  if (lower.includes('pix')) return 'Pix';
  if (lower.includes('dinheiro')) return 'Dinheiro';
  if (lower.includes('débito') || lower.includes('debito')) return 'Cartão de Débito';
  if (lower.includes('crédito') || lower.includes('credito') || /\d+\s*x/.test(lower)) {
    return 'Cartão de Crédito';
  }
  if (lower.includes('cartão') || lower.includes('cartao')) return 'Cartão de Débito';
  return 'Pix';
}

export function RelatoriosView() {
  const { state, isPro, showToast } = useLavaFacil();
  const { shopSettings } = state;

  const initialRange = useMemo(() => getPresetRange('mes'), []);
  const [preset, setPreset] = useState<ReportPreset>('mes');
  const [startDate, setStartDate] = useState<string>(initialRange.start);
  const [endDate, setEndDate] = useState<string>(initialRange.end);
  const [scope, setScope] = useState<ReportScope>('completo');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const handleSelectPreset = (next: Exclude<ReportPreset, 'personalizado'>) => {
    setPreset(next);
    const range = getPresetRange(next);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const rangeBounds = useMemo(() => {
    const s = startDate <= endDate ? startDate : endDate;
    const e = startDate <= endDate ? endDate : startDate;
    const startMs = new Date(`${s}T00:00:00`).getTime();
    const endMs = new Date(`${e}T23:59:59.999`).getTime();
    return {
      startStr: s,
      endStr: e,
      startMs,
      endMs,
      periodLabel: `Período: ${formatDateBRFromInput(s)} a ${formatDateBRFromInput(e)}`,
    };
  }, [startDate, endDate]);

  const inRange = (isoDate: string): boolean => {
    const t = new Date(isoDate).getTime();
    return t >= rangeBounds.startMs && t <= rangeBounds.endMs;
  };

  const periodOrders = useMemo(
    () =>
      state.orders.filter(
        (o) =>
          o.status === 'Concluído' && inRange(o.completedAt || o.createdAt)
      ),
    [state.orders, rangeBounds] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const periodTransactions = useMemo(
    () => state.transactions.filter((t) => inRange(t.date)),
    [state.transactions, rangeBounds] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const periodIncomes = useMemo(
    () => periodTransactions.filter((t) => t.type === 'entrada'),
    [periodTransactions]
  );

  const periodExpenses = useMemo(
    () => periodTransactions.filter((t) => t.type === 'saida'),
    [periodTransactions]
  );

  // 1) Resumo Financeiro
  const financialSummary = useMemo(() => {
    const gross = periodIncomes.reduce(
      (sum, t) => sum + (t.grossAmount ?? t.amount),
      0
    );
    const fees = periodIncomes.reduce((sum, t) => sum + (t.feeAmount ?? 0), 0);
    const net = periodIncomes.reduce(
      (sum, t) => sum + (t.netAmount ?? t.amount),
      0
    );
    const expenses = periodExpenses.reduce((sum, t) => sum + t.amount, 0);
    const balance = net - expenses;
    return { gross, fees, net, expenses, balance };
  }, [periodIncomes, periodExpenses]);

  // 2) Carros lavados, Serviços mais vendidos & Ticket Médio
  const servicesReport = useMemo(() => {
    const count = periodOrders.length;
    const totalSales = periodOrders.reduce(
      (sum, o) => sum + (o.grossAmount ?? o.price),
      0
    );
    const ticketMedio = count > 0 ? totalSales / count : 0;

    const svcMap = new Map<string, { name: string; qty: number; total: number }>();
    for (const o of periodOrders) {
      const key = o.serviceType.trim() || 'Serviço';
      const cur = svcMap.get(key) || { name: key, qty: 0, total: 0 };
      cur.qty += 1;
      cur.total += o.grossAmount ?? o.price;
      svcMap.set(key, cur);
    }

    const ranking = Array.from(svcMap.values()).sort(
      (a, b) => b.qty - a.qty || b.total - a.total
    );

    return { count, totalSales, ticketMedio, ranking };
  }, [periodOrders]);

  // 3) Comissões por Funcionário
  const commissionsReport = useMemo(() => {
    const map = new Map<
      string,
      {
        staffId: string;
        name: string;
        carsCount: number;
        totalCommission: number;
        paidCommission: number;
        pendingCommission: number;
      }
    >();

    for (const o of periodOrders) {
      if (!o.staffId) continue;
      if (o.staffId === state.adminProfile.id) continue;
      const member = state.staff.find((s) => s.id === o.staffId);
      const name = member?.name || 'Funcionário';
      const base = o.grossAmount ?? o.price;
      const commValue =
        o.commissionPercent > 0
          ? Math.round(base * (o.commissionPercent / 100) * 100) / 100
          : 0;

      const cur = map.get(o.staffId) || {
        staffId: o.staffId,
        name,
        carsCount: 0,
        totalCommission: 0,
        paidCommission: 0,
        pendingCommission: 0,
      };
      cur.carsCount += 1;
      cur.totalCommission += commValue;
      if (o.commissionSettled) {
        cur.paidCommission += commValue;
      } else {
        cur.pendingCommission += commValue;
      }
      map.set(o.staffId, cur);
    }

    const rows = Array.from(map.values()).sort(
      (a, b) => b.totalCommission - a.totalCommission || b.carsCount - a.carsCount
    );
    const totals = rows.reduce(
      (acc, r) => ({
        carsCount: acc.carsCount + r.carsCount,
        totalCommission: acc.totalCommission + r.totalCommission,
        paidCommission: acc.paidCommission + r.paidCommission,
        pendingCommission: acc.pendingCommission + r.pendingCommission,
      }),
      {
        carsCount: 0,
        totalCommission: 0,
        paidCommission: 0,
        pendingCommission: 0,
      }
    );

    return { rows, totals };
  }, [periodOrders, state.staff, state.adminProfile.id]);

  // 4) Meios de Pagamento e Taxas
  const paymentReport = useMemo(() => {
    const groups: Record<
      'Pix' | 'Dinheiro' | 'Cartão de Débito' | 'Cartão de Crédito',
      { count: number; gross: number; fee: number; net: number; parceladoCount: number }
    > = {
      Pix: { count: 0, gross: 0, fee: 0, net: 0, parceladoCount: 0 },
      Dinheiro: { count: 0, gross: 0, fee: 0, net: 0, parceladoCount: 0 },
      'Cartão de Débito': { count: 0, gross: 0, fee: 0, net: 0, parceladoCount: 0 },
      'Cartão de Crédito': { count: 0, gross: 0, fee: 0, net: 0, parceladoCount: 0 },
    };

    for (const trx of periodIncomes) {
      const grp = parsePaymentGroup(trx.paymentMethod);
      const gross = trx.grossAmount ?? trx.amount;
      const fee = trx.feeAmount ?? 0;
      const net = trx.netAmount ?? trx.amount;
      groups[grp].count += 1;
      groups[grp].gross += gross;
      groups[grp].fee += fee;
      groups[grp].net += net;
      if (grp === 'Cartão de Crédito' && (trx.installments ?? 1) > 1) {
        groups[grp].parceladoCount += 1;
      }
    }

    return (
      ['Pix', 'Dinheiro', 'Cartão de Débito', 'Cartão de Crédito'] as const
    ).map((key) => ({
      label: key,
      ...groups[key],
    }));
  }, [periodIncomes]);

  // 5) Clientes Recorrentes e Sem Retorno (> 30 dias)
  const customerRetention = useMemo(() => {
    const nowMs = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    const customerStats = state.customers.map((c) => {
      const custOrders = state.orders
        .filter((o) => o.customerId === c.id && o.status === 'Concluído')
        .sort(
          (a, b) =>
            new Date(b.completedAt || b.createdAt).getTime() -
            new Date(a.completedAt || a.createdAt).getTime()
        );
      const vehicle = state.vehicles.find((v) => v.customerId === c.id);
      const lastOrder = custOrders[0];
      const lastVisitIso = lastOrder ? lastOrder.completedAt || lastOrder.createdAt : null;
      const daysSince = lastVisitIso
        ? Math.floor((nowMs - new Date(lastVisitIso).getTime()) / (1000 * 60 * 60 * 24))
        : null;

      return {
        customer: c,
        plate: vehicle?.plate || lastOrder?.plate || '',
        model: vehicle?.model || '',
        totalWashes: custOrders.length,
        lastVisitIso,
        daysSince,
        isInactive30Plus: lastVisitIso
          ? nowMs - new Date(lastVisitIso).getTime() > thirtyDaysMs
          : false,
      };
    });

    const recurrent = customerStats
      .filter((item) => item.totalWashes >= 2)
      .sort((a, b) => b.totalWashes - a.totalWashes);

    const inactive30Plus = customerStats
      .filter((item) => item.isInactive30Plus)
      .sort((a, b) => (b.daysSince ?? 0) - (a.daysSince ?? 0));

    return { recurrent, inactive30Plus };
  }, [state.customers, state.orders, state.vehicles]);

  // 6) Estoque e Consumo de Produtos
  const inventoryReport = useMemo(() => {
    const productExpenses = periodExpenses
      .filter((t) => t.category === 'Produtos')
      .sort((a, b) => b.amount - a.amount);
    const totalProductSpent = productExpenses.reduce((s, t) => s + t.amount, 0);
    const lowStockItems = state.inventory.filter(
      (i) => i.quantity <= i.minQuantity
    );
    return {
      productExpenses,
      totalProductSpent,
      lowStockItems,
      totalItemsCount: state.inventory.length,
    };
  }, [periodExpenses, state.inventory]);

  // Company institutional header lines (omitting empty values cleanly)
  const companyAddressLines = useMemo(() => {
    const streetNum = [shopSettings.street?.trim(), shopSettings.number?.trim()]
      .filter(Boolean)
      .join(', ');
    const line1 = [
      streetNum,
      shopSettings.complement?.trim(),
      shopSettings.neighborhood?.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    const cityState =
      shopSettings.city?.trim() && shopSettings.state?.trim()
        ? `${shopSettings.city.trim()}/${shopSettings.state.trim()}`
        : shopSettings.city?.trim() || shopSettings.state?.trim() || '';
    const cepPart = shopSettings.cep?.trim()
      ? `CEP ${shopSettings.cep.trim()}`
      : '';
    const line2 = [cityState, cepPart].filter(Boolean).join(' · ');

    return [line1, line2].filter(Boolean);
  }, [shopSettings]);

  const companyContactLine = useMemo(() => {
    const phonePart = shopSettings.phone?.trim()
      ? `Tel/WhatsApp: ${formatPhoneDisplay(shopSettings.phone.trim())}`
      : '';
    const emailPart = shopSettings.email?.trim()
      ? `E-mail: ${shopSettings.email.trim()}`
      : '';
    return [phonePart, emailPart].filter(Boolean).join(' · ');
  }, [shopSettings.phone, shopSettings.email]);

  const issuedAtLabel = useMemo(() => {
    const now = new Date();
    return `${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString(
      'pt-BR',
      { hour: '2-digit', minute: '2-digit' }
    )}`;
  }, []);

  const showBlock = (key: Exclude<ReportScope, 'completo'>) =>
    scope === 'completo' || scope === key;

  const handleCopyWhatsApp = async () => {
    const lines: string[] = [];
    lines.push(`*${shopSettings.name || 'LavaFácil'}*`);
    if (shopSettings.cnpj?.trim()) lines.push(`CNPJ: ${shopSettings.cnpj.trim()}`);
    lines.push(`*${REPORT_TITLES[scope]}*`);
    lines.push(rangeBounds.periodLabel);
    lines.push('');

    if (showBlock('financeiro')) {
      lines.push('*1. Resumo Financeiro*');
      lines.push(`• Faturamento bruto: ${formatCurrencyBRL(financialSummary.gross)}`);
      lines.push(`• Taxas maquininha: -${formatCurrencyBRL(financialSummary.fees)}`);
      lines.push(`• Faturamento líquido: ${formatCurrencyBRL(financialSummary.net)}`);
      lines.push(`• Gastos e saídas: -${formatCurrencyBRL(financialSummary.expenses)}`);
      lines.push(`• Saldo do período: ${formatCurrencyBRL(financialSummary.balance)}`);
      lines.push('');
    }
    if (showBlock('servicos')) {
      lines.push('*2. Carros Lavados e Ticket Médio*');
      lines.push(`• Carros lavados: ${servicesReport.count}`);
      lines.push(`• Ticket médio: ${formatCurrencyBRL(servicesReport.ticketMedio)}`);
      servicesReport.ranking.slice(0, 5).forEach((s) => {
        lines.push(`  - ${s.name}: ${s.qty}x (${formatCurrencyBRL(s.total)})`);
      });
      lines.push('');
    }
    if (showBlock('comissoes')) {
      lines.push('*3. Comissões da Equipe*');
      if (commissionsReport.rows.length === 0) {
        lines.push('• Nenhuma comissão no período.');
      } else {
        commissionsReport.rows.forEach((r) => {
          lines.push(
            `• ${r.name}: ${r.carsCount} carro(s) · Gerada ${formatCurrencyBRL(r.totalCommission)} (Pendente: ${formatCurrencyBRL(r.pendingCommission)})`
          );
        });
      }
      lines.push('');
    }
    if (showBlock('pagamentos')) {
      lines.push('*4. Meios de Pagamento*');
      paymentReport.forEach((p) => {
        if (p.count > 0) {
          lines.push(
            `• ${p.label}: ${p.count}x · Bruto ${formatCurrencyBRL(p.gross)} · Líquido ${formatCurrencyBRL(p.net)}`
          );
        }
      });
      lines.push('');
    }
    if (showBlock('clientes')) {
      lines.push('*5. Clientes e Recorrência*');
      lines.push(`• Clientes recorrentes (2+): ${customerRetention.recurrent.length}`);
      lines.push(`• Sem retorno (+30 dias): ${customerRetention.inactive30Plus.length}`);
      lines.push('');
    }
    if (showBlock('estoque')) {
      lines.push('*6. Estoque e Produtos*');
      lines.push(`• Gastos com produtos: ${formatCurrencyBRL(inventoryReport.totalProductSpent)}`);
      lines.push(`• Itens em estoque baixo: ${inventoryReport.lowStockItems.length}`);
    }

    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Resumo do relatório copiado para o WhatsApp!');
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleGeneratePdf = async () => {
    if (!isPro) {
      showToast('Recurso exclusivo do plano Gestão Total Pro.', 'warning');
      return;
    }
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 80));
      generateRelatorioPdf({
        shopSettings,
        companyAddressLines,
        companyContactLine,
        reportTitle: REPORT_TITLES[scope],
        periodLabel: rangeBounds.periodLabel,
        issuedAtLabel,
        includeBlocks: {
          financeiro: showBlock('financeiro'),
          servicos: showBlock('servicos'),
          comissoes: showBlock('comissoes'),
          pagamentos: showBlock('pagamentos'),
          clientes: showBlock('clientes'),
          estoque: showBlock('estoque'),
        },
        financialSummary,
        servicesReport,
        commissionsReport,
        paymentReport,
        customerRetention,
        inventoryReport: {
          ...inventoryReport,
          allItems: state.inventory,
        },
      });
      showToast('PDF "relatorio-lavafacil.pdf" gerado com sucesso!');
    } catch (error) {
      console.error('Erro ao gerar PDF:', error);
      showToast('Não foi possível gerar o PDF neste navegador.', 'warning');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (!isPro) {
    return <ProUpgradeGate featureName="Relatórios Gerenciais em PDF" />;
  }

  return (
    <div className="space-y-4">
      {/* Controls & Filters (hidden on PDF print) */}
      <div className="no-print space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Relatórios Gerenciais
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pronto para exportar em PDF com o cabeçalho oficial da sua empresa
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Copy className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Copiar para WhatsApp</span>
            </button>

            <button
              type="button"
              disabled={isGeneratingPdf}
              onClick={handleGeneratePdf}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white transition-colors hover:bg-sky-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-75 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {isGeneratingPdf ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Gerando PDF...</span>
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  <span>Gerar / Baixar PDF</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Period Presets */}
        <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'hoje', label: 'Hoje' },
                { id: 'semana', label: 'Esta Semana' },
                { id: 'mes', label: 'Este Mês' },
                { id: '30dias', label: 'Últimos 30 dias' },
                { id: 'personalizado', label: 'Personalizado' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  opt.id === 'personalizado'
                    ? setPreset('personalizado')
                    : handleSelectPreset(opt.id)
                }
                className={`min-h-[38px] shrink-0 rounded-xl border px-3 text-xs font-bold transition-colors ${
                  preset === opt.id
                    ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Data inicial
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setPreset('personalizado');
                  setStartDate(e.target.value);
                }}
                className="font-mono-num min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Data final
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setPreset('personalizado');
                  setEndDate(e.target.value);
                }}
                className="font-mono-num min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Relatório exibido
              </label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as ReportScope)}
                className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="completo">Completo (Todos os 6 blocos)</option>
                <option value="financeiro">1. Resumo Financeiro</option>
                <option value="servicos">2. Lavagens e Ticket Médio</option>
                <option value="comissoes">3. Comissões da Equipe</option>
                <option value="pagamentos">4. Meios de Pagamento e Taxas</option>
                <option value="clientes">5. Clientes e Recorrência</option>
                <option value="estoque">6. Estoque e Consumo</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Printable A4 Report Document */}
      <article className="print-report-sheet space-y-5 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xs">
        {/* Institutional Header pulled automatically from shopSettings */}
        <header className="border-b-2 border-slate-900 pb-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 shrink-0 text-sky-700" />
                <h1 className="font-display text-xl font-extrabold tracking-tight text-slate-950">
                  {shopSettings.name || 'LavaFácil'}
                </h1>
              </div>

              {shopSettings.cnpj?.trim() && (
                <p className="font-mono-num text-xs font-semibold text-slate-700">
                  CNPJ: {shopSettings.cnpj.trim()}
                </p>
              )}

              {companyAddressLines.map((line, i) => (
                <p key={i} className="text-xs text-slate-600">
                  {line}
                </p>
              ))}

              {companyContactLine && (
                <p className="text-xs font-medium text-slate-700">
                  {companyContactLine}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left sm:text-right">
              <p className="text-xs font-extrabold uppercase tracking-wider text-sky-800">
                {REPORT_TITLES[scope]}
              </p>
              <p className="font-mono-num mt-1 flex items-center gap-1.5 text-xs font-bold text-slate-900 sm:justify-end">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                <span>{rangeBounds.periodLabel}</span>
              </p>
              <p className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                Emitido em: {issuedAtLabel}
              </p>
            </div>
          </div>
        </header>

        {/* Block 1: Resumo Financeiro */}
        {showBlock('financeiro') && (
          <section className="print-block space-y-2.5">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-1.5 text-sm font-extrabold uppercase tracking-wide text-slate-900">
              <Wallet className="h-4 w-4 text-sky-700" />
              <span>1. Resumo Financeiro</span>
            </h3>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  Faturamento Bruto
                </p>
                <p className="font-mono-num mt-1 text-base font-extrabold text-slate-900">
                  {formatCurrencyBRL(financialSummary.gross)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  Taxas Maquininha
                </p>
                <p className="font-mono-num mt-1 text-base font-extrabold text-rose-700">
                  - {formatCurrencyBRL(financialSummary.fees)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  Faturamento Líquido
                </p>
                <p className="font-mono-num mt-1 text-base font-extrabold text-sky-800">
                  {formatCurrencyBRL(financialSummary.net)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  Gastos e Saídas
                </p>
                <p className="font-mono-num mt-1 text-base font-extrabold text-rose-700">
                  - {formatCurrencyBRL(financialSummary.expenses)}
                </p>
              </div>
              <div className="col-span-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 sm:col-span-1">
                <p className="text-[11px] font-bold text-emerald-800">
                  Saldo do Período
                </p>
                <p
                  className={`font-mono-num mt-1 text-base font-extrabold ${
                    financialSummary.balance >= 0
                      ? 'text-emerald-800'
                      : 'text-rose-700'
                  }`}
                >
                  {formatCurrencyBRL(financialSummary.balance)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Block 2: Quantidade de Carros Lavados, Serviços mais vendidos e Ticket Médio */}
        {showBlock('servicos') && (
          <section className="print-block space-y-2.5">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-1.5 text-sm font-extrabold uppercase tracking-wide text-slate-900">
              <Car className="h-4 w-4 text-sky-700" />
              <span>2. Carros Lavados, Serviços Mais Vendidos e Ticket Médio</span>
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  Carros Lavados no Período
                </p>
                <p className="font-mono-num mt-1 text-xl font-extrabold text-slate-900">
                  {servicesReport.count}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  Ticket Médio por Veículo
                </p>
                <p className="font-mono-num mt-1 text-xl font-extrabold text-sky-800">
                  {formatCurrencyBRL(servicesReport.ticketMedio)}
                </p>
              </div>
            </div>

            {servicesReport.ranking.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                Nenhuma lavagem concluída no período selecionado.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Serviço</th>
                      <th className="px-3 py-2 text-right">Qtd</th>
                      <th className="px-3 py-2 text-right">Faturamento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {servicesReport.ranking.map((item) => (
                      <tr key={item.name}>
                        <td className="px-3 py-2 font-semibold text-slate-800">
                          {item.name}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right font-bold text-slate-900">
                          {item.qty}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right font-bold text-slate-900">
                          {formatCurrencyBRL(item.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Block 3: Comissões por Funcionário */}
        {showBlock('comissoes') && (
          <section className="print-block space-y-2.5">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-1.5 text-sm font-extrabold uppercase tracking-wide text-slate-900">
              <Users className="h-4 w-4 text-sky-700" />
              <span>3. Comissões por Funcionário</span>
            </h3>

            {commissionsReport.rows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                Nenhuma comissão registrada para funcionários neste período.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Funcionário</th>
                      <th className="px-3 py-2 text-right">Carros</th>
                      <th className="px-3 py-2 text-right">Gerada</th>
                      <th className="px-3 py-2 text-right">Paga</th>
                      <th className="px-3 py-2 text-right">Pendente</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {commissionsReport.rows.map((row) => (
                      <tr key={row.staffId}>
                        <td className="px-3 py-2 font-semibold text-slate-800">
                          {row.name}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right">
                          {row.carsCount}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right font-bold text-slate-900">
                          {formatCurrencyBRL(row.totalCommission)}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right font-semibold text-emerald-700">
                          {formatCurrencyBRL(row.paidCommission)}
                        </td>
                        <td className="font-mono-num px-3 py-2 text-right font-semibold text-amber-700">
                          {formatCurrencyBRL(row.pendingCommission)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <td className="px-3 py-2">Total</td>
                      <td className="font-mono-num px-3 py-2 text-right">
                        {commissionsReport.totals.carsCount}
                      </td>
                      <td className="font-mono-num px-3 py-2 text-right">
                        {formatCurrencyBRL(
                          commissionsReport.totals.totalCommission
                        )}
                      </td>
                      <td className="font-mono-num px-3 py-2 text-right text-emerald-700">
                        {formatCurrencyBRL(
                          commissionsReport.totals.paidCommission
                        )}
                      </td>
                      <td className="font-mono-num px-3 py-2 text-right text-amber-700">
                        {formatCurrencyBRL(
                          commissionsReport.totals.pendingCommission
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Block 4: Meios de Pagamento e Taxas */}
        {showBlock('pagamentos') && (
          <section className="print-block space-y-2.5">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-1.5 text-sm font-extrabold uppercase tracking-wide text-slate-900">
              <CreditCard className="h-4 w-4 text-sky-700" />
              <span>4. Meios de Pagamento e Taxas</span>
            </h3>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Forma de Pagamento</th>
                    <th className="px-3 py-2 text-right">Qtd</th>
                    <th className="px-3 py-2 text-right">Bruto</th>
                    <th className="px-3 py-2 text-right">Taxas</th>
                    <th className="px-3 py-2 text-right">Líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paymentReport.map((row) => (
                    <tr key={row.label}>
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        {row.label}
                        {row.parceladoCount > 0 && (
                          <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                            ({row.parceladoCount} parcelado
                            {row.parceladoCount > 1 ? 's' : ''})
                          </span>
                        )}
                      </td>
                      <td className="font-mono-num px-3 py-2 text-right">
                        {row.count}
                      </td>
                      <td className="font-mono-num px-3 py-2 text-right">
                        {formatCurrencyBRL(row.gross)}
                      </td>
                      <td className="font-mono-num px-3 py-2 text-right text-rose-700">
                        {row.fee > 0
                          ? `- ${formatCurrencyBRL(row.fee)}`
                          : formatCurrencyBRL(0)}
                      </td>
                      <td className="font-mono-num px-3 py-2 text-right font-bold text-slate-900">
                        {formatCurrencyBRL(row.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Block 5: Clientes Recorrentes e Sem Retorno (> 30 dias) */}
        {showBlock('clientes') && (
          <section className="print-block space-y-2.5">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-1.5 text-sm font-extrabold uppercase tracking-wide text-slate-900">
              <Droplets className="h-4 w-4 text-sky-700" />
              <span>5. Clientes Recorrentes e Sem Retorno (+30 dias)</span>
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="mb-2 text-xs font-bold text-emerald-800">
                  Clientes Recorrentes (2+ lavagens) ·{' '}
                  {customerRetention.recurrent.length}
                </p>
                {customerRetention.recurrent.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhum cliente com 2 ou mais lavagens ainda.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-xs">
                    {customerRetention.recurrent.map((item) => (
                      <li
                        key={item.customer.id}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">
                            {item.customer.name}
                          </p>
                          <p className="font-mono-num text-[11px] text-slate-500">
                            {item.plate ? formatPlateDisplay(item.plate) : ''}
                            {item.lastVisitIso
                              ? ` · Última: ${new Date(
                                  item.lastVisitIso
                                ).toLocaleDateString('pt-BR')}`
                              : ''}
                          </p>
                        </div>
                        <span className="font-mono-num shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {item.totalWashes}x
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <p className="mb-2 text-xs font-bold text-amber-800">
                  Sem retorno há mais de 30 dias ·{' '}
                  {customerRetention.inactive30Plus.length}
                </p>
                {customerRetention.inactive30Plus.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Todos os clientes retornaram nos últimos 30 dias.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-xs">
                    {customerRetention.inactive30Plus.map((item) => (
                      <li
                        key={item.customer.id}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">
                            {item.customer.name}
                          </p>
                          <p className="font-mono-num text-[11px] text-slate-500">
                            {item.customer.phone
                              ? formatPhoneDisplay(item.customer.phone)
                              : 'Sem telefone'}
                            {item.lastVisitIso
                              ? ` · ${new Date(
                                  item.lastVisitIso
                                ).toLocaleDateString('pt-BR')}`
                              : ''}
                          </p>
                        </div>
                        <span className="font-mono-num shrink-0 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          {item.daysSince}d
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Block 6: Estoque e Consumo de Produtos */}
        {showBlock('estoque') && (
          <section className="print-block space-y-2.5">
            <h3 className="flex items-center gap-2 border-b border-slate-200 pb-1.5 text-sm font-extrabold uppercase tracking-wide text-slate-900">
              <Package className="h-4 w-4 text-sky-700" />
              <span>6. Estoque e Consumo de Produtos</span>
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800">
                    Maiores Gastos com Produtos no Período
                  </p>
                  <span className="font-mono-num text-xs font-extrabold text-rose-700">
                    {formatCurrencyBRL(inventoryReport.totalProductSpent)}
                  </span>
                </div>
                {inventoryReport.productExpenses.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhuma compra de produto lançada neste período.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-xs">
                    {inventoryReport.productExpenses.slice(0, 5).map((exp) => (
                      <li
                        key={exp.id}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <span className="truncate text-slate-700">
                          {exp.description}
                        </span>
                        <span className="font-mono-num shrink-0 font-bold text-slate-900">
                          {formatCurrencyBRL(exp.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1 text-xs font-bold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Itens com Estoque Baixo</span>
                  </p>
                  <span className="font-mono-num text-xs font-bold text-slate-500">
                    {inventoryReport.lowStockItems.length} de{' '}
                    {inventoryReport.totalItemsCount}
                  </span>
                </div>
                {inventoryReport.lowStockItems.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Todos os insumos estão acima do nível mínimo.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-xs">
                    {inventoryReport.lowStockItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <span className="truncate font-semibold text-slate-800">
                          {item.name}
                        </span>
                        <span className="font-mono-num shrink-0 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                          {item.quantity} / mín {item.minQuantity} {item.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Print Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
          <span>
            Documento gerado por {shopSettings.name || 'LavaFácil'}
          </span>
          <span className="no-print flex items-center gap-1 font-medium text-sky-700">
            <FileText className="h-3.5 w-3.5" />
            <span>Exportação direta em PDF (A4)</span>
          </span>
        </footer>
      </article>
    </div>
  );
}
