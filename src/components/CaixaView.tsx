import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  FileDown,
  Lock,
  MessageCircle,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Unlock,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatCurrencyBRL,
  formatPhoneDisplay,
  formatPlateDisplay,
  normalizePlate,
} from '../data/fipeCatalog';
import { WashOrder, WashStatus } from '../types/lavafacil';
import {
  buildCompanyHeaderDetails,
  generateCaixaTurnoPdf,
} from '../utils/reportPdfGenerator';
import {
  buildCustomerReadyWhatsAppMessage,
  buildWhatsAppSendUrl,
} from '../utils/roles';
import { BottomSheet } from './BottomSheet';
import { CompanyLogo } from './CompanyLogo';
import { CompleteWashSheet } from './CompleteWashSheet';

type CaixaFilter = 'Pronto' | 'EmAtendimento' | 'ConcluidoHoje';

interface CashShiftClosure {
  openedAt: string;
  closedAt: string;
  openingFloat: number;
  expectedDrawerCash: number;
  countedCash: number;
  difference: number;
  pixTotal: number;
  cardTotal: number;
  cashTotal: number;
  refundsTotal: number;
  operatorName: string;
  notes?: string;
}

interface CashShiftState {
  status: 'fechado' | 'aberto';
  openedAt?: string;
  openingFloat: number;
  operatorName?: string;
  lastClosure?: CashShiftClosure;
}

const DEFAULT_SHIFT_STATE: CashShiftState = {
  status: 'fechado',
  openingFloat: 0,
};

function isSameCalendarDay(isoA: string, dateB: Date): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

