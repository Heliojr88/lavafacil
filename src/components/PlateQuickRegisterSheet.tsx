import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
  Eye,
  Plus,
  User,
  Wrench,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatCurrencyBRL,
  formatPlateDisplay,
  normalizePlate,
} from '../data/fipeCatalog';
import {
  getActiveYardCountByStaff,
  getOrderedWasherStaff,
  getPreferredDefaultWasherId,
} from '../utils/roles';
import {
  findActiveOrderByPlate,
  formatOrderDateTimeBR,
} from '../utils/orders';
import { WashOrder } from '../types/lavafacil';

interface PlateQuickRegisterSheetProps {
  open: boolean;
  initialPlate: string;
  onClose: () => void;
  onOpenExistingPlate?: (plate: string) => void;
  onOpenAddServices?: (order: WashOrder) => void;
  onViewOrderInYard?: (order: WashOrder) => void;
}

const POPULAR_COLORS = [
  'Branco',
  'Prata',
  'Preto',
  'Cinza',
  'Vermelho',
  'Azul',
];

export function PlateQuickRegisterSheet({
  open,
  initialPlate,
  onClose,
  onOpenExistingPlate,
  onOpenAddServices,
  onViewOrderInYard,
}: PlateQuickRegisterSheetProps) {
  const { state, isAdmin, roleCapabilities, registerAndStartWash, showToast } =
    useLavaFacil();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Customer
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');

  // Step 2: Vehicle
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('Prata');

  // Step 3: Services + Staff
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [price, setPrice] = useState<string>('50');
  const [staffId, setStaffId] = useState<string>('');
  const [notes, setNotes] = useState('');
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
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setStep(1);
      setName('');
      setPhone('');
      setCpf('');
      setEmail('');
      setPlate(normalizePlate(initialPlate));
      setModel('');
      setColor('Prata');
      const firstSvc = selectableServices[0];
      setSelectedServiceIds(firstSvc ? [firstSvc.id] : []);
      setPrice(String(firstSvc?.defaultPrice ?? 50));
      setStaffId(
        getPreferredDefaultWasherId(state.staff, activeYardCountByStaff)
      );
      setNotes('');
      setConfirmDuplicate(false);
      setIsSubmitting(false);
      setSubmitError('');
      submitLockRef.current = false;
    }
    wasOpenRef.current = open;
  }, [open, initialPlate]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open || !roleCapabilities.canOpenOrders) return null;

  const cleanTypedPlate = normalizePlate(plate);
  const matchedExistingVehicle =
    cleanTypedPlate.length >= 7
      ? state.vehicles.find(
          (v) =>
            normalizePlate(v.plate) === cleanTypedPlate &&
            (!v.empresaId || v.empresaId === state.empresaId)
        )
      : undefined;
  const activeOrderForTypedPlate =
    cleanTypedPlate.length >= 7
      ? findActiveOrderByPlate(state.orders, cleanTypedPlate, state.empresaId)
      : undefined;
  const activeOrderResponsible = activeOrderForTypedPlate?.staffId
    ? activeOrderForTypedPlate.staffId === state.adminProfile.id
      ? state.adminProfile.name
      : state.staff.find((s) => s.id === activeOrderForTypedPlate.staffId)?.name
    : undefined;
  const allowBypassNow = Boolean(isAdmin && confirmDuplicate);
  const isBlockedByActiveOrder = Boolean(
    activeOrderForTypedPlate && !allowBypassNow
  );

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

  const selectedServices = selectableServices.filter((s) =>
    selectedServiceIds.includes(s.id)
  );

  const handleNextFromStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Informe o nome do cliente.', 'warning');
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPlate = normalizePlate(plate);
    if (cleanPlate.length < 7) {
      showToast('Informe a placa completa com 7 letras e números.', 'warning');
      return;
    }
    if (!model.trim()) {
      showToast('Informe o modelo do veículo.', 'warning');
      return;
    }
    setStep(3);
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    if (isBlockedByActiveOrder) {
      setSubmitError(
        'Esta placa já possui uma OS ativa no pátio. Adicione serviços nela ou solicite autorização do Administrador.'
      );
      return;
    }
    if (selectedServices.length === 0) {
      setSubmitError('Selecione pelo menos um serviço para continuar.');
      showToast('Selecione pelo menos um serviço para continuar.', 'warning');
      return;
    }

    const numericPrice = Math.max(0, Number(price.replace(',', '.')) || 0);
    const selectedMember = state.staff.find((s) => s.id === staffId);
    const memberCommission = selectedMember?.defaultCommissionPercent ?? 0;
    const combinedServiceNames = selectedServices.map((s) => s.name).join(' + ');

    submitLockRef.current = true;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const res = await registerAndStartWash({
        customer: {
          name,
          phone: phone.trim(),
          cpf: cpf.trim() || 'Não informado',
          email: email.trim() || 'Não informado',
        },
        vehicle: {
          plate: normalizePlate(plate),
          model,
          color: color.trim() || 'Não informada',
          fipeValue: 0,
        },
        service: {
          serviceType: combinedServiceNames,
          price: numericPrice,
          staffId: staffId || undefined,
          commissionPercent: memberCommission,
          notes,
        },
        allowDuplicateOrder: allowBypassNow || undefined,
      });
      if (!res.ok) {
        setSubmitError(
          res.error || 'Não foi possível salvar a ordem de serviço na nuvem.'
        );
        return;
      }
      onClose();
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const stepTitles: Record<1 | 2 | 3, string> = {
    1: 'Etapa 1 de 3 · Dados do Cliente',
    2: 'Etapa 2 de 3 · Dados do Carro',
    3: 'Etapa 3 de 3 · Escolha os Serviços',
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Cadastro Rápido por Placa"
      subtitle={stepTitles[step]}
    >
      {/* Clean step progress indicator */}
      <div className="mb-5 grid grid-cols-3 gap-2">
        {[
          { num: 1 as const, label: 'Cliente', icon: User },
          { num: 2 as const, label: 'Carro', icon: Car },
          { num: 3 as const, label: 'Serviço', icon: Wrench },
        ].map(({ num, label, icon: Icon }) => {
          const isActive = step === num;
          const isDone = step > num;
          return (
            <button
              key={num}
              type="button"
              onClick={() => {
                if (num < step) setStep(num);
              }}
              disabled={num > step}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-bold transition-all whitespace-nowrap ${
                isActive
                  ? 'border-primary bg-primary text-white shadow-sm dark:text-slate-950'
                  : isDone
                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-border bg-background/50 text-muted-foreground opacity-65'
              }`}
            >
              {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {step === 1 && (
        <form onSubmit={handleNextFromStep1} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Nome *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: João Paulo Oliveira"
              className="luxury-input w-full min-h-[48px] rounded-xl px-4 text-base"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              WhatsApp / telefone
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(11) 99999-8888"
              className="luxury-input font-kpi w-full min-h-[48px] rounded-xl px-4 text-base"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                CPF (opcional)
              </label>
              <input
                type="text"
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                className="luxury-input font-kpi w-full min-h-[48px] rounded-xl px-4 text-base"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                E-mail (opcional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cliente@email.com"
                className="luxury-input w-full min-h-[48px] rounded-xl px-4 text-base"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="btn-electric flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 text-base whitespace-nowrap"
            >
              <span>Continuar para o Carro</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={handleNextFromStep2} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Placa do veículo *
            </label>
            <input
              type="text"
              required
              maxLength={8}
              value={plate}
              onChange={(e) => {
                setPlate(normalizePlate(e.target.value));
                setConfirmDuplicate(false);
                setSubmitError('');
              }}
              placeholder="ABC1D23"
              className="luxury-input font-kpi w-full min-h-[52px] rounded-xl px-4 text-xl font-extrabold uppercase tracking-widest"
            />
          </div>

          {activeOrderForTypedPlate && (
            <div
              role="alert"
              className="space-y-2.5 rounded-xl border border-amber-500/45 bg-amber-500/12 p-3.5 text-xs"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-accent" />
                <div className="space-y-0.5">
                  <p className="font-bold text-amber-900 dark:text-accent">
                    Placa já com OS ativa ({activeOrderForTypedPlate.status})
                  </p>
                  <p className="text-foreground/90">
                    {activeOrderForTypedPlate.serviceType} ·{' '}
                    <span className="font-kpi font-bold">
                      {formatCurrencyBRL(activeOrderForTypedPlate.price)}
                    </span>
                  </p>
                  <p className="font-kpi text-muted-foreground">
                    Entrada:{' '}
                    {formatOrderDateTimeBR(activeOrderForTypedPlate.createdAt)}{' '}
                    · Responsável: {activeOrderResponsible || 'Não definido'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {roleCapabilities.canAddOrderServices && onOpenAddServices && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAddServices(activeOrderForTypedPlate);
                    }}
                    className="btn-electric inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Adicionar serviços</span>
                  </button>
                )}
                {onViewOrderInYard && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewOrderInYard(activeOrderForTypedPlate);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-bold text-foreground"
                  >
                    <Eye className="h-3.5 w-3.5 text-sky-600 dark:text-primary" />
                    <span>Ver no pátio</span>
                  </button>
                )}
              </div>
              {isAdmin ? (
                <label className="flex cursor-pointer items-start gap-2 border-t border-amber-500/30 pt-2 font-semibold text-amber-900 dark:text-accent">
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
                    Confirmo abrir uma 2ª OS independente para esta placa
                    (Administrador).
                  </span>
                </label>
              ) : (
                <p className="border-t border-amber-500/30 pt-2 text-[11px] font-semibold text-amber-900/90 dark:text-accent">
                  Apenas o Administrador pode autorizar abrir uma 2ª OS.
                </p>
              )}
            </div>
          )}

          {!activeOrderForTypedPlate && matchedExistingVehicle && (
            <div className="space-y-2 rounded-xl border border-primary/35 bg-primary/10 p-3 text-xs">
              <p className="font-semibold text-foreground">
                A placa{' '}
                <strong className="font-kpi">
                  {formatPlateDisplay(matchedExistingVehicle.plate)}
                </strong>{' '}
                já está cadastrada ({matchedExistingVehicle.model}). Uma nova OS
                será vinculada ao cadastro existente sem duplicar cliente ou
                veículo.
              </p>
              {onOpenExistingPlate && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenExistingPlate(matchedExistingVehicle.plate);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-primary/40 bg-surface px-3 text-xs font-bold text-sky-800 dark:text-primary"
                >
                  <Car className="h-3.5 w-3.5" />
                  <span>Abrir cliente encontrado</span>
                </button>
              )}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Modelo *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Ex: Onix, HB20, Corolla, Strada..."
              className="luxury-input w-full min-h-[48px] rounded-xl px-4 text-base"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Cor (opcional)
            </label>
            <div className="mb-2 grid grid-cols-3 gap-2">
              {POPULAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`min-h-[42px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                    color === c
                      ? 'border-primary bg-primary text-white dark:text-slate-950'
                      : 'border-border bg-background/60 text-foreground hover:border-primary/40'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="Ou digite outra cor"
              className="luxury-input w-full min-h-[44px] rounded-xl px-4 text-sm"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-border bg-background/60 px-4 text-sm font-semibold text-foreground hover:border-primary/40"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar</span>
            </button>
            <button
              type="submit"
              className="btn-electric flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-base whitespace-nowrap"
            >
              <span>Escolher Serviço</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={handleFinish} className="space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3 text-sm">
            <div>
              <span className="font-kpi font-bold text-foreground">
                {formatPlateDisplay(plate)}
              </span>
              <span className="mx-2 text-muted-foreground">·</span>
              <span className="text-muted-foreground">{model}</span>
            </div>
            <span className="text-muted-foreground">{name.split(' ')[0]}</span>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className="text-sm font-semibold text-foreground">
                Serviços (pode marcar mais de um)
              </label>
              <span className="text-xs font-medium text-muted-foreground">
                {selectedServices.length} selecionado{selectedServices.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {selectableServices.map((item) => {
                const selected = selectedServiceIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleToggleService(item.id)}
                    className={`flex min-h-[78px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-primary bg-primary/12 text-foreground ring-2 ring-primary/25'
                        : 'border-border bg-background/60 text-foreground hover:border-primary/40'
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-1.5">
                      <span className="text-sm font-bold leading-tight">{item.name}</span>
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
                      {formatCurrencyBRL(item.defaultPrice)}
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedServices.length > 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Selecionados:{' '}
                <strong className="text-foreground">
                  {selectedServices.map((s) => s.name).join(' + ')}
                </strong>
              </p>
            ) : (
              <p className="mt-2 text-xs font-medium text-amber-700 dark:text-accent">
                Marque ao menos um serviço acima.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Valor cobrado (R$)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="luxury-input font-kpi w-full min-h-[48px] rounded-xl px-4 text-lg font-bold"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Quem vai lavar?
              </label>
              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="luxury-input w-full min-h-[48px] rounded-xl px-3 text-sm font-medium"
              >
                <option value="">Definir depois</option>
                {orderedStaff.map((member) => {
                  const loadCount = activeYardCountByStaff[member.id] || 0;
                  const loadLabel =
                    member.status === 'Folga'
                      ? `Folga · ${member.role}`
                      : `${member.role} · ${
                          loadCount === 0 ? 'Livre' : `${loadCount} no pátio`
                        }`;
                  return (
                    <option key={member.id} value={member.id}>
                      {member.name} ({loadLabel})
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

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Observação rápida (opcional)
            </label>
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setSubmitError('');
              }}
              placeholder="Ex: Cuidado com som no porta-malas"
              className="luxury-input w-full min-h-[44px] rounded-xl px-4 text-sm"
            />
          </div>

          {isBlockedByActiveOrder && activeOrderForTypedPlate && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/45 bg-amber-500/12 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:text-accent"
            >
              Já existe uma OS ativa ({activeOrderForTypedPlate.status}) aberta
              em {formatOrderDateTimeBR(activeOrderForTypedPlate.createdAt)} para
              esta placa. Volte à etapa do carro para abrir a OS ativa ou
              confirmar exceção (Administrador).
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

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setSubmitError('');
                setStep(2);
              }}
              className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-border bg-background/60 px-4 text-sm font-semibold text-foreground hover:border-primary/40 disabled:opacity-60"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar</span>
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isBlockedByActiveOrder}
              className="btn-luxury-primary flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-base whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Check className="h-5 w-5" />
              <span>{isSubmitting ? 'Salvando...' : 'Colocar no Pátio'}</span>
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}

