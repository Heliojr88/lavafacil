import React, { useEffect, useRef, useState } from 'react';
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
import { formatOrderDateTimeBR } from '../utils/orders';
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
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('');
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
    completedAt: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submitLockRef = useRef(false);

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
      setCashReceivedInput('');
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
      setIsSubmitting(false);
      setSubmitError('');
      submitLockRef.current = false;
    }
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!order) return null;

  const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
  const customer = state.customers.find((c) => c.id === order.customerId);
  const effectivePlate = vehicle?.plate || order.plate;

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

  const trimmedCashInput = cashReceivedInput.trim();
  const parsedCashReceived =
    trimmedCashInput.length > 0
      ? Math.max(0, Number(trimmedCashInput.replace(',', '.')) || 0)
      : 0;
  const hasTypedCashReceived =
    paymentCategory === 'Dinheiro' && trimmedCashInput.length > 0;
  const isCashUnderpaid =
    hasTypedCashReceived && parsedCashReceived < totalToCharge;
  const cashChangeDue = hasTypedCashReceived
    ? Math.max(
        0,
        Math.round((parsedCashReceived - totalToCharge) * 100) / 100
      )
    : 0;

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

  const handleConfirmPayment = async () => {
    if (submitLockRef.current || isSubmitting) return;
    if (isCashUnderpaid) {
      const msg = 'O valor recebido em dinheiro está abaixo do total a cobrar.';
      setSubmitError(msg);
      showToast(msg, 'warning');
      return;
    }
    submitLockRef.current = true;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const res = await completeOrderAndPay({
        orderId: order.id,
        paymentMethod: resolvedPaymentMethod,
        serviceSubtotal: subtotalAfterDiscount,
        receivedAmount: totalToCharge,
        feePercent: activeFeePercent,
        feeAmount: calculatedFeeAmount,
        netAmount: calculatedNetAmount,
        installments: activeInstallments,
        staffId: isCaixa ? order.staffId : staffId || undefined,
        discountAmount:
          appliedDiscountAmount > 0 ? appliedDiscountAmount : undefined,
        discountAuthorizedBy: authorizedDiscount?.adminName,
      });

      if (!res.order) {
        setSubmitError(
          res.error || 'Não foi possível registrar o pagamento na nuvem.'
        );
        if (res.conflict) {
          onClose();
        }
        return;
      }

      const msg = buildWhatsAppMessage({
        customerName: customer?.name || 'Cliente',
        vehicleModel: vehicle?.model || 'seu carro',
        plate: effectivePlate,
        serviceType: res.order.serviceType,
        price: totalToCharge,
        paymentMethod: resolvedPaymentMethod,
        shopName: state.shopSettings.name,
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
        completedAt: res.order.completedAt || new Date().toISOString(),
      });
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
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
      subtitle={`${formatPlateDisplay(effectivePlate)} · ${vehicle?.model || 'Veículo'} · Chegou em ${formatOrderDateTimeBR(order.createdAt)}`}
    >
      {!completedSnapshot ? (
        <div className="space-y-5">
          {/* Summary + Base service value */}
          <div className="rounded-xl border border-border bg-background/60 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  {order.serviceType}
                </p>
                <p className="mt-0.5 text-sm font-bold text-foreground">
                  {customer?.name || 'Cliente'}
                </p>
              </div>
              <span className="font-kpi rounded-lg border border-border bg-surface px-3 py-1 text-xs font-bold tracking-wider text-foreground">
                {formatPlateDisplay(effectivePlate)}
              </span>
            </div>

            <div className="mt-3 border-t border-border pt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold text-muted-foreground">
                  Valor base do serviço (R$)
                </label>
                {isCaixa && (
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Para reduzir, use Desconto autorizado
                  </span>
                )}
              </div>

              {isCaixa ? (
                <div className="flex min-h-[46px] items-center justify-between rounded-xl border border-border bg-surface/80 px-3.5">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Tabela / Atendimento
                  </span>
                  <span className="font-kpi text-xl font-bold text-foreground">
                    {formatCurrencyBRL(baseServiceAmount)}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="font-kpi text-base font-bold text-muted-foreground">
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
                    className="luxury-input font-kpi min-h-[46px] flex-1 rounded-xl px-3.5 text-xl font-bold"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Seção de Desconto com Autorização de Administrador */}
          <div className="rounded-xl border border-border bg-background/60 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-sky-700 dark:text-primary" />
                <span className="text-sm font-bold text-foreground">
                  Desconto
                </span>
                {authorizedDiscount && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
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
                  className="min-h-[34px] rounded-lg border border-border bg-surface px-3 text-xs font-bold text-foreground transition-colors hover:border-primary/40"
                >
                  {discountOpen ? 'Ocultar' : 'Aplicar desconto'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRemoveDiscount}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/12 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remover</span>
                </button>
              )}
            </div>

            {authorizedDiscount ? (
              <div className="mt-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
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
                <div className="mt-3 space-y-3 border-t border-border pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountMode('valor');
                        setAuthModalOpen(false);
                      }}
                      className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors ${
                        discountMode === 'valor'
                          ? 'border-primary bg-primary text-white dark:text-slate-950'
                          : 'border-border bg-surface text-muted-foreground hover:text-foreground'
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
                          ? 'border-primary bg-primary text-white dark:text-slate-950'
                          : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Percent className="h-3.5 w-3.5" />
                      <span>Percentual (%)</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex flex-1 items-center gap-2">
                      <span className="font-kpi text-sm font-bold text-muted-foreground">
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
                        className="luxury-input font-kpi min-h-[42px] flex-1 rounded-xl px-3 text-sm font-bold"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={draftDiscountReais <= 0}
                      onClick={handleOpenAdminAuth}
                      className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-extrabold text-slate-950 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Autorizar Desconto</span>
                    </button>
                  </div>

                  {draftDiscountReais > 0 && !authModalOpen && (
                    <p className="text-[11px] text-muted-foreground">
                      Prévia do desconto: -{formatCurrencyBRL(draftDiscountReais)} (exige login e senha de um Administrador para liberar).
                    </p>
                  )}

                  {/* Bloco de Autenticação do Administrador para liberar o desconto */}
                  {authModalOpen && (
                    <form
                      onSubmit={handleAuthorizeDiscount}
                      className="space-y-3 rounded-xl border border-accent/40 bg-accent/10 p-3.5"
                    >
                      <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-accent">
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>
                          Autorização do Administrador para desconto de{' '}
                          {formatCurrencyBRL(draftDiscountReais)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-foreground">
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
                            className="luxury-input min-h-[40px] w-full rounded-lg px-3 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-foreground">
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
                            className="luxury-input min-h-[40px] w-full rounded-lg px-3 text-sm"
                          />
                        </div>
                      </div>

                      {authError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-200"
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
                          className="min-h-[36px] rounded-lg px-3 text-xs font-semibold text-muted-foreground hover:bg-surface hover:text-foreground"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950"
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
            <label className="block text-sm font-semibold text-foreground">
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
                    className={`flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-sm font-bold transition-all ${
                      selected
                        ? 'border-primary bg-primary text-white shadow-sm dark:text-slate-950'
                        : 'border-border bg-background/60 text-foreground hover:border-primary/40'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{method}</span>
                  </button>
                );
              })}
            </div>

            {paymentCategory === 'Cartão' && (
              <div className="space-y-3 rounded-xl border border-border bg-background/60 p-3.5">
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
                          ? 'border-primary bg-primary text-white dark:text-slate-950'
                          : 'border-border bg-surface text-foreground hover:border-primary/40'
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
                          ? 'border-primary bg-primary text-white dark:text-slate-950'
                          : 'border-border bg-surface text-foreground hover:border-primary/40'
                      }`}
                    >
                      Crédito
                    </button>
                  )}
                </div>

                {resolvedCardType === 'Crédito' && paymentFees.creditEnabled && (
                  <div>
                    <p className="mb-2 text-xs font-semibold text-muted-foreground">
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
                                ? 'border-primary bg-primary text-white dark:text-slate-950'
                                : 'border-border bg-surface text-foreground hover:border-primary/40'
                            }`}
                          >
                            <span className="font-kpi text-sm font-bold leading-none">
                              {num}x
                            </span>
                            {isPro && (
                              <span
                                className={`font-kpi mt-0.5 text-[10px] ${
                                  active
                                    ? 'text-white/90 dark:text-slate-900'
                                    : 'text-muted-foreground'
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
            <div className="space-y-1.5 rounded-xl border border-border bg-background/60 px-3.5 py-3 text-xs">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Valor base do serviço</span>
                <span className="font-kpi font-semibold text-foreground">
                  {formatCurrencyBRL(baseServiceAmount)}
                </span>
              </div>

              {appliedDiscountAmount > 0 && (
                <>
                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                    <span>
                      Desconto autorizado ({authorizedDiscount?.adminName})
                    </span>
                    <span className="font-kpi font-semibold">
                      - {formatCurrencyBRL(appliedDiscountAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-foreground">
                    <span className="font-semibold">Subtotal após desconto</span>
                    <span className="font-kpi font-bold">
                      {formatCurrencyBRL(subtotalAfterDiscount)}
                    </span>
                  </div>
                </>
              )}

              {isPro && isCardPayment && (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>
                    Acréscimo da maquininha ({formatPercentBR(activeFeePercent)})
                  </span>
                  <span
                    className={`font-kpi font-semibold ${
                      calculatedFeeAmount > 0
                        ? 'text-amber-700 dark:text-accent'
                        : 'text-muted-foreground'
                    }`}
                  >
                    + {formatCurrencyBRL(calculatedFeeAmount)}
                  </span>
                </div>
              )}

              {isPro && paymentCategory === 'Pix' && calculatedFeeAmount > 0 && (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Taxa Pix ({formatPercentBR(activeFeePercent)})</span>
                  <span className="font-kpi font-semibold text-rose-600 dark:text-rose-400">
                    - {formatCurrencyBRL(calculatedFeeAmount)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-border pt-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                <span>Total a cobrar / receber</span>
                <span className="font-kpi text-base">
                  {formatCurrencyBRL(totalToCharge)}
                </span>
              </div>

              {isPro && paymentCategory === 'Pix' && calculatedFeeAmount > 0 && (
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Valor líquido na conta</span>
                  <span className="font-kpi font-semibold text-foreground">
                    {formatCurrencyBRL(calculatedNetAmount)}
                  </span>
                </div>
              )}
            </div>

            {paymentCategory === 'Dinheiro' && (
              <div className="space-y-2.5 rounded-xl border border-border bg-background/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="cash-received-input"
                    className="text-xs font-bold text-foreground"
                  >
                    Valor recebido em dinheiro (para cálculo de troco)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCashReceivedInput(
                        totalToCharge.toFixed(2).replace('.', ',')
                      )
                    }
                    className="text-[11px] font-bold text-primary hover:underline"
                  >
                    Valor exato
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-kpi text-sm font-bold text-muted-foreground">
                    R$
                  </span>
                  <input
                    id="cash-received-input"
                    type="text"
                    inputMode="decimal"
                    value={cashReceivedInput}
                    onChange={(e) => setCashReceivedInput(e.target.value)}
                    placeholder={totalToCharge.toFixed(2).replace('.', ',')}
                    className="luxury-input font-kpi min-h-[44px] flex-1 rounded-xl px-3 text-base font-bold"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[20, 50, 100, 200]
                    .filter((note) => note >= Math.floor(totalToCharge))
                    .map((note) => (
                      <button
                        key={note}
                        type="button"
                        onClick={() => setCashReceivedInput(String(note))}
                        className="font-kpi min-h-[32px] rounded-lg border border-border bg-surface px-2.5 text-xs font-bold text-foreground hover:border-primary/40"
                      >
                        R$ {note}
                      </button>
                    ))}
                </div>

                {hasTypedCashReceived && (
                  <div
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-bold ${
                      isCashUnderpaid
                        ? 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    <span>
                      {isCashUnderpaid
                        ? 'Falta receber'
                        : cashChangeDue === 0
                          ? 'Sem troco (valor exato)'
                          : 'Troco a devolver ao cliente'}
                    </span>
                    <span className="font-kpi text-sm font-extrabold">
                      {isCashUnderpaid
                        ? formatCurrencyBRL(totalToCharge - parsedCashReceived)
                        : formatCurrencyBRL(cashChangeDue)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Washer responsible selector (Admin only; Caixa preserves order's assigned staff) */}
          {!isCaixa && (
            <div className="rounded-xl border border-border bg-background/50 p-4">
              <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <UserCheck className="h-4 w-4 text-sky-700 dark:text-primary" />
                <span>Lavador responsável</span>
              </label>

              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="luxury-input w-full min-h-[48px] rounded-xl px-3 text-sm font-medium"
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

          {submitError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              {submitError}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="flex min-h-[54px] items-center justify-center rounded-xl border border-border bg-background/60 px-4 text-sm font-bold text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSubmitting || isCashUnderpaid}
              onClick={handleConfirmPayment}
              className="btn-luxury-primary flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-base whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-70"
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>
                {isSubmitting
                  ? 'Registrando...'
                  : `Confirmar (${formatCurrencyBRL(totalToCharge)})`}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-4 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="text-sm">
              <p className="font-bold">
                Recebimento de {formatCurrencyBRL(completedSnapshot.grossAmount)} ({completedSnapshot.paymentLabel}) registrado!
              </p>
              <p className="font-kpi mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                Concluído em {formatOrderDateTimeBR(completedSnapshot.completedAt)}
              </p>
              {completedSnapshot.discountAmount > 0 && (
                <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                  Desconto aplicado: -{formatCurrencyBRL(completedSnapshot.discountAmount)} · Subtotal: {formatCurrencyBRL(completedSnapshot.subtotalAmount)}
                </p>
              )}
              {completedSnapshot.feeAmount > 0 && (
                <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                  {completedSnapshot.isCardSurcharge
                    ? `Subtotal serviço: ${formatCurrencyBRL(completedSnapshot.netAmount)} + Acréscimo maquininha (${formatPercentBR(completedSnapshot.feePercent)}): +${formatCurrencyBRL(completedSnapshot.feeAmount)}`
                    : `Líquido na conta: ${formatCurrencyBRL(completedSnapshot.netAmount)} (taxa ${formatPercentBR(completedSnapshot.feePercent)})`}
                </p>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-foreground">
              Avisar o cliente pelo WhatsApp:
            </p>
            <div className="rounded-xl border border-border bg-background/60 p-3.5 text-sm leading-relaxed text-foreground">
              {completedSnapshot.message}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleCopyMessage}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-4 text-sm font-bold text-foreground hover:border-primary/40"
            >
              <Copy className="h-4 w-4" />
              <span>Copiar Mensagem</span>
            </button>

            {completedSnapshot.whatsappUrl ? (
              <a
                href={completedSnapshot.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Enviar no WhatsApp</span>
              </a>
            ) : (
              <div className="flex min-h-[48px] items-center justify-center rounded-xl border border-dashed border-border px-3 text-center text-xs font-medium text-muted-foreground">
                Cliente sem WhatsApp válido cadastrado
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn-electric flex min-h-[48px] w-full items-center justify-center rounded-xl text-sm"
          >
            {isCaixa ? 'Voltar para o Caixa' : 'Voltar para o Pátio'}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
