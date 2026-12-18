import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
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

interface PlateQuickRegisterSheetProps {
  open: boolean;
  initialPlate: string;
  onClose: () => void;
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
}: PlateQuickRegisterSheetProps) {
  const { state, roleCapabilities, registerAndStartWash, showToast } =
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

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
      setIsSubmitting(false);
      setSubmitError('');
    }
    wasOpenRef.current = open;
  }, [open, initialPlate]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open || !roleCapabilities.canOpenOrders) return null;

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
    if (isSubmitting) return;
    if (selectedServices.length === 0) {
      setSubmitError('Selecione pelo menos um serviço para continuar.');
      showToast('Selecione pelo menos um serviço para continuar.', 'warning');
      return;
    }

    const numericPrice = Math.max(0, Number(price.replace(',', '.')) || 0);
    const selectedMember = state.staff.find((s) => s.id === staffId);
    const memberCommission = selectedMember?.defaultCommissionPercent ?? 0;
    const combinedServiceNames = selectedServices.map((s) => s.name).join(' + ');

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
      });
      if (!res.ok) {
        setSubmitError(
          res.error || 'Não foi possível salvar a ordem de serviço na nuvem.'
        );
        return;
      }
      onClose();
    } finally {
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
              onChange={(e) => setPlate(normalizePlate(e.target.value))}
              placeholder="ABC1D23"
              className="luxury-input font-kpi w-full min-h-[52px] rounded-xl px-4 text-xl font-extrabold uppercase tracking-widest"
            />
          </div>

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
              disabled={isSubmitting}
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