function classifyPaymentBucket(method?: string): 'pix' | 'dinheiro' | 'cartao' {
  const norm = (method || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (norm.includes('pix')) return 'pix';
  if (norm.includes('dinheiro') || norm.includes('especie')) return 'dinheiro';
  return 'cartao';
}

function parseBRLInput(raw: string): number {
  const cleaned = raw.replace(/\s/g, '').replace(',', '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

export function CaixaView() {
  const { state, currentUser, isPro, roleCapabilities, showToast } =
    useLavaFacil();

  const [filter, setFilter] = useState<CaixaFilter>('Pronto');
  const [searchTerm, setSearchTerm] = useState('');
  const [orderToComplete, setOrderToComplete] = useState<WashOrder | null>(null);

  // Controle de Turno Local do Caixa
  const shiftStorageKey =
    currentUser?.empresaId && currentUser?.id
      ? `lavafacil_caixa_shift_v1_${currentUser.empresaId}_${currentUser.id}`
      : '';

  const [shiftState, setShiftState] =
    useState<CashShiftState>(DEFAULT_SHIFT_STATE);
  const [openShiftSheet, setOpenShiftSheet] = useState(false);
  const [openingFloatInput, setOpeningFloatInput] = useState('100');
  const [closeShiftSheet, setCloseShiftSheet] = useState(false);
  const [countedCashInput, setCountedCashInput] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [shiftReceiptOpen, setShiftReceiptOpen] = useState(false);

  useEffect(() => {
    if (!shiftStorageKey) {
      setShiftState(DEFAULT_SHIFT_STATE);
      return;
    }
    try {
      const raw = localStorage.getItem(shiftStorageKey);
      if (!raw) {
        setShiftState(DEFAULT_SHIFT_STATE);
        return;
      }
      const parsed = JSON.parse(raw) as CashShiftState;
      if (parsed && (parsed.status === 'aberto' || parsed.status === 'fechado')) {
        setShiftState({
          status: parsed.status,
          openedAt: parsed.openedAt,
          openingFloat: Number(parsed.openingFloat) || 0,
          operatorName: parsed.operatorName,
          lastClosure: parsed.lastClosure,
        });
      }
    } catch {
      setShiftState(DEFAULT_SHIFT_STATE);
    }
  }, [shiftStorageKey]);

  const persistShiftState = (next: CashShiftState) => {
    setShiftState(next);
    if (!shiftStorageKey) return;
    try {
      localStorage.setItem(shiftStorageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const today = new Date();
  const normalizedSearch = normalizePlate(searchTerm);
  const rawLower = searchTerm.trim().toLowerCase();

  const readyOrders = useMemo(
    () =>
      state.orders
        .filter((o) => o.status === 'Pronto')
        .sort(
          (a, b) =>
            new Date(a.statusChangedAt || a.createdAt).getTime() -
            new Date(b.statusChangedAt || b.createdAt).getTime()
        ),
    [state.orders]
  );

  const inProgressOrders = useMemo(
    () =>
      state.orders
        .filter((o) => o.status === 'Lavando' || o.status === 'Aguardando')
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        ),
    [state.orders]
  );

  const completedTodayOrders = useMemo(
    () =>
      state.orders
        .filter(
          (o) =>
            o.status === 'Concluído' &&
            isSameCalendarDay(o.completedAt || o.createdAt, today)
        )
        .sort(
          (a, b) =>
            new Date(b.completedAt || b.createdAt).getTime() -
            new Date(a.completedAt || a.createdAt).getTime()
        ),
    [state.orders] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const todayTotals = useMemo(() => {
    const todayDate = new Date();
    let pix = 0;
    let dinheiro = 0;
    let cartao = 0;
    let estornos = 0;
    let estornosDinheiro = 0;

    for (const t of state.transactions) {
      if (!isSameCalendarDay(t.date, todayDate)) continue;
      if (t.type === 'entrada') {
        const bucket = classifyPaymentBucket(t.paymentMethod);
        if (bucket === 'pix') pix += t.amount;
        else if (bucket === 'dinheiro') dinheiro += t.amount;
        else cartao += t.amount;
      } else if (t.type === 'saida' && t.category === 'Estorno') {
        estornos += t.amount;
        if (classifyPaymentBucket(t.paymentMethod) === 'dinheiro') {
          estornosDinheiro += t.amount;
        }
      }
    }

    const totalLiquido = Math.max(0, pix + dinheiro + cartao - estornos);
    return {
      pix,
      dinheiro,
      cartao,
      estornos,
      estornosDinheiro,
      totalLiquido,
    };
  }, [state.transactions]);

  const activeShiftTotals = useMemo(() => {
    if (shiftState.status !== 'aberto' || !shiftState.openedAt) {
      return {
        pix: todayTotals.pix,
        dinheiro: todayTotals.dinheiro,
        cartao: todayTotals.cartao,
        estornos: todayTotals.estornos,
        estornosDinheiro: todayTotals.estornosDinheiro,
        totalLiquido: todayTotals.totalLiquido,
        expectedDrawerCash: Math.max(
          0,
          shiftState.openingFloat +
            todayTotals.dinheiro -
            todayTotals.estornosDinheiro
        ),
      };
    }

    const openedMs = new Date(shiftState.openedAt).getTime();
    let pix = 0;
    let dinheiro = 0;
    let cartao = 0;
    let estornos = 0;
    let estornosDinheiro = 0;

    for (const t of state.transactions) {
      const txMs = new Date(t.date).getTime();
      if (!Number.isFinite(txMs) || txMs < openedMs) continue;
      if (t.type === 'entrada') {
        const bucket = classifyPaymentBucket(t.paymentMethod);
        if (bucket === 'pix') pix += t.amount;
        else if (bucket === 'dinheiro') dinheiro += t.amount;
        else cartao += t.amount;
      } else if (t.type === 'saida' && t.category === 'Estorno') {
        estornos += t.amount;
        if (classifyPaymentBucket(t.paymentMethod) === 'dinheiro') {
          estornosDinheiro += t.amount;
        }
      }
    }

    const totalLiquido = Math.max(0, pix + dinheiro + cartao - estornos);
    const expectedDrawerCash = Math.max(
      0,
      Math.round((shiftState.openingFloat + dinheiro - estornosDinheiro) * 100) /
        100
    );

    return {
      pix,
      dinheiro,
      cartao,
      estornos,
      estornosDinheiro,
      totalLiquido,
      expectedDrawerCash,
    };
  }, [shiftState, state.transactions, todayTotals]);

  const companyHeaderDetails = useMemo(
    () => buildCompanyHeaderDetails(state.shopSettings),
    [state.shopSettings]
  );

  const activeReceiptSummary = useMemo(() => {
    if (shiftState.status === 'aberto') {
      return {
        isClosed: false,
        operatorName:
          shiftState.operatorName || currentUser?.name || 'Operador de Caixa',
        openedAt: shiftState.openedAt,
        closedAt: undefined as string | undefined,
        openingFloat: shiftState.openingFloat,
        pixTotal: activeShiftTotals.pix,
        cardTotal: activeShiftTotals.cartao,
        cashTotal: activeShiftTotals.dinheiro,
        refundsTotal: activeShiftTotals.estornos,
        expectedDrawerCash: activeShiftTotals.expectedDrawerCash,
        countedCash: undefined as number | undefined,
        difference: undefined as number | undefined,
        notes: undefined as string | undefined,
      };
    }
    if (shiftState.lastClosure) {
      return {
        isClosed: true,
        operatorName: shiftState.lastClosure.operatorName,
        openedAt: shiftState.lastClosure.openedAt,
        closedAt: shiftState.lastClosure.closedAt,
        openingFloat: shiftState.lastClosure.openingFloat,
        pixTotal: shiftState.lastClosure.pixTotal,
        cardTotal: shiftState.lastClosure.cardTotal,
        cashTotal: shiftState.lastClosure.cashTotal,
        refundsTotal: shiftState.lastClosure.refundsTotal,
        expectedDrawerCash: shiftState.lastClosure.expectedDrawerCash,
        countedCash: shiftState.lastClosure.countedCash,
        difference: shiftState.lastClosure.difference,
        notes: shiftState.lastClosure.notes,
      };
    }
    return null;
  }, [shiftState, activeShiftTotals, currentUser?.name]);

  const baseList =
    filter === 'Pronto'
      ? readyOrders
      : filter === 'EmAtendimento'
      ? inProgressOrders
      : completedTodayOrders;

  const filteredOrders = useMemo(() => {
    if (!rawLower) return baseList;
    return baseList.filter((order) => {
      const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
      const customer = state.customers.find((c) => c.id === order.customerId);
      const effectivePlate = normalizePlate(vehicle?.plate || order.plate);
      const matchPlate =
        normalizedSearch.length > 0 && effectivePlate.includes(normalizedSearch);
      const matchModel = vehicle?.model.toLowerCase().includes(rawLower);
      const matchCustomer = customer?.name.toLowerCase().includes(rawLower);
      const matchService = order.serviceType.toLowerCase().includes(rawLower);
      return Boolean(matchPlate || matchModel || matchCustomer || matchService);
    });
  }, [baseList, rawLower, normalizedSearch, state.vehicles, state.customers]);

  if (!roleCapabilities.canReceivePayment) return null;

  const handleConfirmOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    const floatValue = parseBRLInput(openingFloatInput);
    const nowIso = new Date().toISOString();
    persistShiftState({
      status: 'aberto',
      openedAt: nowIso,
      openingFloat: floatValue,
      operatorName: currentUser?.name || 'Operador de Caixa',
      lastClosure: shiftState.lastClosure,
    });
    setOpenShiftSheet(false);
    showToast(
      `Turno do caixa aberto com fundo de ${formatCurrencyBRL(floatValue)}.`
    );
  };

  const handleOpenCloseShift = () => {
    setCountedCashInput(
      activeShiftTotals.expectedDrawerCash > 0
        ? activeShiftTotals.expectedDrawerCash.toFixed(2).replace('.', ',')
        : '0'
    );
    setClosingNotes('');
    setCloseShiftSheet(true);
  };

  const parsedCountedCash = parseBRLInput(countedCashInput);
  const shiftDifference =
    Math.round(
      (parsedCountedCash - activeShiftTotals.expectedDrawerCash) * 100
    ) / 100;

  const handleConfirmCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (shiftState.status !== 'aberto') return;

    const closure: CashShiftClosure = {
      openedAt: shiftState.openedAt || new Date().toISOString(),
      closedAt: new Date().toISOString(),
      openingFloat: shiftState.openingFloat,
      expectedDrawerCash: activeShiftTotals.expectedDrawerCash,
      countedCash: parsedCountedCash,
      difference: shiftDifference,
      pixTotal: activeShiftTotals.pix,
      cardTotal: activeShiftTotals.cartao,
      cashTotal: activeShiftTotals.dinheiro,
      refundsTotal: activeShiftTotals.estornos,
      operatorName:
        shiftState.operatorName || currentUser?.name || 'Operador de Caixa',
      notes: closingNotes.trim() || undefined,
    };

    persistShiftState({
      status: 'fechado',
      openingFloat: 0,
      lastClosure: closure,
    });
    setCloseShiftSheet(false);
    showToast('Turno do caixa encerrado e conferido.');
  };

  const statusBadge = (status: WashStatus) => {
    switch (status) {
      case 'Pronto':
        return {
          label: 'Pronto p/ Receber',
          classes:
            'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
          icon: Sparkles,
        };
      case 'Lavando':
        return {
          label: 'Lavando',
          classes:
            'border-primary/35 bg-primary/12 text-sky-800 dark:text-primary',
          icon: Droplets,
        };
      case 'Aguardando':
        return {
          label: 'Aguardando',
          classes:
            'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent',
          icon: Clock,
        };
      case 'Estornado':
        return {
          label: 'Estornado',
          classes:
            'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
          icon: RotateCcw,
        };
      case 'Cancelado':
        return {
          label: 'Cancelado',
          classes:
            'border-slate-500/35 bg-slate-500/12 text-slate-700 dark:text-slate-300',
          icon: XCircle,
        };
      default:
        return {
          label: 'Concluído',
          classes: 'border-border bg-background/70 text-muted-foreground',
          icon: CheckCircle2,
        };
    }
  };

  const handleDownloadShiftPdf = () => {
    if (!activeReceiptSummary) return;
    try {
      generateCaixaTurnoPdf({
        shopSettings: state.shopSettings,
        ...activeReceiptSummary,
      });
      showToast(
        activeReceiptSummary.isClosed
          ? 'PDF do fechamento de turno gerado com sucesso!'
          : 'PDF do resumo do turno gerado com sucesso!'
      );
    } catch (error) {
      console.error('Erro ao gerar PDF do turno:', error);
      showToast('Não foi possível gerar o PDF neste navegador.', 'warning');
    }
  };

  const companyDisplayName = state.shopSettings.name?.trim() || 'LavaFácil';

  const renderShiftReceiptDocument = () => {
    if (!activeReceiptSummary) return null;
    const grossReceived =
      activeReceiptSummary.pixTotal +
      activeReceiptSummary.cardTotal +
      activeReceiptSummary.cashTotal;
    const netReceived = Math.max(
      0,
      grossReceived - activeReceiptSummary.refundsTotal
    );

    return (
      <article className="print-report-sheet space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
        <header className="border-b-2 border-slate-900 pb-3.5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div className="flex items-start gap-3">
              <CompanyLogo
                logoDataUrl={state.shopSettings.logoDataUrl}
                companyName={companyDisplayName}
                size="lg"
                variant="document"
              />
              <div className="space-y-0.5">
                <h3 className="font-display text-lg font-extrabold tracking-tight text-slate-950">
                  {companyDisplayName}
                </h3>
                {state.shopSettings.cnpj?.trim() && (
                  <p className="font-mono-num text-xs font-semibold text-slate-700">
                    CNPJ: {state.shopSettings.cnpj.trim()}
                  </p>
                )}
                {companyHeaderDetails.companyAddressLines.map((line, i) => (
                  <p key={i} className="text-[11px] text-slate-600">
                    {line}
                  </p>
                ))}
                {companyHeaderDetails.companyContactLine && (
                  <p className="text-[11px] font-medium text-slate-700">
                    {companyHeaderDetails.companyContactLine}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left sm:text-right">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800">
                {activeReceiptSummary.isClosed
                  ? 'Comprovante de Fechamento'
                  : 'Resumo Parcial do Turno'}
              </p>
              <p className="mt-0.5 text-xs font-bold text-slate-900">
                Operador: {activeReceiptSummary.operatorName}
              </p>
              <p className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                Emitido em {new Date().toLocaleDateString('pt-BR')} às{' '}
                {new Date().toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2">
          <div>
            <span className="text-slate-500">Situação: </span>
            <strong className="text-slate-900">
              {activeReceiptSummary.isClosed
                ? 'Turno Encerrado'
                : 'Caixa Aberto (Em Andamento)'}
            </strong>
          </div>
          <div>
            <span className="text-slate-500">Abertura: </span>
            <strong className="font-mono-num text-slate-900">
              {activeReceiptSummary.openedAt
                ? new Date(activeReceiptSummary.openedAt).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '-'}
            </strong>
          </div>
          {activeReceiptSummary.closedAt && (
            <div className="sm:col-span-2">
              <span className="text-slate-500">Fechamento: </span>
              <strong className="font-mono-num text-slate-900">
                {new Date(activeReceiptSummary.closedAt).toLocaleString('pt-BR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </strong>
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="px-3 py-2 text-left font-bold">
                  Movimentação do Turno
                </th>
                <th className="px-3 py-2 text-right font-bold">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="px-3 py-2 text-slate-700">
                  Fundo inicial de troco
                </td>
                <td className="font-mono-num px-3 py-2 text-right font-semibold text-slate-900">
                  {formatCurrencyBRL(activeReceiptSummary.openingFloat)}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2 text-slate-700">Entradas em Pix</td>
                <td className="font-mono-num px-3 py-2 text-right font-semibold text-slate-900">
                  {formatCurrencyBRL(activeReceiptSummary.pixTotal)}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2 text-slate-700">
                  Entradas em Cartão
                </td>
                <td className="font-mono-num px-3 py-2 text-right font-semibold text-slate-900">
                  {formatCurrencyBRL(activeReceiptSummary.cardTotal)}
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2 text-slate-700">
                  Entradas em Dinheiro
                </td>
                <td className="font-mono-num px-3 py-2 text-right font-semibold text-slate-900">
                  {formatCurrencyBRL(activeReceiptSummary.cashTotal)}
                </td>
              </tr>
              {activeReceiptSummary.refundsTotal > 0 && (
                <tr>
                  <td className="px-3 py-2 text-rose-700">
                    Estornos no turno
                  </td>
                  <td className="font-mono-num px-3 py-2 text-right font-semibold text-rose-700">
                    - {formatCurrencyBRL(activeReceiptSummary.refundsTotal)}
                  </td>
                </tr>
              )}
              <tr className="bg-slate-50 font-bold">
                <td className="px-3 py-2 text-slate-900">
                  Total líquido recebido
                </td>
                <td className="font-mono-num px-3 py-2 text-right text-slate-950">
                  {formatCurrencyBRL(netReceived)}
                </td>
              </tr>
              <tr className="bg-emerald-50/80 font-bold text-emerald-900">
                <td className="px-3 py-2">Dinheiro esperado na gaveta</td>
                <td className="font-mono-num px-3 py-2 text-right">
                  {formatCurrencyBRL(activeReceiptSummary.expectedDrawerCash)}
                </td>
              </tr>
              {activeReceiptSummary.isClosed &&
                typeof activeReceiptSummary.countedCash === 'number' && (
                  <>
                    <tr className="font-bold">
                      <td className="px-3 py-2 text-slate-900">
                        Dinheiro contado na gaveta
                      </td>
                      <td className="font-mono-num px-3 py-2 text-right text-slate-950">
                        {formatCurrencyBRL(activeReceiptSummary.countedCash)}
                      </td>
                    </tr>
                    <tr className="font-bold">
                      <td className="px-3 py-2 text-slate-700">
                        Diferença de conferência
                      </td>
                      <td
                        className={`font-mono-num px-3 py-2 text-right ${
                          (activeReceiptSummary.difference ?? 0) === 0
                            ? 'text-emerald-700'
                            : (activeReceiptSummary.difference ?? 0) > 0
                              ? 'text-sky-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {(activeReceiptSummary.difference ?? 0) === 0
                          ? 'Caixa batido (R$ 0,00)'
                          : (activeReceiptSummary.difference ?? 0) > 0
                            ? `Sobra (+${formatCurrencyBRL(activeReceiptSummary.difference ?? 0)})`
                            : `Falta (${formatCurrencyBRL(activeReceiptSummary.difference ?? 0)})`}
                      </td>
                    </tr>
                  </>
                )}
            </tbody>
          </table>
        </div>

        {activeReceiptSummary.notes && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <strong className="text-slate-900">Observações: </strong>
            {activeReceiptSummary.notes}
          </div>
        )}

        <div className="grid grid-cols-2 gap-6 pt-6 text-center text-[11px] text-slate-600">
          <div className="border-t border-slate-400 pt-1.5">
            Operador: {activeReceiptSummary.operatorName}
          </div>
          <div className="border-t border-slate-400 pt-1.5">
            Conferência / Responsável
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="print-shell-reset">
      <div className={shiftReceiptOpen ? 'no-print space-y-5' : 'space-y-5'}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CompanyLogo
            logoDataUrl={state.shopSettings.logoDataUrl}
            companyName={companyDisplayName}
            size="md"
            variant="header"
          />
          <div>
            <h1 className="font-display text-xl font-extrabold text-foreground sm:text-2xl">
              Frente de Caixa · {companyDisplayName}
            </h1>
            <p className="text-sm text-muted-foreground">
              Confira veículos prontos, controle seu turno de gaveta, receba pagamentos e avise o cliente da retirada.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
            isPro
              ? 'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent'
              : 'border-primary/35 bg-primary/12 text-sky-800 dark:text-primary'
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          <span>
            {isPro
              ? 'Plano Completo · Taxas Ativas'
              : 'Plano Intermediário · Frente de Caixa'}
          </span>
        </span>
      </div>

      {/* Controle de Turno do Caixa (Turno local somado às entradas reais do dia) */}
      <section className="luxury-card rounded-2xl border-primary/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                shiftState.status === 'aberto'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-border bg-background/70 text-muted-foreground'
              }`}
            >
              {shiftState.status === 'aberto' ? (
                <Unlock className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold text-foreground sm:text-base">
                  Turno do Caixa
                </h2>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                    shiftState.status === 'aberto'
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-border bg-background/70 text-muted-foreground'
                  }`}
                >
                  {shiftState.status === 'aberto'
                    ? 'Caixa Aberto'
                    : 'Caixa Fechado'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {shiftState.status === 'aberto' && shiftState.openedAt
                  ? `Aberto às ${new Date(shiftState.openedAt).toLocaleTimeString(
                      'pt-BR',
                      { hour: '2-digit', minute: '2-digit' }
                    )} · Fundo inicial: ${formatCurrencyBRL(
                      shiftState.openingFloat
                    )}`
                  : shiftState.lastClosure
                    ? `Último fechamento em ${new Date(
                        shiftState.lastClosure.closedAt
                      ).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })} · Contado: ${formatCurrencyBRL(
                        shiftState.lastClosure.countedCash
                      )}`
                    : 'Abra o turno informando o fundo de troco da gaveta para acompanhar as entradas.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeReceiptSummary && (
              <button
                type="button"
                onClick={() => setShiftReceiptOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-border bg-background/70 px-3.5 text-xs font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
              >
                <Receipt className="h-4 w-4 text-primary" />
                <span>
                  {activeReceiptSummary.isClosed
                    ? 'Recibo do Fechamento'
                    : 'Resumo do Turno'}
                </span>
              </button>
            )}

            {shiftState.status === 'aberto' ? (
              <button
                type="button"
                onClick={handleOpenCloseShift}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
              >
                <Lock className="h-4 w-4" />
                <span>Fechar Turno</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setOpeningFloatInput('100');
                  setOpenShiftSheet(true);
                }}
                className="btn-luxury-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs"
              >
                <Unlock className="h-4 w-4" />
                <span>Abrir Turno do Caixa</span>
              </button>
            )}
          </div>
        </div>

        {shiftState.status === 'aberto' ? (
          <div className="mt-3.5 grid grid-cols-2 gap-2.5 border-t border-border pt-3.5 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-background/60 p-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                <span>Pix no turno</span>
                <QrCode className="h-3.5 w-3.5 text-primary" />
              </div>
              <p className="font-kpi mt-1 text-sm font-extrabold text-foreground">
                {formatCurrencyBRL(activeShiftTotals.pix)}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-background/60 p-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                <span>Cartão no turno</span>
                <CreditCard className="h-3.5 w-3.5 text-sky-600 dark:text-primary" />
              </div>
              <p className="font-kpi mt-1 text-sm font-extrabold text-foreground">
                {formatCurrencyBRL(activeShiftTotals.cartao)}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-background/60 p-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                <span>Dinheiro no turno</span>
                <Banknote className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="font-kpi mt-1 text-sm font-extrabold text-foreground">
                {formatCurrencyBRL(activeShiftTotals.dinheiro)}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                <span>Esperado na gaveta</span>
                <Wallet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="font-kpi mt-1 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                {formatCurrencyBRL(activeShiftTotals.expectedDrawerCash)}
              </p>
            </div>
          </div>
        ) : (
          shiftState.lastClosure && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs">
              <span className="text-muted-foreground">
                Resumo do último fechamento: Pix{' '}
                <strong className="font-kpi text-foreground">
                  {formatCurrencyBRL(shiftState.lastClosure.pixTotal)}
                </strong>{' '}
                · Cartão{' '}
                <strong className="font-kpi text-foreground">
                  {formatCurrencyBRL(shiftState.lastClosure.cardTotal)}
                </strong>{' '}
                · Dinheiro{' '}
                <strong className="font-kpi text-foreground">
                  {formatCurrencyBRL(shiftState.lastClosure.cashTotal)}
                </strong>
              </span>
              <span
                className={`font-kpi font-bold ${
                  shiftState.lastClosure.difference === 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : shiftState.lastClosure.difference > 0
                      ? 'text-sky-700 dark:text-primary'
                      : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {shiftState.lastClosure.difference === 0
                  ? 'Gaveta batida'
                  : shiftState.lastClosure.difference > 0
                    ? `Sobra: +${formatCurrencyBRL(shiftState.lastClosure.difference)}`
                    : `Falta: ${formatCurrencyBRL(shiftState.lastClosure.difference)}`}
              </span>
            </div>
          )
        )}
      </section>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="luxury-card rounded-2xl border-emerald-500/35 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Prontos para receber
            </span>
            <Sparkles className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-kpi mt-1.5 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {readyOrders.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Aguardando pagamento e retirada
          </p>
        </div>

        <div className="luxury-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Lavagens concluídas hoje
            </span>
            <Car className="h-4.5 w-4.5 text-sky-600 dark:text-primary" />
          </div>
          <p className="font-kpi mt-1.5 text-2xl font-extrabold text-foreground">
            {completedTodayOrders.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {inProgressOrders.length} em atendimento no pátio
          </p>
        </div>

        <div className="luxury-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Recebido hoje (Entradas reais)
            </span>
            <Wallet className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-kpi mt-1.5 text-2xl font-extrabold text-foreground">
            {formatCurrencyBRL(todayTotals.totalLiquido)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Pix {formatCurrencyBRL(todayTotals.pix)} · Dinheiro{' '}
            {formatCurrencyBRL(todayTotals.dinheiro)} · Cartão{' '}
            {formatCurrencyBRL(todayTotals.cartao)}
          </p>
        </div>
      </div>

      {/* Filter Tabs + Plate/Name Search (read-only lookup, no creation) */}
      <div className="luxury-card space-y-3 rounded-2xl p-4">
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-background/65 p-1">
          <button
            type="button"
            onClick={() => setFilter('Pronto')}
            className={`min-h-[44px] whitespace-nowrap rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'Pronto'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-muted-foreground hover:bg-surface hover:text-foreground'
            }`}
          >
            Prontos ({readyOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('EmAtendimento')}
            className={`min-h-[44px] whitespace-nowrap rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'EmAtendimento'
                ? 'bg-primary text-white dark:text-slate-950'
                : 'text-muted-foreground hover:bg-surface hover:text-foreground'
            }`}
          >
            No Pátio ({inProgressOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('ConcluidoHoje')}
            className={`min-h-[44px] whitespace-nowrap rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'ConcluidoHoje'
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-surface hover:text-foreground'
            }`}
          >
            Pagos Hoje ({completedTodayOrders.length})
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar atendimento por placa, veículo ou cliente..."
            className="luxury-input min-h-[46px] w-full rounded-xl pr-4 pl-10 text-sm"
          />
        </div>
      </div>

      {/* Orders Grid */}
      {filteredOrders.length === 0 ? (
        <div className="luxury-card rounded-2xl border-dashed p-8 text-center">
          <p className="text-sm font-bold text-foreground">
            {filter === 'Pronto'
              ? 'Nenhum veículo pronto aguardando pagamento no momento.'
              : filter === 'EmAtendimento'
              ? 'Nenhum veículo em lavagem ou aguardando no pátio.'
              : 'Nenhum pagamento concluído hoje até o momento.'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Assim que o lavador finalizar os serviços no pátio, eles aparecerão aqui para recebimento.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filteredOrders.map((order) => {
            const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
            const customer = state.customers.find(
              (c) => c.id === order.customerId
            );
            const effectivePlate = vehicle?.plate || order.plate;
            const plateDisplay = formatPlateDisplay(effectivePlate);
            const badge = statusBadge(order.status);
            const BadgeIcon = badge.icon;
            const isCompleted = order.status === 'Concluído';
            const isRefunded = order.status === 'Estornado';
            const isReadyForPickup = order.status === 'Pronto';
            const timeRef = isCompleted
              ? order.completedAt || order.createdAt
              : order.createdAt;
            const timeLabel = new Date(timeRef).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            });

            const whatsappPickupMessage =
              isReadyForPickup || isCompleted
                ? buildCustomerReadyWhatsAppMessage({
                    customerName: customer?.name || 'Cliente',
                    vehicleModel: vehicle?.model || 'seu veículo',
                    plateDisplay,
                    serviceType: order.serviceType,
                    priceFormatted: formatCurrencyBRL(
                      isCompleted
                        ? order.grossAmount ?? order.price
                        : order.price
                    ),
                    shopName: state.shopSettings.name,
                    isPaid: isCompleted,
                    paymentMethod: order.paymentMethod,
                  })
                : '';

            const whatsappPickupUrl =
              isReadyForPickup || isCompleted
                ? buildWhatsAppSendUrl(customer?.phone, whatsappPickupMessage)
                : null;

            return (
              <article
                key={order.id}
                className="luxury-card luxury-card-hover flex flex-col justify-between gap-3.5 rounded-2xl p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-kpi inline-flex items-center rounded-lg border border-border bg-background/75 px-3 py-1 text-sm font-extrabold text-foreground">
                      {plateDisplay}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${badge.classes}`}
                    >
                      <BadgeIcon className="h-3.5 w-3.5" />
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-bold text-foreground">
                      {vehicle?.model || 'Veículo cadastrado'}
                      {vehicle?.color ? ` · ${vehicle.color}` : ''}
                    </h3>
                    <p className="text-xs font-medium text-muted-foreground">
                      Cliente: {customer?.name || 'Cliente'}
                      {customer?.phone
                        ? ` · ${formatPhoneDisplay(customer.phone)}`
                        : ''}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-background/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">
                        {order.serviceType}
                      </span>
                      <span className="font-kpi text-base font-extrabold text-foreground">
                        {formatCurrencyBRL(
                          isCompleted
                            ? order.grossAmount ?? order.price
                            : order.price
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {isCompleted
                        ? `Recebido via ${order.paymentMethod || 'Caixa'} às ${timeLabel}`
                        : isRefunded
                        ? 'Atendimento estornado pelo administrador'
                        : `Entrada no pátio às ${timeLabel}`}
                    </p>
                    {order.notes && (
                      <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-accent">
                        Obs: {order.notes}
                      </p>
                    )}
                  </div>
                </div>

                {!isCompleted && !isRefunded ? (
                  <div className="space-y-2">
                    {isReadyForPickup &&
                      (whatsappPickupUrl ? (
                        <a
                          href={whatsappPickupUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-3 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
                        >
                          <MessageCircle className="h-4 w-4" />
                          <span>Avisar retirada (WhatsApp)</span>
                        </a>
                      ) : (
                        <div className="flex min-h-[40px] w-full items-center justify-center rounded-xl border border-dashed border-border px-3 text-[11px] font-medium text-muted-foreground">
                          Cliente sem WhatsApp cadastrado para aviso
                        </div>
                      ))}

                    <button
                      type="button"
                      onClick={() => setOrderToComplete(order)}
                      className="btn-luxury-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm"
                    >
                      <CreditCard className="h-4.5 w-4.5" />
                      <span>Autorizar / Receber Pagamento</span>
                    </button>
                  </div>
                ) : isRefunded ? (
                  <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 text-xs font-bold text-rose-700 dark:text-rose-300">
                    <RotateCcw className="h-4 w-4" />
                    <span>Estornado</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        Pagamento Confirmado ({order.paymentMethod || 'Pago'})
                      </span>
                    </div>
                    {whatsappPickupUrl && (
                      <a
                        href={whatsappPickupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-background/70 px-3 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/12 dark:text-emerald-300"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Avisar retirada no WhatsApp</span>
                      </a>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Abrir Turno do Caixa */}
      <BottomSheet
        open={openShiftSheet}
        onClose={() => setOpenShiftSheet(false)}
        title="Abrir Turno do Caixa"
        subtitle="Informe o valor em dinheiro disponível na gaveta para troco inicial"
      >
        <form onSubmit={handleConfirmOpenShift} className="space-y-4">
          <div className="rounded-xl border border-border bg-background/60 p-3.5 text-xs text-muted-foreground">
            As entradas de Pix, Cartão e Dinheiro recebidas a partir da abertura serão somadas em tempo real ao seu turno de caixa.
          </div>

          <div>
            <label
              htmlFor="opening-float-input"
              className="mb-1.5 block text-xs font-bold text-foreground"
            >
              Fundo de troco inicial (R$)
            </label>
            <input
              id="opening-float-input"
              type="text"
              inputMode="decimal"
              value={openingFloatInput}
              onChange={(e) => setOpeningFloatInput(e.target.value)}
              placeholder="Ex: 100,00"
              className="luxury-input font-kpi min-h-[48px] w-full rounded-xl px-3.5 text-lg font-bold"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['0', '50', '100', '200'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setOpeningFloatInput(preset)}
                  className="font-kpi min-h-[34px] rounded-lg border border-border bg-surface px-3 text-xs font-bold text-foreground hover:border-primary/40"
                >
                  R$ {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setOpenShiftSheet(false)}
              className="flex min-h-[48px] items-center justify-center rounded-xl border border-border bg-background/60 px-4 text-sm font-bold text-foreground"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-luxury-primary flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm"
            >
              <Unlock className="h-4 w-4" />
              <span>Iniciar Turno</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Fechar Turno do Caixa */}
      <BottomSheet
        open={closeShiftSheet}
        onClose={() => setCloseShiftSheet(false)}
        title="Fechar Turno do Caixa"
        subtitle="Conferência das entradas do turno e contagem física da gaveta"
      >
        <form onSubmit={handleConfirmCloseShift} className="space-y-4">
          <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Fundo inicial de troco</span>
              <span className="font-kpi font-bold text-foreground">
                {formatCurrencyBRL(shiftState.openingFloat)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Entradas em Pix</span>
              <span className="font-kpi font-semibold text-foreground">
                {formatCurrencyBRL(activeShiftTotals.pix)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Entradas em Cartão</span>
              <span className="font-kpi font-semibold text-foreground">
                {formatCurrencyBRL(activeShiftTotals.cartao)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Entradas em Dinheiro</span>
              <span className="font-kpi font-semibold text-foreground">
                + {formatCurrencyBRL(activeShiftTotals.dinheiro)}
              </span>
            </div>
            {activeShiftTotals.estornos > 0 && (
              <div className="flex items-center justify-between text-rose-700 dark:text-rose-400">
                <span>Estornos no turno</span>
                <span className="font-kpi font-semibold">
                  - {formatCurrencyBRL(activeShiftTotals.estornos)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-border pt-2 text-sm font-bold text-emerald-700 dark:text-emerald-400">
              <span>Dinheiro esperado na gaveta</span>
              <span className="font-kpi text-base">
                {formatCurrencyBRL(activeShiftTotals.expectedDrawerCash)}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="counted-cash-input"
              className="mb-1.5 block text-xs font-bold text-foreground"
            >
              Dinheiro contado na gaveta (R$)
            </label>
            <input
              id="counted-cash-input"
              type="text"
              inputMode="decimal"
              required
              value={countedCashInput}
              onChange={(e) => setCountedCashInput(e.target.value)}
              placeholder="0,00"
              className="luxury-input font-kpi min-h-[48px] w-full rounded-xl px-3.5 text-lg font-bold"
            />
            <div
              className={`mt-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                shiftDifference === 0
                  ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : shiftDifference > 0
                    ? 'border-primary/35 bg-primary/12 text-sky-800 dark:text-primary'
                    : 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
              }`}
            >
              <span className="font-kpi">
                {shiftDifference === 0
                  ? 'Caixa batido: nenhuma diferença encontrada.'
                  : shiftDifference > 0
                    ? `Sobra de caixa: +${formatCurrencyBRL(shiftDifference)}`
                    : `Diferença (falta): ${formatCurrencyBRL(shiftDifference)}`}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="closing-notes-input"
              className="mb-1.5 block text-xs font-bold text-foreground"
            >
              Observações do fechamento (opcional)
            </label>
            <textarea
              id="closing-notes-input"
              rows={2}
              maxLength={200}
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
              placeholder="Ex: sangria entregue ao responsável, conferência OK..."
              className="luxury-input w-full rounded-xl p-3 text-sm"
            />
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setCloseShiftSheet(false)}
              className="flex min-h-[48px] items-center justify-center rounded-xl border border-border bg-background/60 px-4 text-sm font-bold text-foreground"
            >
              Voltar
            </button>
            <button
              type="submit"
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white transition-colors hover:bg-rose-500 dark:bg-rose-500 dark:text-slate-950"
            >
              <Lock className="h-4 w-4" />
              <span>Encerrar Turno</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      <CompleteWashSheet
        order={orderToComplete}
        onClose={() => setOrderToComplete(null)}
      />
      </div>

      {/* Modal de Resumo / Recibo do Turno do Caixa */}
      <BottomSheet
        open={shiftReceiptOpen && Boolean(activeReceiptSummary)}
        onClose={() => setShiftReceiptOpen(false)}
        title={
          activeReceiptSummary?.isClosed
            ? 'Recibo do Fechamento de Turno'
            : 'Resumo Parcial do Turno'
        }
        subtitle="Documento institucional com logo e dados da empresa para conferência, impressão ou PDF"
        maxWidthClass="sm:max-w-2xl"
        hideOnPrint
      >
        <div className="space-y-4">
          {renderShiftReceiptDocument()}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShiftReceiptOpen(false)}
              className="flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-background/60 px-4 text-xs font-bold text-foreground"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 text-xs font-bold text-foreground transition-colors hover:border-primary/40"
            >
              <Printer className="h-4 w-4 text-primary" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadShiftPdf}
              className="btn-luxury-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs"
            >
              <FileDown className="h-4 w-4" />
              <span>Baixar PDF</span>
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Versão dedicada para impressão A4 limpa quando o recibo estiver aberto */}
      {shiftReceiptOpen && activeReceiptSummary && (
        <div className="hidden print:block">{renderShiftReceiptDocument()}</div>
      )}
    </div>
  );
}

