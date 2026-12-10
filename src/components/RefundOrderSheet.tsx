import React, { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatCurrencyBRL, formatPlateDisplay } from '../data/fipeCatalog';
import { WashOrder } from '../types/lavafacil';

interface RefundOrderSheetProps {
  order: WashOrder | null;
  onClose: () => void;
}

const QUICK_REASONS = [
  'Cancelamento do cliente',
  'Lançamento em duplicidade',
  'Erro de valor / pagamento',
];

export function RefundOrderSheet({ order, onClose }: RefundOrderSheetProps) {
  const { state, isAdmin, refundOrder } = useLavaFacil();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const orderId = order?.id || null;

  useEffect(() => {
    if (orderId) {
      setReason('');
      setError('');
      setIsSubmitting(false);
    }
  }, [orderId]);

  if (!order || !isAdmin) return null;

  const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
  const customer = state.customers.find((c) => c.id === order.customerId);
  const netToReverse = order.netAmount ?? order.price;
  const grossCharged = order.grossAmount ?? order.price;

  const handleConfirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const cleanReason = reason.trim();
    if (!cleanReason) {
      setError('Informe o motivo do estorno para registrar no histórico.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      const res = await refundOrder(order.id, cleanReason);
      if (!res.ok) {
        setError(res.error || 'Não foi possível concluir o estorno.');
        return;
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={Boolean(order)}
      onClose={onClose}
      title="Estornar Lavagem Paga"
      subtitle={`${formatPlateDisplay(order.plate)} · ${vehicle?.model || 'Veículo'}`}
    >
      <form onSubmit={handleConfirmRefund} className="space-y-4">
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1 text-xs text-foreground">
              <p className="font-bold text-rose-800 dark:text-rose-300">
                Ação exclusiva do Administrador — Gera saída compensatória no caixa
              </p>
              <p className="text-muted-foreground">
                Ao estornar, o sistema marca este atendimento como{' '}
                <strong className="text-foreground">Estornado</strong>, lança uma
                saída de{' '}
                <strong className="font-kpi text-rose-700 dark:text-rose-300">
                  {formatCurrencyBRL(netToReverse)}
                </strong>{' '}
                no Financeiro e cancela qualquer comissão pendente vinculada.
              </p>
              {order.commissionSettled && (
                <p className="font-semibold text-amber-800 dark:text-accent">
                  Atenção: a comissão deste serviço já estava marcada como paga à
                  equipe; ajuste manualmente se necessário.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background/60 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Serviço</span>
            <span className="font-bold text-foreground">{order.serviceType}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Cliente</span>
            <span className="font-semibold text-foreground">
              {customer?.name || 'Cliente'}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Forma de pagamento</span>
            <span className="font-semibold text-foreground">
              {order.paymentMethod || 'Não informada'}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
            <span className="font-semibold text-foreground">
              Valor líquido a estornar no caixa
            </span>
            <span className="font-kpi text-base font-extrabold text-rose-600 dark:text-rose-400">
              - {formatCurrencyBRL(netToReverse)}
            </span>
          </div>
          {grossCharged !== netToReverse && (
            <p className="mt-0.5 text-right text-[11px] text-muted-foreground">
              Valor bruto cobrado: {formatCurrencyBRL(grossCharged)}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="refund-reason-input"
            className="block text-sm font-semibold text-foreground"
          >
            Motivo do estorno *
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setReason(preset);
                  setError('');
                }}
                className="min-h-[36px] rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-primary/10"
              >
                {preset}
              </button>
            ))}
          </div>
          <textarea
            id="refund-reason-input"
            rows={3}
            required
            maxLength={240}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError('');
            }}
            placeholder="Descreva o motivo do estorno (obrigatório)..."
            className="luxury-input w-full rounded-xl p-3 text-sm"
          />
          {error && (
            <p
              role="alert"
              className="text-xs font-semibold text-rose-600 dark:text-rose-400"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="flex min-h-[48px] items-center justify-center rounded-xl border border-border bg-background/60 px-4 text-sm font-bold text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-rose-500 dark:text-slate-950"
          >
            <RotateCcw className="h-4 w-4" />
            <span>
              {isSubmitting
                ? 'Estornando...'
                : `Confirmar Estorno (-${formatCurrencyBRL(netToReverse)})`}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
