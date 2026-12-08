import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  Lock,
  MessageCircle,
  Percent,
  QrCode,
  ShieldCheck,
  Tag,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  buildWhatsAppLink,
  buildWhatsAppMessage,
  formatCurrencyBRL,
  formatPercentBR,
  formatPlateDisplay,
} from '../data/fipeCatalog';
import { WashOrder } from '../types/lavafacil';

interface CompleteWashSheetProps {
  order: WashOrder | null;
  onClose: () => void;
}

type MainPaymentCategory = 'Pix' | 'Dinheiro' | 'Cartão';
type CardSubType = 'Débito' | 'Crédito';
type DiscountMode = 'valor' | 'percentual';

const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function CompleteWashSheet({ order, onClose }: CompleteWashSheetProps) {
  const {
    state,
    isPro,
    isCaixa,
    authorizeAdminDiscount,
    completeOrderAndPay,
    showToast,
  } = useLavaFacil();
  const { paymentFees } = state;

  const hasCardEnabled = paymentFees.debitEnabled || paymentFees.creditEnabled;

  const availableCategories: Array<{
    method: MainPaymentCategory;
    icon: typeof QrCode;
  }> = [
    ...(paymentFees.pixEnabled ? [{ method: 'Pix' as const, icon: QrCode }] : []),
    ...(paymentFees.cashEnabled
      ? [{ method: 'Dinheiro' as const, icon: Banknote }]
      : []),
    ...(hasCardEnabled
      ? [{ method: 'Cartão' as const, icon: CreditCard }]
      : []),
  ];

  const [paymentCategory, setPaymentCategory] =
    useState<MainPaymentCategory>('Pix');
  const [cardType, setCardType] = useState<CardSubType>('Débito');
  const [installments, setInstallments] = useState<number>(1);
  const [baseAmountInput, setBaseAmountInput] = useState<string>('0');
  const [staffId, setStaffId] = useState<string>('');

  // Estado do Desconto + Autorização Admin
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountMode, setDiscountMode] = useState<DiscountMode>('valor');
  const [discountValueInput, setDiscountValueInput] = useState<string>('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [adminUserInput, setAdminUserInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authorizedDiscount, setAuthorizedDiscount] = useState<{
    amount: number;
    mode: DiscountMode;
    rawValue: number;
    adminName: string;
  } | null>(null);

  const [completedSnapshot, setCompletedSnapshot] = useState<{
    message: string;
    whatsappUrl: string;
    paymentLabel: string;
    isCardSurcharge: boolean;
    subtotalAmount: number;
    grossAmount: number;
    feePercent: number;
    feeAmount: number;
    netAmount: number;
    discountAmount: number;
  } | null>(null);

  const resolvedCategories =
    availableCategories.length > 0
      ? availableCategories
      : [{ method: 'Dinheiro' as const, icon: Banknote }];

  const orderId = order?.id || null;

  useEffect(() => {
    if (order) {
      const defaultCategory: MainPaymentCategory = paymentFees.pixEnabled
        ? 'Pix'
        : paymentFees.cashEnabled
          ? 'Dinheiro'
          : hasCardEnabled
            ? 'Cartão'
            : 'Dinheiro';
      setPaymentCategory(defaultCategory);
      setCardType(paymentFees.debitEnabled ? 'Débito' : 'Crédito');
      setInstallments(1);
      setBaseAmountInput(String(order.price));
      setStaffId(order.staffId || '');
      setDiscountOpen(false);
      setDiscountMode('valor');
      setDiscountValueInput('');
      setAuthModalOpen(false);
      setAdminUserInput('');
      setAdminPassInput('');
      setAuthError('');
      setAuthLoading(false);
      setAuthorizedDiscount(null);
      setCompletedSnapshot(null);
    }
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!order) return null;

  const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
  const customer = state.customers.find((c) => c.id === order.customerId);

  const baseServiceAmount = isCaixa
    ? Math.max(0, Number(order.price) || 0)
    : Math.max(0, Number(baseAmountInput.replace(',', '.')) || 0);

  const draftDiscountNumeric = Math.max(
    0,
    Number(discountValueInput.replace(',', '.')) || 0
  );
  const draftDiscountReais =
    discountMode === 'percentual'
      ? Math.round(
          baseServiceAmount * (Math.min(100, draftDiscountNumeric) / 100) * 100
        ) / 100
      : Math.min(baseServiceAmount, Math.round(draftDiscountNumeric * 100) / 100);

  const appliedDiscountAmount = authorizedDiscount
    ? Math.min(baseServiceAmount, authorizedDiscount.amount)
    : 0;

  const subtotalAfterDiscount = Math.max(
    0,
    Math.round((baseServiceAmount - appliedDiscountAmount) * 100) / 100
  );

  const resolvedCardType: CardSubType =
    cardType === 'Débito' && paymentFees.debitEnabled
      ? 'Débito'
      : paymentFees.creditEnabled
        ? 'Crédito'
        : 'Débito';

  const resolvedPaymentMethod =
    paymentCategory !== 'Cartão'
      ? paymentCategory
      : resolvedCardType === 'Débito'
        ? 'Cartão de Débito'
        : `Cartão de Crédito (${installments}x)`;

  const activeInstallments =
    isPro && paymentCategory === 'Cartão' && resolvedCardType === 'Crédito'
      ? installments
      : 1;

  const isCardPayment = paymentCategory === 'Cartão';

  const activeFeePercent = !isPro
    ? 0
    : paymentCategory === 'Dinheiro'
      ? 0
      : paymentCategory === 'Pix'
        ? paymentFees.pixFeePercent
        : resolvedCardType === 'Débito'
          ? paymentFees.debitFeePercent
          : paymentFees.creditInstallmentFees[installments] ?? 0;

  // Cartão (Débito e Crédito 1x-12x): taxa da maquininha é ACRESCIDA ao valor do serviço
  const calculatedFeeAmount = isPro
    ? Math.round(subtotalAfterDiscount * (activeFeePercent / 100) * 100) / 100
    : 0;

  const totalToCharge = isCardPayment
    ? Math.round((subtotalAfterDiscount + calculatedFeeAmount) * 100) / 100
    : subtotalAfterDiscount;

  const calculatedNetAmount = isCardPayment
    ? subtotalAfterDiscount
    : isPro
      ? Math.max(
          0,
          Math.round((subtotalAfterDiscount - calculatedFeeAmount) * 100) / 100
        )
      : subtotalAfterDiscount;

  const handleOpenAdminAuth = () => {
    if (draftDiscountReais <= 0) {
      showToast('Informe um valor de desconto maior que zero.', 'warning');
      return;
    }
    setAuthError('');
    setAdminPassInput('');
    setAuthModalOpen(true);
  };

  const handleAuthorizeDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!adminUserInput.trim() || !adminPassInput) {
      setAuthError('Informe o usuário (ou e-mail) e a senha do Administrador.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await authorizeAdminDiscount(
        adminUserInput.trim(),
        adminPassInput
      );
      if (!res.ok) {
        setAuthError(
          res.error || 'Credenciais de Administrador inválidas ou sem permissão.'
        );
        return;
      }
      setAuthorizedDiscount({
        amount: draftDiscountReais,
        mode: discountMode,
        rawValue: draftDiscountNumeric,
        adminName: res.adminName || 'Administrador',
      });
      setAuthModalOpen(false);
      setAdminPassInput('');
      showToast(
        `Desconto de ${formatCurrencyBRL(draftDiscountReais)} autorizado por ${res.adminName || 'Administrador'}!`
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRemoveDiscount = () => {
    setAuthorizedDiscount(null);
    setDiscountValueInput('');
    setAuthError('');
    setAuthModalOpen(false);
    showToast('Desconto removido.', 'info');
  };

  const handleConfirmPayment = () => {
    completeOrderAndPay({
      orderId: order.id,
      paymentMethod: resolvedPaymentMethod,
      serviceSubtotal: subtotalAfterDiscount,
      receivedAmount: totalToCharge,
      feePercent: activeFeePercent,
      feeAmount: calculatedFeeAmount,
      netAmount: calculatedNetAmount,
      installments: activeInstallments,
      staffId: staffId || undefined,
      discountAmount: appliedDiscountAmount > 0 ? appliedDiscountAmount : undefined,
      discountAuthorizedBy: authorizedDiscount?.adminName,
    });

    const msg = buildWhatsAppMessage({
      customerName: customer?.name || 'Cliente',
      vehicleModel: vehicle?.model || 'seu carro',
      plate: order.plate,
      serviceType: order.serviceType,
      price: totalToCharge,
      paymentMethod: resolvedPaymentMethod,
    });

    const url = buildWhatsAppLink(customer?.phone || '', msg);

    setCompletedSnapshot({
      message: msg,
      whatsappUrl: url,
      paymentLabel: resolvedPaymentMethod,
      isCardSurcharge: isCardPayment,
      subtotalAmount: subtotalAfterDiscount,
      grossAmount: totalToCharge,
      feePercent: activeFeePercent,
      feeAmount: calculatedFeeAmount,
      netAmount: calculatedNetAmount,
      discountAmount: appliedDiscountAmount,
    });
  };

  const handleCopyMessage = async () => {
    if (!completedSnapshot) return;
    try {
      await navigator.clipboard.writeText(completedSnapshot.message);
      showToast('Mensagem copiada para enviar ao cliente!', 'info');
    } catch {
      showToast('Selecione e copie o texto acima.', 'info');
    }
  };

  return (
    <BottomSheet
      open={Boolean(order)}
      onClose={onClose}
      title={
        completedSnapshot
          ? 'Pagamento Registrado!'
          : 'Concluir e Receber Pagamento'
      }
      subtitle={`${formatPlateDisplay(order.plate)} · ${vehicle?.model || 'Veículo'}`}
    >
      {!completedSnapshot ? (
        <div className="space-y-5">
          {/* Summary + Base service value */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/70">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {order.serviceType}
                </p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                  {customer?.name || 'Cliente'}
                </p>
              </div>
              <span className="font-mono-num rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white">
                {formatPlateDisplay(order.plate)}
              </span>
            </div>

            <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Valor base do serviço (R$)
                </label>
                {isCaixa && (
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-400">
                    Para reduzir, use Desconto autorizado
                  </span>
                )}
              </div>

              {isCaixa ? (
                <div className="flex min-h-[46px] items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 dark:border-slate-700 dark:bg-slate-900">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Tabela / Atendimento
                  </span>
                  <span className="font-mono-num text-xl font-bold text-slate-900 dark:text-white">
                    {formatCurrencyBRL(baseServiceAmount)}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-base font-bold text-slate-500 dark:text-slate-400">
                    R$
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={baseAmountInput}
                    onChange={(e) => {
                      setBaseAmountInput(e.target.value);
                      if (authorizedDiscount) {
                        setAuthorizedDiscount(null);
                      }
                    }}
                    className="font-mono-num min-h-[46px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-xl font-bold text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Seção de Desconto com Autorização de Administrador */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Desconto
                </span>
                {authorizedDiscount && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    Autorizado
                  </span>
                )}
              </div>

              {!authorizedDiscount ? (
                <button
                  type="button"
                  onClick={() => {
                    setDiscountOpen((prev) => !prev);
                    setAuthModalOpen(false);
                    setAuthError('');
                  }}
                  className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {discountOpen ? 'Ocultar' : 'Aplicar desconto'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRemoveDiscount}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remover</span>
                </button>
              )}
            </div>

            {authorizedDiscount ? (
              <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <p className="font-bold">
                  Desconto de - {formatCurrencyBRL(appliedDiscountAmount)} aplicado
                  {authorizedDiscount.mode === 'percentual'
                    ? ` (${formatPercentBR(authorizedDiscount.rawValue)})`
                    : ''}
                </p>
                <p className="mt-0.5 text-[11px] opacity-85">
                  Autorizado pelo Administrador: {authorizedDiscount.adminName}
                </p>
              </div>
            ) : (
              discountOpen && (
                <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountMode('valor');
                        setAuthModalOpen(false);
                      }}
                      className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors ${
                        discountMode === 'valor'
                          ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <span>Valor (R$)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountMode('percentual');
                        setAuthModalOpen(false);
                      }}
                      className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors ${
                        discountMode === 'percentual'
                          ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <Percent className="h-3.5 w-3.5" />
                      <span>Percentual (%)</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex flex-1 items-center gap-2">
                      <span className="font-mono-num text-sm font-bold text-slate-500 dark:text-slate-400">
                        {discountMode === 'valor' ? 'R$' : '%'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={discountMode === 'percentual' ? 100 : baseServiceAmount}
                        step="0.01"
                        value={discountValueInput}
                        onChange={(e) => {
                          setDiscountValueInput(e.target.value);
                          setAuthError('');
                        }}
                        placeholder={
                          discountMode === 'valor' ? 'Ex: 10,00' : 'Ex: 10'
                        }
                        className="font-mono-num min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-white"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={draftDiscountReais <= 0}
                      onClick={handleOpenAdminAuth}
                      className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Autorizar Desconto</span>
                    </button>
                  </div>

                  {draftDiscountReais > 0 && !authModalOpen && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Prévia do desconto: -{formatCurrencyBRL(draftDiscountReais)} (exige login e senha de um Administrador para liberar).
                    </p>
                  )}

                  {/* Bloco de Autenticação do Administrador para liberar o desconto */}
                  {authModalOpen && (
                    <form
                      onSubmit={handleAuthorizeDiscount}
                      className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 dark:border-amber-800 dark:bg-amber-950/40"
                    >
                      <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>
                          Autorização do Administrador para desconto de{' '}
                          {formatCurrencyBRL(draftDiscountReais)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            Usuário ou E-mail do Admin *
                          </label>
                          <input
                            type="text"
                            required
                            value={adminUserInput}
                            onChange={(e) => {
                              setAdminUserInput(e.target.value);
                              setAuthError('');
                            }}
                            placeholder="Ex: admin"
                            autoComplete="username"
                            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            Senha do Admin *
                          </label>
                          <input
                            type="password"
                            required
                            value={adminPassInput}
                            onChange={(e) => {
                              setAdminPassInput(e.target.value);
                              setAuthError('');
                            }}
                            placeholder="••••••"
                            autoComplete="current-password"
                            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {authError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
                        >
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{authError}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthModalOpen(false);
                            setAuthError('');
                          }}
                          className="min-h-[36px] rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>
                            {authLoading
                              ? 'Validando...'
                              : 'Validar e Liberar'}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )
            )}
          </div>

          {/* Payment method (only active methods) */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Como o cliente pagou?
            </label>
            <div
              className={`grid gap-2.5 ${
                resolvedCategories.length === 1
                  ? 'grid-cols-1'
                  : resolvedCategories.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-3'
              }`}
            >
              {resolvedCategories.map(({ method, icon: Icon }) => {
                const selected = paymentCategory === method;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentCategory(method)}
                    className={`flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-sm font-bold transition-colors ${
                      selected
                        ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{method}</span>
                  </button>
                );
              })}
            </div>

            {paymentCategory === 'Cartão' && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                <div
                  className={`grid gap-2 ${
                    paymentFees.debitEnabled && paymentFees.creditEnabled
                      ? 'grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {paymentFees.debitEnabled && (
                    <button
                      type="button"
                      onClick={() => setCardType('Débito')}
                      className={`min-h-[46px] rounded-xl border text-sm font-bold transition-colors ${
                        resolvedCardType === 'Débito'
                          ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {isPro
                        ? `Débito (+${formatPercentBR(paymentFees.debitFeePercent)})`
                        : 'Débito'}
                    </button>
                  )}
                  {paymentFees.creditEnabled && (
                    <button
                      type="button"
                      onClick={() => setCardType('Crédito')}
                      className={`min-h-[46px] rounded-xl border text-sm font-bold transition-colors ${
                        resolvedCardType === 'Crédito'
                          ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      Crédito
                    </button>
                  )}
                </div>

                {resolvedCardType === 'Crédito' && paymentFees.creditEnabled && (
                  <div>
                    <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Em quantas vezes?
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {INSTALLMENT_OPTIONS.map((num) => {
                        const active = installments === num;
                        const fee = paymentFees.creditInstallmentFees[num] ?? 0;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setInstallments(num)}
                            className={`flex min-h-[46px] flex-col items-center justify-center rounded-lg border px-1 py-1 transition-colors ${
                              active
                                ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200'
                            }`}
                          >
                            <span className="font-mono-num text-sm font-bold leading-none">
                              {num}x
                            </span>
                            {isPro && (
                              <span
                                className={`font-mono-num mt-0.5 text-[10px] ${
                                  active
                                    ? 'text-sky-100 dark:text-slate-900'
                                    : 'text-slate-400 dark:text-slate-400'
                                }`}
                              >
                                +{formatPercentBR(fee)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Financial Summary: Base / Discount / Subtotal / Card Surcharge (+) / Total */}
            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs dark:border-slate-700 dark:bg-slate-800/50">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>Valor base do serviço</span>
                <span className="font-mono-num font-semibold">
                  {formatCurrencyBRL(baseServiceAmount)}
                </span>
              </div>

              {appliedDiscountAmount > 0 && (
                <>
                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                    <span>
                      Desconto autorizado ({authorizedDiscount?.adminName})
                    </span>
                    <span className="font-mono-num font-semibold">
                      - {formatCurrencyBRL(appliedDiscountAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">Subtotal após desconto</span>
                    <span className="font-mono-num font-bold">
                      {formatCurrencyBRL(subtotalAfterDiscount)}
                    </span>
                  </div>
                </>
              )}

              {isPro && isCardPayment && (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    Acréscimo da maquininha ({formatPercentBR(activeFeePercent)})
                  </span>
                  <span
                    className={`font-mono-num font-semibold ${
                      calculatedFeeAmount > 0
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    + {formatCurrencyBRL(calculatedFeeAmount)}
                  </span>
                </div>
              )}

              {isPro && paymentCategory === 'Pix' && calculatedFeeAmount > 0 && (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Taxa Pix ({formatPercentBR(activeFeePercent)})</span>
                  <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
                    - {formatCurrencyBRL(calculatedFeeAmount)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-emerald-700 dark:border-slate-700 dark:text-emerald-400">
                <span>Total a cobrar / receber</span>
                <span className="font-mono-num">
                  {formatCurrencyBRL(totalToCharge)}
                </span>
              </div>

              {isPro && paymentCategory === 'Pix' && calculatedFeeAmount > 0 && (
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Valor líquido na conta</span>
                  <span className="font-mono-num font-semibold">
                    {formatCurrencyBRL(calculatedNetAmount)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Washer responsible selector (Admin only; Caixa preserves order's assigned staff) */}
          {!isCaixa && (
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                <UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Lavador responsável</span>
              </label>

              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">Sem vínculo de funcionário</option>
                {state.staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
                <option value={state.adminProfile.id}>
                  {state.adminProfile.name} (Administrador)
                </option>
              </select>
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[54px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmPayment}
              className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-base font-bold text-white transition-colors hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>
                Confirmar ({formatCurrencyBRL(totalToCharge)})
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="text-sm">
              <p className="font-bold">
                Recebimento de {formatCurrencyBRL(completedSnapshot.grossAmount)} ({completedSnapshot.paymentLabel}) registrado!
              </p>
              {completedSnapshot.discountAmount > 0 && (
                <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
                  Desconto aplicado: -{formatCurrencyBRL(completedSnapshot.discountAmount)} · Subtotal: {formatCurrencyBRL(completedSnapshot.subtotalAmount)}
                </p>
              )}
              {completedSnapshot.feeAmount > 0 && (
                <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
                  {completedSnapshot.isCardSurcharge
                    ? `Subtotal serviço: ${formatCurrencyBRL(completedSnapshot.netAmount)} + Acréscimo maquininha (${formatPercentBR(completedSnapshot.feePercent)}): +${formatCurrencyBRL(completedSnapshot.feeAmount)}`
                    : `Líquido na conta: ${formatCurrencyBRL(completedSnapshot.netAmount)} (taxa ${formatPercentBR(completedSnapshot.feePercent)})`}
                </p>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Avisar o cliente pelo WhatsApp:
            </p>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
              {completedSnapshot.message}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleCopyMessage}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            >
              <Copy className="h-4 w-4" />
              <span>Copiar Mensagem</span>
            </button>

            <a
              href={completedSnapshot.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Enviar no WhatsApp</span>
            </a>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
          >
            {isCaixa ? 'Voltar para o Caixa' : 'Voltar para o Pátio'}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
