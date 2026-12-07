import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Banknote,
  QrCode,
  MessageCircle,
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

const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function CompleteWashSheet({ order, onClose }: CompleteWashSheetProps) {
  const { state, completeOrderAndPay, showToast } = useLavaFacil();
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
  const [receivedAmount, setReceivedAmount] = useState<string>('0');
  const [staffId, setStaffId] = useState<string>('');
  const [completedSnapshot, setCompletedSnapshot] = useState<{
    message: string;
    whatsappUrl: string;
    paymentLabel: string;
    grossAmount: number;
    feePercent: number;
    feeAmount: number;
    netAmount: number;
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
      setReceivedAmount(String(order.price));
      setStaffId(order.staffId || '');
      setCompletedSnapshot(null);
    }
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!order) return null;

  const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
  const customer = state.customers.find((c) => c.id === order.customerId);

  const numericReceived = Math.max(
    0,
    Number(receivedAmount.replace(',', '.')) || 0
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
    paymentCategory === 'Cartão' && resolvedCardType === 'Crédito'
      ? installments
      : 1;

  const activeFeePercent =
    paymentCategory === 'Dinheiro'
      ? 0
      : paymentCategory === 'Pix'
        ? paymentFees.pixFeePercent
        : resolvedCardType === 'Débito'
          ? paymentFees.debitFeePercent
          : paymentFees.creditInstallmentFees[installments] ?? 0;

  const calculatedFeeAmount =
    Math.round(numericReceived * (activeFeePercent / 100) * 100) / 100;
  const calculatedNetAmount =
    Math.max(0, Math.round((numericReceived - calculatedFeeAmount) * 100) / 100);

  const handleConfirmPayment = () => {
    completeOrderAndPay({
      orderId: order.id,
      paymentMethod: resolvedPaymentMethod,
      receivedAmount: numericReceived,
      feePercent: activeFeePercent,
      feeAmount: calculatedFeeAmount,
      netAmount: calculatedNetAmount,
      installments: activeInstallments,
      staffId: staffId || undefined,
    });

    const msg = buildWhatsAppMessage({
      customerName: customer?.name || 'Cliente',
      vehicleModel: vehicle?.model || 'seu carro',
      plate: order.plate,
      serviceType: order.serviceType,
      price: numericReceived,
      paymentMethod: resolvedPaymentMethod,
    });

    const url = buildWhatsAppLink(customer?.phone || '', msg);

    setCompletedSnapshot({
      message: msg,
      whatsappUrl: url,
      paymentLabel: resolvedPaymentMethod,
      grossAmount: numericReceived,
      feePercent: activeFeePercent,
      feeAmount: calculatedFeeAmount,
      netAmount: calculatedNetAmount,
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
          {/* Summary + Editable received amount */}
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
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Valor cobrado do cliente (R$)
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-base font-bold text-slate-500 dark:text-slate-400">
                  R$
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={receivedAmount}
                  onChange={(e) => setReceivedAmount(e.target.value)}
                  className="font-mono-num min-h-[46px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-xl font-bold text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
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
                      Débito ({formatPercentBR(paymentFees.debitFeePercent)})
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
                            <span
                              className={`font-mono-num mt-0.5 text-[10px] ${
                                active
                                  ? 'text-sky-100 dark:text-slate-900'
                                  : 'text-slate-400 dark:text-slate-400'
                              }`}
                            >
                              {formatPercentBR(fee)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Discreet Gross / Machine Fee / Net Preview */}
            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs dark:border-slate-700 dark:bg-slate-800/50">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>Valor cobrado do cliente</span>
                <span className="font-mono-num font-semibold">
                  {formatCurrencyBRL(numericReceived)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>
                  Taxa da maquininha ({formatPercentBR(activeFeePercent)})
                </span>
                <span
                  className={`font-mono-num font-semibold ${
                    calculatedFeeAmount > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {calculatedFeeAmount > 0
                    ? `- ${formatCurrencyBRL(calculatedFeeAmount)}`
                    : formatCurrencyBRL(0)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-emerald-700 dark:border-slate-700 dark:text-emerald-400">
                <span>Valor líquido na conta</span>
                <span className="font-mono-num">
                  {formatCurrencyBRL(calculatedNetAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Washer responsible selector only */}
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
                Confirmar ({formatCurrencyBRL(numericReceived)})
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
              {completedSnapshot.feeAmount > 0 && (
                <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
                  Líquido na conta: {formatCurrencyBRL(completedSnapshot.netAmount)} (taxa {formatPercentBR(completedSnapshot.feePercent)})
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
            Voltar para o Pátio
          </button>
        </div>
      )}
    </BottomSheet>
  );
}

