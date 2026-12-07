import React, { useEffect, useState } from 'react';
import {
  Car,
  Check,
  Clock,
  Phone,
  Play,
  User,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatCurrencyBRL,
  formatPhoneDisplay,
  formatPlateDisplay,
} from '../data/fipeCatalog';

interface ExistingVehicleSheetProps {
  plateQuery: string | null;
  onClose: () => void;
  onOpenComplete: (orderId: string) => void;
}

export function ExistingVehicleSheet({
  plateQuery,
  onClose,
  onOpenComplete,
}: ExistingVehicleSheetProps) {
  const { state, isAdmin, findByPlate, startWashForExistingVehicle, showToast } =
    useLavaFacil();

  const result = plateQuery ? findByPlate(plateQuery) : null;
  const latestOrder = result?.orders[0];

  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [price, setPrice] = useState<string>('50');
  const [staffId, setStaffId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  const activeServices = state.serviceCatalog.filter((s) => s.active);
  const selectableServices =
    activeServices.length > 0 ? activeServices : state.serviceCatalog;

  useEffect(() => {
    if (result) {
      const fallbackSvc = selectableServices[0];
      const prevServiceText = latestOrder?.serviceType || fallbackSvc?.name || 'Lavagem Simples';
      const prevParts = prevServiceText.split('+').map((p) => p.trim());
      const matchedIds = selectableServices
        .filter((s) => prevParts.includes(s.name))
        .map((s) => s.id);
      const initialIds = matchedIds.length > 0 ? matchedIds : fallbackSvc ? [fallbackSvc.id] : [];
      setSelectedServiceIds(initialIds);
      const matchedSum = selectableServices
        .filter((s) => initialIds.includes(s.id))
        .reduce((sum, s) => sum + s.defaultPrice, 0);
      setPrice(String(latestOrder?.price ?? (matchedSum || fallbackSvc?.defaultPrice || 50)));
      const activeStaff = state.staff.filter((s) => s.status === 'Ativo');
      const preferredStaff =
        latestOrder?.staffId || (activeStaff[0] ? activeStaff[0].id : '');
      setStaffId(preferredStaff);
      setNotes('');
      setShowCustomForm(false);
    }
  }, [plateQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!plateQuery || !result) return null;

  const { vehicle, customer, orders } = result;
  const activeOrder = orders.find((o) => o.status !== 'Concluído');
  const selectedServices = selectableServices.filter((s) =>
    selectedServiceIds.includes(s.id)
  );

  const fallbackSvc = selectableServices[0];
  const quickServiceName =
    latestOrder?.serviceType || fallbackSvc?.name || 'Lavagem Simples';
  const quickServicePrice =
    latestOrder?.price ??
    state.serviceCatalog.find((s) => s.name === quickServiceName)?.defaultPrice ??
    fallbackSvc?.defaultPrice ??
    50;

  const handleQuickOneClickStart = () => {
    const activeStaff = state.staff.find((s) => s.status === 'Ativo');
    const chosenStaffId = latestOrder?.staffId || activeStaff?.id;
    const comm =
      state.staff.find((s) => s.id === chosenStaffId)?.defaultCommissionPercent ??
      0;

    startWashForExistingVehicle({
      vehicleId: vehicle.id,
      serviceType: quickServiceName,
      price: quickServicePrice,
      staffId: chosenStaffId,
      commissionPercent: comm,
    });
    onClose();
  };

  const handleCustomStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedServices.length === 0) {
      showToast('Selecione pelo menos um serviço.', 'warning');
      return;
    }
    const selectedMember = state.staff.find((s) => s.id === staffId);
    const comm = selectedMember?.defaultCommissionPercent ?? 0;

    startWashForExistingVehicle({
      vehicleId: vehicle.id,
      serviceType: selectedServices.map((s) => s.name).join(' + '),
      price: Math.max(0, Number(price.replace(',', '.')) || 0),
      staffId: staffId || undefined,
      commissionPercent: comm,
      notes,
    });
    onClose();
  };

  const handleToggleService = (serviceId: string) => {
    const exists = selectedServiceIds.includes(serviceId);
    const nextIds = exists
      ? selectedServiceIds.filter((id) => id !== serviceId)
      : [...selectedServiceIds, serviceId];

    setSelectedServiceIds(nextIds);
    const total = selectableServices
      .filter((s) => nextIds.includes(s.id))
      .reduce((sum, s) => sum + s.defaultPrice, 0);
    setPrice(String(total));
  };

  return (
    <BottomSheet
      open={Boolean(plateQuery)}
      onClose={onClose}
      title={`${formatPlateDisplay(vehicle.plate)} · Cliente Encontrado`}
      subtitle={`${vehicle.model} · ${vehicle.color}`}
    >
      <div className="space-y-4">
        {/* Owner & Vehicle summary */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/70">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <User className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>{customer?.name || 'Cliente cadastrado'}</span>
              </div>
              {customer?.phone && (
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-mono-num">
                    {formatPhoneDisplay(customer.phone)}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Car className="h-3.5 w-3.5" />
                <span>
                  {vehicle.model} · {vehicle.color}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Active wash notice OR 1-click start */}
        {activeOrder ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
            <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
              Este carro já está no pátio agora ({activeOrder.status})
            </p>
            <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
              {activeOrder.serviceType} ·{' '}
              <span className="font-mono-num font-bold">
                {formatCurrencyBRL(activeOrder.price)}
              </span>
            </p>
            {isAdmin ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenComplete(activeOrder.id);
                }}
                className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
              >
                <Check className="h-4 w-4" />
                <span>Concluir e Receber Agora</span>
              </button>
            ) : (
              <p className="mt-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                Acompanhe e atualize o andamento direto na fila do pátio.
              </p>
            )}
          </div>
        ) : !showCustomForm ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleQuickOneClickStart}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-base font-bold text-white transition-colors hover:bg-sky-700 active:scale-[0.99] dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              <Play className="h-5 w-5" />
              <span>
                Iniciar {quickServiceName} (
                {formatCurrencyBRL(quickServicePrice)})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowCustomForm(true)}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Escolher outro serviço, valor ou lavador
            </button>
          </div>
        ) : (
          <form onSubmit={handleCustomStart} className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Serviços (pode marcar mais de um)
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedServices.length} selecionado{selectedServices.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {selectableServices.map((item) => {
                  const selected = selectedServiceIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleToggleService(item.id)}
                      className={`flex min-h-[68px] flex-col items-start justify-between rounded-xl border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-sky-600 bg-sky-50 text-sky-950 dark:border-sky-400 dark:bg-sky-950/60 dark:text-white'
                          : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <div className="flex w-full items-start justify-between gap-1.5">
                        <span className="text-xs font-bold leading-tight">{item.name}</span>
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            selected
                              ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                              : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3" />}
                        </span>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-sky-700 dark:text-sky-300">
                        {formatCurrencyBRL(item.defaultPrice)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Valor cobrado (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="font-mono-num w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-base font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Lavador
                </label>
                <select
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">Definir depois</option>
                  {state.staff.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                  <option value={state.adminProfile.id}>
                    {state.adminProfile.name} (Administrador)
                  </option>
                </select>
              </div>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observação opcional..."
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
              >
                <Check className="h-4 w-4" />
                <span>Iniciar Serviço</span>
              </button>
            </div>
          </form>
        )}

        {/* History list */}
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            <span>Histórico de lavagens ({orders.length})</span>
          </h3>
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {orders.slice(0, 5).map((ord) => {
              const dt = new Date(ord.createdAt);
              const dateText = dt.toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
              });
              const staffName =
                ord.staffId === state.adminProfile.id
                  ? state.adminProfile.name
                  : state.staff.find((s) => s.id === ord.staffId)?.name;
              return (
                <div
                  key={ord.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">
                      {ord.serviceType}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {dateText} · {ord.status}
                      {ord.paymentMethod ? ` · ${ord.paymentMethod}` : ''}
                      {staffName ? ` · ${staffName}` : ''}
                    </p>
                  </div>
                  <span className="font-mono-num shrink-0 font-bold text-slate-900 dark:text-white">
                    {formatCurrencyBRL(ord.price)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
