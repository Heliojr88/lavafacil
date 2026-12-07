import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Car,
  CheckCheck,
  CheckCircle2,
  Clock,
  Droplets,
  Megaphone,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatCurrencyBRL,
  formatPlateDisplay,
  normalizePlate,
} from '../data/fipeCatalog';
import { WashOrder, WashStatus } from '../types/lavafacil';
import { PlateQuickRegisterSheet } from './PlateQuickRegisterSheet';
import { ExistingVehicleSheet } from './ExistingVehicleSheet';
import { CompleteWashSheet } from './CompleteWashSheet';

type QueueFilter = 'Todos' | WashStatus;

function isSameCalendarDay(isoA: string, dateB: Date): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

function formatElapsedTimer(fromIso: string, nowMs: number): string {
  const originMs = new Date(fromIso).getTime();
  const totalSeconds = Math.max(0, Math.floor((nowMs - originMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (totalSeconds < 60) {
    return `${secs}s`;
  }
  if (hours === 0) {
    return `${mins} min ${String(secs).padStart(2, '0')}s`;
  }
  return `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function HomeDashboard() {
  const {
    state,
    currentUser,
    isAdmin,
    desktopView,
    advanceOrderStatus,
    assignOrderStaff,
    markStaffMessageRead,
  } = useLavaFacil();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [plateInput, setPlateInput] = useState('');
  const [filter, setFilter] = useState<QueueFilter>('Todos');
  const [registerPlate, setRegisterPlate] = useState<string | null>(null);
  const [selectedExistingPlate, setSelectedExistingPlate] = useState<string | null>(
    null
  );
  const [orderToComplete, setOrderToComplete] = useState<WashOrder | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const myPendingAlerts = useMemo(() => {
    if (!currentUser) return [];
    const statusPriority: Record<WashStatus, number> = {
      Aguardando: 0,
      Lavando: 1,
      Pronto: 2,
      Concluído: 3,
    };
    return state.orders
      .filter(
        (o) => o.staffId === currentUser.id && o.status !== 'Concluído'
      )
      .sort((a, b) => {
        if (statusPriority[a.status] !== statusPriority[b.status]) {
          return statusPriority[a.status] - statusPriority[b.status];
        }
        return (
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      });
  }, [state.orders, currentUser]);

  const unreadAdminMessages = useMemo(() => {
    if (!currentUser || isAdmin) return [];
    return (state.staffMessages || [])
      .filter((m) => m.recipientId === currentUser.id && !m.readAt && !m.lida)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [state.staffMessages, currentUser, isAdmin]);

  const normalizedQuery = normalizePlate(plateInput);

  // Live matches when user types in the plate bar
  const matchingVehicles = useMemo(() => {
    if (!normalizedQuery) return [];
    return state.vehicles
      .filter((v) => v.plate.includes(normalizedQuery))
      .slice(0, 4);
  }, [state.vehicles, normalizedQuery]);

  const exactVehicleMatch = useMemo(() => {
    if (normalizedQuery.length < 7) return null;
    return state.vehicles.find((v) => v.plate === normalizedQuery) || null;
  }, [state.vehicles, normalizedQuery]);

  const today = useMemo(() => new Date(), []);

  // Today's orders + any still active orders from earlier
  const todayOrders = useMemo(() => {
    return state.orders
      .filter(
        (o) => isSameCalendarDay(o.createdAt, today) || o.status !== 'Concluído'
      )
      .sort((a, b) => {
        const rank: Record<WashStatus, number> = {
          Pronto: 0,
          Lavando: 1,
          Aguardando: 2,
          Concluído: 3,
        };
        if (rank[a.status] !== rank[b.status]) {
          return rank[a.status] - rank[b.status];
        }
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      });
  }, [state.orders, today]);

  const filteredOrders = useMemo(() => {
    if (filter === 'Todos') return todayOrders;
    return todayOrders.filter((o) => o.status === filter);
  }, [todayOrders, filter]);

  const stats = useMemo(() => {
    const washedTodayCount = state.orders.filter(
      (o) =>
        o.status === 'Concluído' &&
        isSameCalendarDay(o.completedAt || o.createdAt, today)
    ).length;

    const todayRevenue = state.transactions
      .filter(
        (t) => t.type === 'entrada' && isSameCalendarDay(t.date, today)
      )
      .reduce((acc, t) => acc + t.amount, 0);

    const inYardCount = state.orders.filter(
      (o) => o.status !== 'Concluído'
    ).length;

    return { washedTodayCount, todayRevenue, inYardCount };
  }, [state.orders, state.transactions, today]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedQuery) {
      setRegisterPlate('');
      return;
    }
    if (exactVehicleMatch) {
      setSelectedExistingPlate(exactVehicleMatch.plate);
    } else if (matchingVehicles.length === 1 && normalizedQuery.length >= 4) {
      setSelectedExistingPlate(matchingVehicles[0].plate);
    } else {
      setRegisterPlate(normalizedQuery);
    }
  };

  const openCompleteById = (orderId: string) => {
    const found = state.orders.find((o) => o.id === orderId) || null;
    setOrderToComplete(found);
  };

  const statusMeta: Record<
    WashStatus,
    { label: string; icon: React.ElementType; classes: string }
  > = {
    Aguardando: {
      label: 'Aguardando',
      icon: Clock,
      classes:
        'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    },
    Lavando: {
      label: 'Lavando',
      icon: Droplets,
      classes:
        'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    },
    Pronto: {
      label: 'Pronto',
      icon: Sparkles,
      classes:
        'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    },
    Concluído: {
      label: 'Concluído',
      icon: CheckCircle2,
      classes:
        'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    },
  };

  const isWide = desktopView === 'wide';

  return (
    <div className="space-y-5">
      {/* Admin Messages for Logged-in Employee */}
      {unreadAdminMessages.length > 0 && (
        <section
          aria-label="Mensagens do Administrador"
          className="space-y-2.5"
        >
          {unreadAdminMessages.map((msg) => {
            const msgTime = new Date(msg.createdAt).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={msg.id}
                className="rounded-2xl border-2 border-indigo-300 bg-indigo-50 p-4 shadow-xs dark:border-indigo-700 dark:bg-indigo-950/45"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white dark:bg-indigo-500 dark:text-slate-950">
                    <Megaphone className="h-3.5 w-3.5" />
                    <span>Mensagem do Administrador</span>
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                    {msgTime}
                  </span>
                </div>

                <p className="mt-2.5 text-sm font-bold leading-relaxed text-slate-900 dark:text-white">
                  {msg.text}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-indigo-200/80 pt-2.5 dark:border-indigo-800/70">
                  <span className="text-xs font-medium text-indigo-800 dark:text-indigo-200">
                    Enviado por: <strong>{msg.senderName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => markStaffMessageRead(msg.id)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-indigo-700 active:scale-[0.99] dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400"
                  >
                    <CheckCheck className="h-4 w-4" />
                    <span>Ciente / Marcar como lida</span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Personal Service Alerts with Live Timer (strictly filtered by logged-in responsible user) */}
      {myPendingAlerts.length > 0 && (
        <section
          aria-label="Alertas pessoais de serviço"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Seus Alertas de Serviço ({myPendingAlerts.length})
              </h2>
            </div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Sob sua responsabilidade
            </span>
          </div>

          <div className="space-y-2.5">
            {myPendingAlerts.map((order) => {
              const vehicle = state.vehicles.find(
                (v) => v.id === order.vehicleId
              );
              const plateFmt = formatPlateDisplay(order.plate);
              const modelName = vehicle?.model || 'Veículo';
              const isWaiting = order.status === 'Aguardando';
              const isWashing = order.status === 'Lavando';
              const timerAnchor = isWaiting
                ? order.createdAt
                : order.statusChangedAt || order.createdAt;
              const elapsedText = formatElapsedTimer(timerAnchor, nowMs);

              return (
                <div
                  key={order.id}
                  className={`rounded-2xl border p-4 shadow-xs transition-colors ${
                    isWaiting
                      ? 'border-amber-300 bg-amber-50/90 dark:border-amber-800/80 dark:bg-amber-950/35'
                      : 'border-sky-300 bg-sky-50/90 dark:border-sky-800/80 dark:bg-sky-950/35'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-bold ${
                        isWaiting
                          ? 'border-amber-300 bg-amber-100/90 text-amber-900 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-200'
                          : 'border-sky-300 bg-sky-100/90 text-sky-900 dark:border-sky-700 dark:bg-sky-900/60 dark:text-sky-200'
                      }`}
                    >
                      {isWaiting ? (
                        <Clock className="h-3.5 w-3.5" />
                      ) : isWashing ? (
                        <Droplets className="h-3.5 w-3.5" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isWaiting
                          ? 'Aguardando início'
                          : isWashing
                            ? 'Em andamento'
                            : 'Aguardando recebimento'}
                      </span>
                    </span>

                    <span
                      className={`font-mono-num inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${
                        isWaiting
                          ? 'bg-amber-200/70 text-amber-950 dark:bg-amber-900/70 dark:text-amber-100'
                          : 'bg-sky-200/70 text-sky-950 dark:bg-sky-900/70 dark:text-sky-100'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {isWaiting
                          ? `Aguardando há ${elapsedText}`
                          : isWashing
                            ? `Em andamento há ${elapsedText}`
                            : `Aguardando recebimento há ${elapsedText}`}
                      </span>
                    </span>
                  </div>

                  <p className="mt-2.5 text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                    {isWaiting
                      ? `O veículo ${modelName} (${plateFmt}) está sob sua responsabilidade aguardando início da lavagem.`
                      : `O veículo ${modelName} (${plateFmt}) está sob sua responsabilidade aguardando conclusão/recebimento.`}
                  </p>

                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Serviço: <strong>{order.serviceType}</strong>
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {isWaiting && (
                      <button
                        type="button"
                        onClick={() => advanceOrderStatus(order.id, 'Lavando')}
                        className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.99]"
                      >
                        <Droplets className="h-4 w-4" />
                        <span>Iniciar Lavagem</span>
                      </button>
                    )}

                    {isWashing && (
                      <>
                        <button
                          type="button"
                          onClick={() => advanceOrderStatus(order.id, 'Pronto')}
                          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white transition-colors hover:bg-sky-700 active:scale-[0.99] dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>Marcar como Pronto</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setOrderToComplete(order)}
                            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-600 bg-white px-3.5 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-50 dark:border-emerald-500 dark:bg-slate-900 dark:text-emerald-300"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Concluir e Receber</span>
                          </button>
                        )}
                      </>
                    )}

                    {order.status === 'Pronto' && (
                      isAdmin ? (
                        <button
                          type="button"
                          onClick={() => setOrderToComplete(order)}
                          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Concluir e Receber</span>
                        </button>
                      ) : (
                        <div className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-white/80 px-3 text-xs font-bold text-sky-900 dark:border-sky-800 dark:bg-slate-900/70 dark:text-sky-200">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          <span>Pronto · Aguardando recebimento no caixa</span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Primary Quick Action Bar: Search or Register by PLACA */}
      <section
        aria-label="Buscar ou cadastrar por placa"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Buscar ou cadastrar por PLACA
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Mercosul ou antiga
          </span>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              maxLength={8}
              value={plateInput}
              onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
              placeholder="Ex: ABC1D23"
              aria-label="Digite a placa do carro"
              className="font-mono-num min-h-[52px] w-full rounded-xl border-2 border-slate-300 bg-slate-50 pr-4 pl-11 text-lg font-bold uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-sky-400"
            />
          </div>

          <button
            type="submit"
            className="flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white transition-colors hover:bg-sky-700 active:scale-[0.98] dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            {exactVehicleMatch ? (
              <>
                <span>Abrir</span>
                <ArrowRight className="h-4 w-4" />
              </>
            ) : (
              <>
                <Plus className="h-5 w-5" />
                <span>{normalizedQuery ? 'Cadastrar' : 'Novo'}</span>
              </>
            )}
          </button>
        </form>

        {/* Instant live results dropdown inside the search block */}
        {normalizedQuery.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            {matchingVehicles.length > 0 ? (
              matchingVehicles.map((veh) => {
                const owner = state.customers.find(
                  (c) => c.id === veh.customerId
                );
                return (
                  <button
                    key={veh.id}
                    type="button"
                    onClick={() => {
                      setSelectedExistingPlate(veh.plate);
                      setPlateInput('');
                    }}
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-left transition-colors hover:border-sky-500 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800/80 dark:hover:border-sky-400"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                          {formatPlateDisplay(veh.plate)}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                          {veh.model}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {owner?.name || 'Cliente'} · {veh.color}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-sky-700 dark:text-sky-400">
                      Ver / Lavar →
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-sky-300 bg-sky-50/70 px-3.5 py-3 dark:border-sky-800 dark:bg-sky-950/30">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Placa{' '}
                    <span className="font-mono-num font-bold">
                      {formatPlateDisplay(normalizedQuery)}
                    </span>{' '}
                    não encontrada
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Cadastre cliente, carro e serviço em 3 passos rápidos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRegisterPlate(normalizedQuery);
                    setPlateInput('');
                  }}
                  className="min-h-[44px] shrink-0 rounded-xl bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                >
                  Cadastrar agora
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Summary KPI Cards */}
      <section
        aria-label="Resumo do dia"
        className={`grid gap-3 ${
          isAdmin ? (isWide ? 'grid-cols-3' : 'grid-cols-2') : 'grid-cols-2'
        }`}
      >
        {/* Faturamento do dia - visible only to Admin */}
        {isAdmin && (
          <div
            className={`rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${
              isWide ? 'order-2' : 'col-span-2'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Faturamento do dia
              </span>
              <Wallet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="font-mono-num mt-1.5 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {formatCurrencyBRL(stats.todayRevenue)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Entradas confirmadas hoje
            </p>
          </div>
        )}

        <div
          className={`rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${
            isAdmin && isWide ? 'order-1' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
              Carros lavados hoje
            </span>
            <CheckCircle2 className="h-5 w-5 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="font-mono-num mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">
            {stats.washedTodayCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Finalizados e pagos
          </p>
        </div>

        <div
          className={`rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${
            isWide ? 'order-3' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
              Carros no pátio
            </span>
            <Car className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="font-mono-num mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">
            {stats.inYardCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Em andamento agora
          </p>
        </div>
      </section>

      {/* Queue List Section */}
      <section aria-label="Carros do dia" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Movimento de hoje
          </h2>
          <button
            type="button"
            onClick={() => setRegisterPlate('')}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>Novo Carro</span>
          </button>
        </div>

        {/* Filter bar */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {(
            ['Todos', 'Aguardando', 'Lavando', 'Pronto', 'Concluído'] as QueueFilter[]
          ).map((tab) => {
            const active = filter === tab;
            const count =
              tab === 'Todos'
                ? todayOrders.length
                : todayOrders.filter((o) => o.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        {/* Orders list */}
        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
            <Car className="mx-auto h-9 w-9 text-slate-400" />
            <p className="mt-2 text-base font-bold text-slate-800 dark:text-slate-100">
              Nenhum carro nessa fila
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Busque uma placa acima ou cadastre o próximo cliente.
            </p>
          </div>
        ) : (
          <div
            className={`grid gap-3 ${
              isWide ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {filteredOrders.map((order) => {
              const vehicle = state.vehicles.find(
                (v) => v.id === order.vehicleId
              );
              const customer = state.customers.find(
                (c) => c.id === order.customerId
              );
              const staffMember = state.staff.find(
                (s) => s.id === order.staffId
              );
              const responsibleName =
                order.staffId === state.adminProfile.id
                  ? state.adminProfile.name
                  : staffMember?.name;
              const st = statusMeta[order.status];
              const StatusIcon = st.icon;
              const timeStr = new Date(order.createdAt).toLocaleTimeString(
                'pt-BR',
                { hour: '2-digit', minute: '2-digit' }
              );

              return (
                <article
                  key={order.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedExistingPlate(order.plate)}
                        className="min-w-0 text-left transition-opacity hover:opacity-80"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1 text-sm font-bold tracking-wide text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                            {formatPlateDisplay(order.plate)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-bold ${st.classes}`}
                          >
                            <StatusIcon className="h-3.5 w-3.5" />
                            <span>{st.label}</span>
                          </span>
                        </div>
                        <h3 className="mt-2 truncate text-base font-bold text-slate-900 dark:text-white">
                          {vehicle?.model || 'Veículo'}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {customer?.name || 'Cliente'} · {vehicle?.color || ''} · Chegou às {timeStr}
                        </p>
                      </button>

                      <div className="shrink-0 text-right">
                        <p className="font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                          {formatCurrencyBRL(order.price)}
                        </p>
                        <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
                          {order.serviceType}
                        </p>
                      </div>
                    </div>

                    {order.notes && (
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                        Obs: {order.notes}
                      </p>
                    )}

                    {/* Staff assignment row */}
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                        <span>Responsável:</span>
                      </div>

                      {order.status === 'Concluído' ? (
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {responsibleName || 'Não informado'}
                          {order.paymentMethod ? ` · Pago no ${order.paymentMethod}` : ''}
                        </span>
                      ) : (
                        <select
                          aria-label={`Selecionar lavador para ${formatPlateDisplay(order.plate)}`}
                          value={order.staffId || ''}
                          onChange={(e) => {
                            const id = e.target.value;
                            const m = state.staff.find((s) => s.id === id);
                            assignOrderStaff(
                              order.id,
                              id,
                              m?.defaultCommissionPercent ?? 0
                            );
                          }}
                          className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          <option value="">Escolher lavador</option>
                          {state.staff.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.status === 'Folga' ? 'Folga' : m.role})
                            </option>
                          ))}
                          <option value={state.adminProfile.id}>
                            {state.adminProfile.name} (Administrador)
                          </option>
                        </select>
                      )}
                    </div>

                    {/* Admin-only discreet audit trail */}
                    {isAdmin && (order.createdByName || order.completedByName) && (
                      <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
                        {order.createdByName
                          ? `Lançado por: ${order.createdByName.split(' ')[0]} às ${timeStr}`
                          : ''}
                        {order.createdByName && order.completedByName ? ' · ' : ''}
                        {order.completedByName && order.completedAt
                          ? `Finalizado por: ${order.completedByName.split(' ')[0]} às ${new Date(
                              order.completedAt
                            ).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : ''}
                      </p>
                    )}
                  </div>

                  {/* Quick action buttons */}
                  {order.status !== 'Concluído' && (
                    <div className="flex gap-2 pt-1">
                      {order.status === 'Aguardando' && (
                        <button
                          type="button"
                          onClick={() => advanceOrderStatus(order.id, 'Lavando')}
                          className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-sm font-bold text-white transition-colors hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                        >
                          <Droplets className="h-4 w-4" />
                          <span>Iniciar Lavagem</span>
                        </button>
                      )}

                      {order.status === 'Lavando' && (
                        <button
                          type="button"
                          onClick={() => advanceOrderStatus(order.id, 'Pronto')}
                          className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>Marcar Pronto</span>
                        </button>
                      )}

                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => setOrderToComplete(order)}
                          className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-bold transition-colors ${
                            order.status === 'Pronto'
                              ? 'flex-1 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950'
                              : 'border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>
                            {order.status === 'Pronto'
                              ? 'Concluir e Receber'
                              : 'Receber'}
                          </span>
                        </button>
                      ) : (
                        order.status === 'Pronto' && (
                          <div className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Pronto · Aguardando recebimento no caixa</span>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modals / Bottom Sheets */}
      <PlateQuickRegisterSheet
        open={registerPlate !== null}
        initialPlate={registerPlate || ''}
        onClose={() => setRegisterPlate(null)}
      />

      <ExistingVehicleSheet
        plateQuery={selectedExistingPlate}
        onClose={() => setSelectedExistingPlate(null)}
        onOpenComplete={openCompleteById}
      />

      <CompleteWashSheet
        order={orderToComplete}
        onClose={() => setOrderToComplete(null)}
      />
    </div>
  );
}
