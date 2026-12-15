import React, { useEffect, useState } from 'react';
import { AlertCircle, XCircle } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatCurrencyBRL, formatPlateDisplay } from '../data/fipeCatalog';
import { WashOrder } from '../types/lavafacil';

interface CancelOrderSheetProps {
  order: WashOrder | null;
  onClose: () => void;
}

const CANCEL_REASONS = [
  'Cliente desistiu / foi embora',
  'Cliente achou que ia demorar',
  'Cadastro lançado em duplicidade',
  'Cliente vai voltar outro dia',
];

export function CancelOrderSheet({ order, onClose }: CancelOrderSheetProps) {
  const { state, roleCapabilities, cancelOrder } = useLavaFacil();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const orderId = order?.id || null;

  useEffect(() => {
    if (orderId) {
      setReason('Cliente desistiu / foi embora');
      setError('');
      setIsSubmitting(false);
    }
  }, [orderId]);

  if (!order || !roleCapabilities.canCancelOpenOrder) return null;

  const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
  const customer = state.customers.find((c) => c.id === order.customerId);
  const displayPlate = vehicle?.plate || order.plate;

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');
    setIsSubmitting(true);
    try {
      const res = await cancelOrder(order.id, reason);
      if (!res.ok) {
        setError(res.error || 'Não foi possível cancelar o atendimento.');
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
      title="Cancelar Atendimento"
      subtitle={`${formatPlateDisplay(displayPlate)} · ${vehicle?.model || 'Veículo'}`}
    >
      <form onSubmit={handleConfirmCancel} className="space-y-4">
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-accent" />
            <div className="space-y-1 text-xs text-foreground">
              <p className="font-bold text-amber-900 dark:text-accent">
                O cliente desistiu do serviço?
              </p>
              <p className="text-muted-foreground">
                Ao confirmar, este atendimento sai da fila ativa do pátio como{' '}
                <strong className="text-foreground">Cancelado</strong> e não gera
                cobrança no caixa nem comissão.
              </p>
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
            <span className="text-muted-foreground">Valor previsto</span>
            <span className="font-kpi font-bold text-foreground">
              {formatCurrencyBRL(order.price)}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="cancel-reason-input"
            className="block text-sm font-semibold text-foreground"
          >
            Motivo do cancelamento (opcional)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CANCEL_REASONS.map((preset) => {
              const selected = reason === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setReason(preset);
                    setError('');
                  }}
                  className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-surface text-foreground hover:border-primary/45 hover:bg-primary/10'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
          <input
            id="cancel-reason-input"
            type="text"
            maxLength={240}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError('');
            }}
            placeholder="Ex: Cliente desistiu..."
            className="luxury-input min-h-[46px] w-full rounded-xl px-3.5 text-sm"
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
            Voltar
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-rose-500 dark:text-slate-950"
          >
            <XCircle className="h-4 w-4" />
            <span>
              {isSubmitting ? 'Cancelando...' : 'Confirmar Cancelamento'}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
