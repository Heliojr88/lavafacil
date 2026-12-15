import React, { useEffect, useState } from 'react';
import { AlertCircle, Car, Check, Phone, User } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatPhoneMask,
  formatPlateDisplay,
  normalizePlate,
} from '../data/fipeCatalog';

export interface EditCustomerVehicleTarget {
  vehicleId: string;
  customerId: string;
  orderId?: string;
}

interface EditCustomerVehicleSheetProps {
  target: EditCustomerVehicleTarget | null;
  onClose: () => void;
  onSaved?: (updatedPlate: string) => void;
}

const POPULAR_COLORS = [
  'Branco',
  'Prata',
  'Preto',
  'Cinza',
  'Vermelho',
  'Azul',
];

export function EditCustomerVehicleSheet({
  target,
  onClose,
  onSaved,
}: EditCustomerVehicleSheetProps) {
  const { state, roleCapabilities, updateCustomerVehicleBasicData } =
    useLavaFacil();

  const vehicle = target
    ? state.vehicles.find((v) => v.id === target.vehicleId)
    : undefined;
  const customer = target
    ? state.customers.find(
        (c) => c.id === (target.customerId || vehicle?.customerId)
      )
    : undefined;
  const openOrder = target?.orderId
    ? state.orders.find(
        (o) =>
          o.id === target.orderId &&
          o.status !== 'Concluído' &&
          o.status !== 'Estornado' &&
          o.status !== 'Cancelado'
      )
    : undefined;

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const targetKey = target
    ? `${target.vehicleId}:${target.customerId}:${target.orderId || ''}`
    : '';

  useEffect(() => {
    if (target && vehicle) {
      setCustomerName(customer?.name || '');
      setCustomerPhone(
        customer?.phone ? formatPhoneMask(customer.phone) : ''
      );
      setPlate(normalizePlate(vehicle.plate));
      setModel(vehicle.model || '');
      setColor(vehicle.color || '');
      setOrderNotes(openOrder?.notes || '');
      setError('');
      setIsSubmitting(false);
    }
  }, [targetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!target || !vehicle || !roleCapabilities.canEditCustomerVehicle) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');

    setIsSubmitting(true);
    try {
      const res = await updateCustomerVehicleBasicData({
        vehicleId: vehicle.id,
        customerId: customer?.id || vehicle.customerId,
        customerName,
        customerPhone,
        plate,
        model,
        color,
        orderId: openOrder?.id,
        orderNotes: openOrder ? orderNotes : undefined,
      });

      if (!res.ok) {
        setError(res.error || 'Não foi possível salvar os dados.');
        return;
      }

      if (res.updatedPlate && onSaved) {
        onSaved(res.updatedPlate);
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={Boolean(target)}
      onClose={onClose}
      title="Editar Cliente e Veículo"
      subtitle={`${formatPlateDisplay(vehicle.plate)} · ${vehicle.model}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-3 rounded-xl border border-border bg-background/60 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <User className="h-3.5 w-3.5 text-sky-600 dark:text-primary" />
            <span>Dados do Cliente</span>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">
              Nome do cliente <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                setError('');
              }}
              placeholder="Ex: João Paulo Oliveira"
              className="luxury-input min-h-[46px] w-full rounded-xl px-3.5 text-sm font-medium"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Phone className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Telefone / WhatsApp</span>
            </label>
            <input
              type="tel"
              inputMode="tel"
              value={customerPhone}
              onChange={(e) => {
                setCustomerPhone(formatPhoneMask(e.target.value));
                setError('');
              }}
              placeholder="(11) 99999-8888"
              className="luxury-input font-kpi min-h-[46px] w-full rounded-xl px-3.5 text-sm"
            />
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-background/60 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Car className="h-3.5 w-3.5 text-sky-600 dark:text-primary" />
            <span>Dados do Veículo</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Placa <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={8}
                value={plate}
                onChange={(e) => {
                  setPlate(normalizePlate(e.target.value));
                  setError('');
                }}
                placeholder="ABC1D23"
                className="luxury-input font-kpi min-h-[46px] w-full rounded-xl px-3.5 text-base font-extrabold uppercase tracking-wider"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                Modelo <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  setError('');
                }}
                placeholder="Ex: Onix, HB20, Corolla"
                className="luxury-input min-h-[46px] w-full rounded-xl px-3.5 text-sm font-medium"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
              Cor
            </label>
            <div className="mb-2 grid grid-cols-3 gap-1.5">
              {POPULAR_COLORS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  className={`min-h-[36px] rounded-lg border px-2 text-xs font-semibold transition-colors ${
                    color === preset
                      ? 'border-primary bg-primary text-white dark:text-slate-950'
                      : 'border-border bg-surface text-foreground hover:border-primary/40'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              maxLength={60}
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="Outra cor..."
              className="luxury-input min-h-[42px] w-full rounded-xl px-3.5 text-sm"
            />
          </div>
        </div>

        {openOrder && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">
              Observações do atendimento aberto (opcional)
            </label>
            <input
              type="text"
              maxLength={400}
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Ex: Risco leve na porta direita, cuidado com som..."
              className="luxury-input min-h-[44px] w-full rounded-xl px-3.5 text-sm"
            />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/12 px-3 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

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
            className="btn-electric flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm whitespace-nowrap disabled:opacity-65"
          >
            <Check className="h-4 w-4" />
            <span>{isSubmitting ? 'Salvando...' : 'Salvar Alterações'}</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
