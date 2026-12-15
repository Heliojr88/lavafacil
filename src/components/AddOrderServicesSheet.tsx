import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Wrench } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatCurrencyBRL, formatPlateDisplay } from '../data/fipeCatalog';
import { WashOrder } from '../types/lavafacil';

interface AddOrderServicesSheetProps {
  order: WashOrder | null;
  onClose: () => void;
}

export function AddOrderServicesSheet({
  order,
  onClose,
}: AddOrderServicesSheetProps) {
  const { state, roleCapabilities, addOrderServices } = useLavaFacil();
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeServices = state.serviceCatalog.filter((s) => s.active);
  const selectableServices =
    activeServices.length > 0 ? activeServices : state.serviceCatalog;

  const orderId = order?.id || null;

  useEffect(() => {
    if (orderId) {
      setSelectedServiceIds([]);
      setShowCustom(false);
      setCustomName('');
      setCustomPrice('');
      setError('');
      setIsSubmitting(false);
    }
  }, [orderId]);

  const existingServiceParts = useMemo(() => {
    if (!order?.serviceType) return [];
    return order.serviceType
      .split('+')
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean);
  }, [order?.serviceType]);

  if (!order || !roleCapabilities.canAddOrderServices) return null;

  const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
  const displayPlate = vehicle?.plate || order.plate;

  const selectedCatalogItems = selectableServices.filter((s) =>
    selectedServiceIds.includes(s.id)
  );

  const customNumericPrice = Math.max(
    0,
    Number(customPrice.replace(',', '.')) || 0
  );
  const hasCustomValid = showCustom && customName.trim().length > 0;

  const additions: { name: string; price: number }[] = [
    ...selectedCatalogItems.map((s) => ({
      name: s.name,
      price: s.defaultPrice,
    })),
    ...(hasCustomValid
      ? [{ name: customName.trim(), price: customNumericPrice }]
      : []),
  ];

  const addedTotal =
    Math.round(additions.reduce((sum, item) => sum + item.price, 0) * 100) /
    100;
  const newTotalPrice =
    Math.round((order.price + addedTotal) * 100) / 100;

  const toggleService = (serviceId: string) => {
    setError('');
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId]
    );
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (additions.length === 0) {
      setError('Selecione pelo menos um serviço adicional ou preencha um serviço avulso.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      const res = await addOrderServices(order.id, additions);
      if (!res.ok) {
        setError(res.error || 'Não foi possível adicionar os serviços.');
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
      title="Adicionar Mais Serviços"
      subtitle={`${formatPlateDisplay(displayPlate)} · ${vehicle?.model || 'Veículo'}`}
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        {/* Current order summary */}
        <div className="rounded-xl border border-border bg-background/60 p-3.5 text-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Serviços atuais
              </span>
              <p className="mt-0.5 font-semibold text-foreground">
                {order.serviceType}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <span className="text-[11px] text-muted-foreground">Valor atual</span>
              <p className="font-kpi text-base font-extrabold text-foreground">
                {formatCurrencyBRL(order.price)}
              </p>
            </div>
          </div>
        </div>

        {/* Catalog grid */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Wrench className="h-4 w-4 text-sky-600 dark:text-primary" />
              <span>Escolha os serviços adicionais</span>
            </label>
            <span className="text-xs font-medium text-muted-foreground">
              {additions.length} selecionado{additions.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {selectableServices.map((item) => {
              const selected = selectedServiceIds.includes(item.id);
              const alreadyIncluded = existingServiceParts.includes(
                item.name.trim().toLowerCase()
              );

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleService(item.id)}
                  className={`flex min-h-[76px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-all ${
                    selected
                      ? 'border-primary bg-primary/12 text-foreground ring-2 ring-primary/25'
                      : 'border-border bg-background/60 text-foreground hover:border-primary/40'
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <span className="block text-sm font-bold leading-tight">
                        {item.name}
                      </span>
                      {alreadyIncluded && (
                        <span className="mt-0.5 inline-block text-[10px] font-semibold text-muted-foreground">
                          Já incluso
                        </span>
                      )}
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
                        selected
                          ? 'border-primary bg-primary text-white dark:text-slate-950'
                          : 'border-border bg-background'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </div>
                  <span className="font-kpi mt-1.5 text-sm font-bold text-sky-700 dark:text-primary">
                    + {formatCurrencyBRL(item.defaultPrice)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional custom extra service */}
        <div className="rounded-xl border border-border bg-background/40 p-3">
          <button
            type="button"
            onClick={() => {
              setShowCustom((prev) => !prev);
              setError('');
            }}
            className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold text-foreground"
          >
            <span className="flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-sky-600 dark:text-primary" />
              <span>Adicionar serviço avulso (fora da tabela)</span>
            </span>
            <span className="text-[11px] font-semibold text-sky-700 dark:text-primary">
              {showCustom ? 'Ocultar' : 'Informar'}
            </span>
          </button>

          {showCustom && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                  Descrição do serviço
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    setError('');
                  }}
                  placeholder="Ex: Remoção de piche"
                  className="luxury-input min-h-[44px] w-full rounded-xl px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={customPrice}
                  onChange={(e) => {
                    setCustomPrice(e.target.value);
                    setError('');
                  }}
                  placeholder="30"
                  className="luxury-input font-kpi min-h-[44px] w-full rounded-xl px-3 text-sm font-bold"
                />
              </div>
            </div>
          )}
        </div>

        {/* Updated total summary */}
        <div className="rounded-xl border border-primary/35 bg-primary/10 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2 text-muted-foreground">
            <span>Acréscimo dos novos serviços</span>
            <span className="font-kpi font-bold text-sky-700 dark:text-primary">
              + {formatCurrencyBRL(addedTotal)}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-primary/25 pt-2">
            <span className="text-sm font-bold text-foreground">
              Novo valor total do atendimento
            </span>
            <span className="font-kpi text-lg font-extrabold text-foreground">
              {formatCurrencyBRL(newTotalPrice)}
            </span>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="text-xs font-semibold text-rose-600 dark:text-rose-400"
          >
            {error}
          </p>
        )}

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
            disabled={isSubmitting || additions.length === 0}
            className="btn-electric flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm disabled:cursor-not-allowed disabled:opacity-55"
          >
            <Plus className="h-4 w-4" />
            <span>
              {isSubmitting
                ? 'Salvando...'
                : `Adicionar ao Atendimento (+${formatCurrencyBRL(addedTotal)})`}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
