import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Car,
  Check,
  Clock,
  Eye,
  Pencil,
  Phone,
  Play,
  Plus,
  User,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { EditCustomerVehicleTarget } from './EditCustomerVehicleSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatCurrencyBRL,
  formatPhoneDisplay,
  formatPlateDisplay,
} from '../data/fipeCatalog';
import {
  getActiveYardCountByStaff,
  getOrderedWasherStaff,
  getPreferredDefaultWasherId,
  isOperationalWasherMember,
} from '../utils/roles';
import {
  findActiveOrderByPlate,
  formatOrderDateTimeBR,
} from '../utils/orders';
import { WashOrder } from '../types/lavafacil';

interface ExistingVehicleSheetProps {
  plateQuery: string | null;
  onClose: () => void;
  onOpenComplete: (orderId: string) => void;
  onOpenEdit?: (target: EditCustomerVehicleTarget) => void;
  onOpenAddServices?: (order: WashOrder) => void;
  onViewOrderInYard?: (order: WashOrder) => void;
}

export function ExistingVehicleSheet({
  plateQuery,
  onClose,
  onOpenComplete,
  onOpenEdit,
  onOpenAddServices,
  onViewOrderInYard,
}: ExistingVehicleSheetProps) {
  const {
    state,
    isAdmin,
    roleCapabilities,
    findByPlate,
    startWashForExistingVehicle,
    showToast,
  } = useLavaFacil();

  const result = plateQuery ? findByPlate(plateQuery) : null;
  const latestOrder = result?.orders[0];

  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [price, setPrice] = useState<string>('50');
  const [staffId, setStaffId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submitLockRef = useRef(false);

  const activeServices = state.serviceCatalog.filter((s) => s.active);
  const selectableServices =
    activeServices.length > 0 ? activeServices : state.serviceCatalog;
  const activeYardCountByStaff = useMemo(
    () => getActiveYardCountByStaff(state.orders),
    [state.orders]
  );
  const orderedStaff = useMemo(
    () => getOrderedWasherStaff(state.staff, activeYardCountByStaff),
    [state.staff, activeYardCountByStaff]
  );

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
      const prevStaff = state.staff.find((s) => s.id === latestOrder?.staffId);
      const canReusePrev =
        Boolean(prevStaff) &&
        prevStaff?.status === 'Ativo' &&
        (prevStaff ? isOperationalWasherMember(prevStaff) : false);
      const preferredStaff = canReusePrev
        ? prevStaff!.id
        : getPreferredDefaultWasherId(state.staff, activeYardCountByStaff);
      setStaffId(preferredStaff);
      setNotes('');
      setShowCustomForm(false);
      setConfirmDuplicate(false);
      setIsSubmitting(false);
      setSubmitError('');
      submitLockRef.current = false;
    }
  }, [plateQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!plateQuery || !result || !roleCapabilities.canOpenOrders) return null;

  const { vehicle, customer, orders } = result;
  const activeOrder = findActiveOrderByPlate(
    state.orders,
    vehicle.plate,
    state.empresaId
  );
  const activeOrderResponsible = activeOrder?.staffId
    ? activeOrder.staffId === state.adminProfile.id
      ? state.adminProfile.name
      : state.staff.find((s) => s.id === activeOrder.staffId)?.name
    : undefined;
  const allowBypassNow = Boolean(isAdmin && confirmDuplicate);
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

  const handleQuickOneClickStart = async () => {
    if (submitLockRef.current || isSubmitting) return;
    if (activeOrder) {
      setSubmitError(
        `Já existe uma OS ativa (${activeOrder.status}) para esta placa desde ${formatOrderDateTimeBR(
          activeOrder.createdAt
        )}.`
      );
      return;
    }
    const prevStaff = state.staff.find((s) => s.id === latestOrder?.staffId);
    const canReusePrev =
      Boolean(prevStaff) &&
      prevStaff?.status === 'Ativo' &&
      (prevStaff ? isOperationalWasherMember(prevStaff) : false);
    const chosenStaffId =
      (canReusePrev
        ? prevStaff!.id
        : getPreferredDefaultWasherId(state.staff, activeYardCountByStaff)) ||
      undefined;
    const comm =
      state.staff.find((s) => s.id === chosenStaffId)?.defaultCommissionPercent ??
      0;

    submitLockRef.current = true;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const res = await startWashForExistingVehicle({
        vehicleId: vehicle.id,
        serviceType: quickServiceName,
        price: quickServicePrice,
        staffId: chosenStaffId,
        commissionPercent: comm,
      });
      if (!res.ok) {
        setSubmitError(
          res.error || 'Não foi possível iniciar o serviço na nuvem.'
        );
        return;
      }
      onClose();
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCustomStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    if (activeOrder && !allowBypassNow) {
      setSubmitError(
        'Confirme a exceção de Administrador ou utilize a OS já ativa no pátio.'
      );
      return;
    }
    if (selectedServices.length === 0) {
      setSubmitError('Selecione pelo menos um serviço.');
      showToast('Selecione pelo menos um serviço.', 'warning');
      return;
    }
    const selectedMember = state.staff.find((s) => s.id === staffId);
    const comm = selectedMember?.defaultCommissionPercent ?? 0;

    submitLockRef.current = true;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const res = await startWashForExistingVehicle({
        vehicleId: vehicle.id,
        serviceType: selectedServices.map((s) => s.name).join(' + '),
        price: Math.max(0, Number(price.replace(',', '.')) || 0),
        staffId: staffId || undefined,
        commissionPercent: comm,
        notes,
        allowDuplicateOrder: allowBypassNow || undefined,
      });
      if (!res.ok) {
        setSubmitError(
          res.error || 'Não foi possível iniciar o serviço na nuvem.'
        );
        return;
      }
      onClose();
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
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
        <div className="rounded-xl border border-border bg-background/60 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <User className="h-4 w-4 text-sky-600 dark:text-primary" />
                <span>{customer?.name || 'Cliente cadastrado'}</span>
              </div>
              {customer?.phone && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-kpi">
                    {formatPhoneDisplay(customer.phone)}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Car className="h-3.5 w-3.5" />
                <span>
                  {vehicle.model} · {vehicle.color}
                </span>
              </div>
            </div>

            {roleCapabilities.canEditCustomerVehicle && onOpenEdit && (
              <button
                type="button"
                onClick={() => {
                  onOpenEdit({
                    vehicleId: vehicle.id,
                    customerId: customer?.id || vehicle.customerId,
                    orderId: activeOrder?.id,
                  });
                }}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-bold text-foreground transition-colors hover:border-primary/45 hover:bg-primary/10"
              >
                <Pencil className="h-3.5 w-3.5 text-sky-600 dark:text-primary" />
                <span>Editar dados</span>
              </button>
            )}
          </div>
        </div>

        {/* Active wash notice OR 1-click start */}
        {activeOrder && !showCustomForm ? (
          <div
            role="alert"
            className="space-y-3 rounded-xl border border-amber-500/45 bg-amber-500/12 p-4"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-accent" />
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold text-amber-900 dark:text-accent">
                  OS ativa em andamento ({activeOrder.status})
                </p>
                <p className="text-xs text-foreground/90">
                  {activeOrder.serviceType} ·{' '}
                  <span className="font-kpi font-bold">
                    {formatCurrencyBRL(activeOrder.price)}
                  </span>
                </p>
                <p className="font-kpi text-xs text-muted-foreground">
                  Entrada: {formatOrderDateTimeBR(activeOrder.createdAt)} ·
                  Responsável: {activeOrderResponsible || 'Não definido'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {roleCapabilities.canAddOrderServices && onOpenAddServices && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAddServices(activeOrder);
                  }}
                  className="btn-electric flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                >
                  <Plus className="h-4 w-4" />
                  <span>Adicionar serviços</span>
                </button>
              )}

              {onViewOrderInYard && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewOrderInYard(activeOrder);
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-bold text-foreground transition-colors hover:border-primary/45 hover:bg-primary/10"
                >
                  <Eye className="h-4 w-4 text-sky-600 dark:text-primary" />
                  <span>Ver OS no pátio</span>
                </button>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenComplete(activeOrder.id);
                }}
                className="btn-luxury-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm"
              >
                <Check className="h-4 w-4" />
                <span>Concluir e Receber Agora</span>
              </button>
            )}

            {isAdmin ? (
              <div className="space-y-2 border-t border-amber-500/30 pt-3">
                <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-amber-900 dark:text-accent">
                  <input
                    type="checkbox"
                    checked={confirmDuplicate}
                    onChange={(e) => {
                      setConfirmDuplicate(e.target.checked);
                      setSubmitError('');
                    }}
                    className="mt-0.5 h-4 w-4 accent-amber-600"
                  />
                  <span>
                    Confirmo que preciso abrir uma 2ª OS independente para esta
                    placa (exceção do Administrador).
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!confirmDuplicate}
                  onClick={() => {
                    setSubmitError('');
                    setShowCustomForm(true);
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center rounded-xl border border-amber-500/45 bg-background/70 px-3 text-xs font-bold text-foreground transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Abrir 2ª OS para esta placa
                </button>
              </div>
            ) : (
              <p className="border-t border-amber-500/30 pt-2.5 text-[11px] font-semibold text-amber-900/90 dark:text-accent">
                Abertura duplicada bloqueada. Apenas o Administrador pode
                autorizar abrir uma 2ª OS para uma placa já em atendimento.
              </p>
            )}
          </div>
        ) : !showCustomForm ? (
          <div className="space-y-2.5">
            {submitError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                {submitError}
              </p>
            )}

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleQuickOneClickStart}
              className="btn-electric flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl px-4 text-base disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play className="h-5 w-5" />
              <span>
                {isSubmitting
                  ? 'Salvando...'
                  : `Iniciar ${quickServiceName} (${formatCurrencyBRL(
                      quickServicePrice
                    )})`}
              </span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitError('');
                setShowCustomForm(true);
              }}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-border bg-background/60 px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-surface disabled:opacity-60"
            >
              Escolher outro serviço, valor ou lavador
            </button>
          </div>
        ) : (
          <form onSubmit={handleCustomStart} className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Serviços (pode marcar mais de um)
                </label>
                <span className="text-[11px] text-muted-foreground">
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
                          ? 'border-primary bg-primary/15 text-foreground'
                          : 'border-border bg-background/60 text-foreground hover:border-primary/40'
                      }`}
                    >
                      <div className="flex w-full items-start justify-between gap-1.5">
                        <span className="text-xs font-bold leading-tight">{item.name}</span>
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            selected
                              ? 'border-primary bg-primary text-white dark:text-slate-950'
                              : 'border-border bg-surface'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3" />}
                        </span>
                      </div>
                      <span className="font-kpi text-xs font-bold text-sky-700 dark:text-primary">
                        {formatCurrencyBRL(item.defaultPrice)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                  Valor cobrado (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="luxury-input font-kpi w-full min-h-[46px] rounded-xl px-3 text-base font-bold"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                  Lavador
                </label>
                <select
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className="luxury-input w-full min-h-[46px] rounded-xl px-2.5 text-sm"
                >
                  <option value="">Definir depois</option>
                  {orderedStaff.map((m) => {
                    const loadCount = activeYardCountByStaff[m.id] || 0;
                    const loadLabel =
                      m.status === 'Folga'
                        ? `Folga · ${m.role}`
                        : `${m.role} · ${
                            loadCount === 0 ? 'Livre' : `${loadCount} no pátio`
                          }`;
                    return (
                      <option key={m.id} value={m.id}>
                        {m.name} ({loadLabel})
                      </option>
                    );
                  })}
                  {state.adminProfile.id &&
                    !orderedStaff.some((m) => m.id === state.adminProfile.id) && (
                      <option value={state.adminProfile.id}>
                        {state.adminProfile.name} (Administrador)
                      </option>
                    )}
                </select>
              </div>
            </div>

            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setSubmitError('');
              }}
              placeholder="Observação opcional..."
              className="luxury-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
            />

            {submitError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                {submitError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setSubmitError('');
                  setShowCustomForm(false);
                }}
                className="min-h-[48px] rounded-xl border border-border bg-background/60 px-4 text-sm font-semibold text-foreground hover:bg-surface disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-electric flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>{isSubmitting ? 'Salvando...' : 'Iniciar Serviço'}</span>
              </button>
            </div>
          </form>
        )}

        {/* History list */}
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            <span>Histórico de lavagens ({orders.length})</span>
          </h3>
          <div className="divide-y divide-border rounded-xl border border-border bg-background/50">
            {orders.slice(0, 5).map((ord) => {
              const createdLabel = formatOrderDateTimeBR(ord.createdAt);
              const completedLabel = ord.completedAt
                ? formatOrderDateTimeBR(ord.completedAt)
                : '';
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
                    <p className="font-semibold text-foreground">
                      {ord.serviceType}
                    </p>
                    <p className="font-kpi text-xs text-muted-foreground">
                      {createdLabel} · {ord.status}
                      {completedLabel ? ` · Pago em ${completedLabel}` : ''}
                      {isAdmin && ord.paymentMethod ? ` · ${ord.paymentMethod}` : ''}
                      {staffName ? ` · ${staffName}` : ''}
                    </p>
                  </div>
                  <span className="font-kpi shrink-0 font-bold text-foreground">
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
