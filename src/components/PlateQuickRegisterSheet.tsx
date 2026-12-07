import React, { useEffect, useRef, useState } from 'react';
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
  const { state, registerAndStartWash, showToast } = useLavaFacil();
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

  const activeServices = state.serviceCatalog.filter((s) => s.active);
  const selectableServices =
    activeServices.length > 0 ? activeServices : state.serviceCatalog;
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
      const activeStaff = state.staff.filter((s) => s.status === 'Ativo');
      setStaffId(activeStaff.length > 0 ? activeStaff[0].id : '');
      setNotes('');
    }
    wasOpenRef.current = open;
  }, [open, initialPlate]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedServices.length === 0) {
      showToast('Selecione pelo menos um serviço para continuar.', 'warning');
      return;
    }

    const numericPrice = Math.max(0, Number(price.replace(',', '.')) || 0);
    const selectedMember = state.staff.find((s) => s.id === staffId);
    const memberCommission = selectedMember?.defaultCommissionPercent ?? 0;
    const combinedServiceNames = selectedServices.map((s) => s.name).join(' + ');

    registerAndStartWash({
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
    onClose();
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
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors ${
                isActive
                  ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                  : isDone
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-500'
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
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Nome *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: João Paulo Oliveira"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-sky-400"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              WhatsApp / telefone
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(11) 99999-8888"
              className="font-mono-num w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-sky-400"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                CPF (opcional)
              </label>
              <input
                type="text"
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                className="font-mono-num w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-sky-400"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                E-mail (opcional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cliente@email.com"
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-sky-400"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 text-base font-bold text-white transition-colors hover:bg-sky-700 active:scale-[0.99] dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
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
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Placa do veículo *
            </label>
            <input
              type="text"
              required
              maxLength={8}
              value={plate}
              onChange={(e) => setPlate(normalizePlate(e.target.value))}
              placeholder="ABC1D23"
              className="font-mono-num w-full min-h-[52px] rounded-xl border-2 border-slate-300 bg-slate-50 px-4 text-xl font-bold uppercase tracking-widest text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Modelo *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Ex: Onix, HB20, Corolla, Strada..."
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Cor (opcional)
            </label>
            <div className="mb-2 grid grid-cols-3 gap-2">
              {POPULAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`min-h-[42px] rounded-xl border px-3 text-sm font-medium transition-colors ${
                    color === c
                      ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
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
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar</span>
            </button>
            <button
              type="submit"
              className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 text-base font-bold text-white transition-colors hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              <span>Escolher Serviço</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={handleFinish} className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 text-sm dark:border-slate-800">
            <div>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                {formatPlateDisplay(plate)}
              </span>
              <span className="mx-2 text-slate-400">·</span>
              <span className="text-slate-600 dark:text-slate-300">{model}</span>
            </div>
            <span className="text-slate-500 dark:text-slate-400">{name.split(' ')[0]}</span>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Serviços (pode marcar mais de um)
              </label>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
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
                    className={`flex min-h-[78px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-sky-600 bg-sky-50 text-sky-950 ring-2 ring-sky-600/20 dark:border-sky-400 dark:bg-sky-950/60 dark:text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-1.5">
                      <span className="text-sm font-bold leading-tight">{item.name}</span>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs ${
                          selected
                            ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                            : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </div>
                    <span className="font-mono-num mt-1.5 text-sm font-bold text-sky-700 dark:text-sky-300">
                      {formatCurrencyBRL(item.defaultPrice)}
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedServices.length > 0 ? (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                Selecionados:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {selectedServices.map((s) => s.name).join(' + ')}
                </strong>
              </p>
            ) : (
              <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                Marque ao menos um serviço acima.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Valor cobrado (R$)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="font-mono-num w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-lg font-bold text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Quem vai lavar?
              </label>
              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">Definir depois</option>
                {state.staff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} ({member.status === 'Folga' ? 'Folga' : member.role})
                  </option>
                ))}
                <option value={state.adminProfile.id}>
                  {state.adminProfile.name} (Administrador)
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Observação rápida (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Cuidado com som no porta-malas"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar</span>
            </button>
            <button
              type="submit"
              className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-base font-bold text-white transition-colors hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <Check className="h-5 w-5" />
              <span>Colocar no Pátio</span>
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}

