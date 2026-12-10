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
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  Wallet,
  XCircle,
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
import { RefundOrderSheet } from './RefundOrderSheet';
import { AddOrderServicesSheet } from './AddOrderServicesSheet';
import { CancelOrderSheet } from './CancelOrderSheet';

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
  const [orderToRefund, setOrderToRefund] = useState<WashOrder | null>(null);
  const [orderToAddService, setOrderToAddService] = useState<WashOrder | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<WashOrder | null>(null);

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
      Cancelado: 4,
      Estornado: 5,
    };
    return state.orders
      .filter(
        (o) =>
          o.staffId === currentUser.id &&
          o.status !== 'Concluído' &&
          o.status !== 'Estornado' &&
          o.status !== 'Cancelado'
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
        (o) =>
          isSameCalendarDay(o.createdAt, today) ||
          (o.status !== 'Concluído' &&
            o.status !== 'Estornado' &&
            o.status !== 'Cancelado')
      )
      .sort((a, b) => {
        const rank: Record<WashStatus, number> = {
          Pronto: 0,
          Lavando: 1,
          Aguardando: 2,
          Concluído: 3,
          Cancelado: 4,
          Estornado: 5,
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

    const todayEntradas = state.transactions
      .filter(
        (t) => t.type === 'entrada' && isSameCalendarDay(t.date, today)
      )
      .reduce((acc, t) => acc + t.amount, 0);

    const todayEstornos = state.transactions
      .filter(
        (t) =>
          t.type === 'saida' &&
          t.category === 'Estorno' &&
          isSameCalendarDay(t.date, today)
      )
      .reduce((acc, t) => acc + t.amount, 0);

    const todayRevenue = Math.max(0, todayEntradas - todayEstornos);

    const inYardCount = state.orders.filter(
      (o) =>
        o.status !== 'Concluído' &&
        o.status !== 'Estornado' &&
        o.status !== 'Cancelado'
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
        'border-border bg-background/70 text-muted-foreground',
    },
    Lavando: {
      label: 'Lavando',
      icon: Droplets,
      classes:
        'border-primary/35 bg-primary/12 text-sky-800 dark:text-primary',
    },
    Pronto: {
      label: 'Pronto',
      icon: Sparkles,
      classes:
        'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent',
    },
    Concluído: {
      label: 'Concluído',
      icon: CheckCircle2,
      classes:
        'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    },
    Cancelado: {
      label: 'Cancelado',
      icon: XCircle,
      classes:
        'border-slate-500/35 bg-slate-500/12 text-slate-700 dark:text-slate-300',
    },
    Estornado: {
      label: 'Estornado',
      icon: RotateCcw,
      classes:
        'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    },
  };

  return (
    <div className="space-y-5">
      {/* Admin Messages for Logged-in Employee */}
      {unreadAdminMessages.length > 0 && (
        <section
          aria-label="Mensagens do Administrador"
          className="grid grid-cols-1 gap-3 md:grid-cols-2"
        >
          {unreadAdminMessages.map((msg) => {
            const msgTime = new Date(msg.createdAt).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={msg.id}
                className="luxury-card rounded-2xl border-primary/45 bg-primary/10 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-0.5 text-xs font-bold text-white dark:text-slate-950">
                    <Megaphone className="h-3.5 w-3.5" />
                    <span>Mensagem do Administrador</span>
                  </span>
                  <span className="font-kpi text-xs font-semibold text-sky-800 dark:text-primary">
                    {msgTime}
                  </span>
                </div>

                <p className="mt-2.5 text-sm font-bold leading-relaxed text-foreground">
                  {msg.text}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-primary/20 pt-2.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Enviado por: <strong className="text-foreground">{msg.senderName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => markStaffMessageRead(msg.id)}
                    className="btn-electric inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs"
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
              <BellRing className="h-4 w-4 text-amber-600 dark:text-accent" />
              <h2 className="font-display text-sm font-bold text-foreground">
                Seus Alertas de Serviço ({myPendingAlerts.length})
              </h2>
            </div>
            <span className="text-[11px] font-medium text-muted-foreground">
              Sob sua responsabilidade
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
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
                  className={`luxury-card rounded-2xl p-4 transition-colors ${
                    isWaiting
                      ? 'border-accent/40 bg-accent/10'
                      : 'border-primary/40 bg-primary/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-bold ${
                        isWaiting
                          ? 'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent'
                          : 'border-primary/35 bg-primary/15 text-sky-800 dark:text-primary'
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
                      className={`font-kpi inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${
                        isWaiting
                          ? 'bg-accent/20 text-amber-900 dark:text-accent'
                          : 'bg-primary/20 text-sky-900 dark:text-primary'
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

                  <p className="mt-2.5 text-sm font-semibold leading-snug text-foreground">
                    {isWaiting
                      ? `O veículo ${modelName} (${plateFmt}) está sob sua responsabilidade aguardando início da lavagem.`
                      : `O veículo ${modelName} (${plateFmt}) está sob sua responsabilidade aguardando conclusão/recebimento.`}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    Serviço: <strong className="text-foreground">{order.serviceType}</strong>
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {isWaiting && (
                      <button
                        type="button"
                        onClick={() => advanceOrderStatus(order.id, 'Lavando')}
                        className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-bold text-slate-950 transition-all hover:brightness-110 active:scale-[0.99]"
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
                          className="btn-electric flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>Marcar como Pronto</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setOrderToComplete(order)}
                            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/12 px-3.5 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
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
                          className="btn-luxury-primary flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Concluir e Receber</span>
                        </button>
                      ) : (
                        <div className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-background/70 px-3 text-xs font-bold text-foreground">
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
        className="luxury-card rounded-2xl p-4 sm:p-5"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-foreground">
            Buscar ou cadastrar por PLACA
          </h2>
          <span className="text-xs text-muted-foreground">
            Mercosul ou antiga
          </span>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              maxLength={8}
              value={plateInput}
              onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
              placeholder="Ex: ABC1D23"
              aria-label="Digite a placa do carro"
              className="luxury-input font-kpi min-h-[52px] w-full rounded-xl pr-4 pl-11 text-lg font-bold uppercase tracking-wider placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal"
            />
          </div>

          <button
            type="submit"
            className="btn-electric flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm"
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
          <div className="mt-3 space-y-2 border-t border-border pt-3">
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
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3.5 py-2 text-left transition-colors hover:border-primary/50 hover:bg-primary/10"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-kpi text-sm font-bold text-foreground">
                          {formatPlateDisplay(veh.plate)}
                        </span>
                        <span className="text-muted-foreground">·</span>
                        <span className="truncate text-sm font-medium text-foreground/90">
                          {veh.model}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {owner?.name || 'Cliente'} · {veh.color}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-sky-700 dark:text-primary">
                      Ver / Lavar →
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-primary/45 bg-primary/10 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    Placa{' '}
                    <span className="font-kpi font-bold">
                      {formatPlateDisplay(normalizedQuery)}
                    </span>{' '}
                    não encontrada
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Cadastre cliente, carro e serviço em 3 passos rápidos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRegisterPlate(normalizedQuery);
                    setPlateInput('');
                  }}
                  className="btn-electric min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs"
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
          isAdmin ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-2'
        }`}
      >
        {/* Faturamento do dia - visible only to Admin */}
        {isAdmin && (
          <div className="luxury-card col-span-2 rounded-2xl p-4 md:col-span-1 md:order-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Faturamento do dia
              </span>
              <Wallet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tracking-tight text-foreground">
              {formatCurrencyBRL(stats.todayRevenue)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Entradas confirmadas hoje
            </p>
          </div>
        )}

        <div
          className={`luxury-card rounded-2xl p-4 ${
            isAdmin ? 'md:order-1' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Carros lavados hoje
            </span>
            <CheckCircle2 className="h-5 w-5 text-sky-600 dark:text-primary" />
          </div>
          <p className="font-kpi mt-1.5 text-3xl font-bold text-foreground">
            {stats.washedTodayCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Finalizados e pagos
          </p>
        </div>

        <div className="luxury-card rounded-2xl p-4 md:order-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Carros no pátio
            </span>
            <Car className="h-5 w-5 text-amber-600 dark:text-accent" />
          </div>
          <p className="font-kpi mt-1.5 text-3xl font-bold text-foreground">
            {stats.inYardCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Em andamento agora
          </p>
        </div>
      </section>

      {/* Queue List Section */}
      <section aria-label="Carros do dia" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-foreground">
            Movimento de hoje
          </h2>
          <button
            type="button"
            onClick={() => setRegisterPlate('')}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-bold text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10"
          >
            <Plus className="h-4 w-4 text-sky-600 dark:text-primary" />
            <span>Novo Carro</span>
          </button>
        </div>

        {/* Filter bar */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              'Todos',
              'Aguardando',
              'Lavando',
              'Pronto',
              'Concluído',
              'Cancelado',
              'Estornado',
            ] as QueueFilter[]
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
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors ${
                  active
                    ? 'border-primary bg-primary text-white dark:text-slate-950'
                    : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        {/* Orders list */}
        {filteredOrders.length === 0 ? (
          <div className="luxury-card rounded-2xl border-dashed p-8 text-center">
            <Car className="mx-auto h-9 w-9 text-muted-foreground" />
            <p className="mt-2 font-display text-base font-bold text-foreground">
              Nenhum carro nessa fila
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Busque uma placa acima ou cadastre o próximo cliente.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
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
                  className="luxury-card luxury-card-hover flex flex-col justify-between gap-3 rounded-2xl p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedExistingPlate(order.plate)}
                        className="min-w-0 flex-1 text-left transition-opacity hover:opacity-80"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-kpi rounded-lg border border-border bg-background/75 px-2.5 py-1 text-sm font-bold tracking-wide text-foreground">
                            {formatPlateDisplay(order.plate)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-bold ${st.classes}`}
                          >
                            <StatusIcon className="h-3.5 w-3.5" />
                            <span>{st.label}</span>
                          </span>
                        </div>
                        <h3 className="mt-2 truncate font-display text-base font-bold text-foreground">
                          {vehicle?.model || 'Veículo'}
                        </h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {customer?.name || 'Cliente'}
                          {vehicle?.color ? ` · ${vehicle.color}` : ''} · Chegou às {timeStr}
                        </p>
                      </button>

                      <div className="shrink-0 text-right">
                        <p className="font-kpi text-lg font-bold text-foreground">
                          {formatCurrencyBRL(order.price)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/50 px-3 py-2">
                      <p className="min-w-0 flex-1 break-words text-xs font-medium leading-relaxed text-sky-700 dark:text-primary">
                        {order.serviceType}
                      </p>
                      {order.status !== 'Concluído' &&
                        order.status !== 'Estornado' &&
                        order.status !== 'Cancelado' && (
                          <button
                            type="button"
                            onClick={() => setOrderToAddService(order)}
                            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-primary/35 bg-primary/10 px-2.5 text-[11px] font-bold text-sky-800 transition-colors hover:bg-primary/20 dark:text-primary"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Mais serviços</span>
                          </button>
                        )}
                    </div>

                    {order.notes && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Obs: {order.notes}
                      </p>
                    )}

                    {/* Staff assignment row */}
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <UserCheck className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>Responsável:</span>
                      </div>

                      {order.status === 'Concluído' ||
                      order.status === 'Estornado' ||
                      order.status === 'Cancelado' ? (
                        <span className="text-xs font-semibold text-foreground">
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
                          className="luxury-input min-h-[44px] rounded-lg px-2.5 text-xs font-semibold"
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

                    {order.status === 'Cancelado' && (
                      <div className="mt-2 rounded-lg border border-border bg-background/70 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                        <span className="font-bold text-foreground">Cancelado</span>
                        {order.canceledByName
                          ? ` por ${order.canceledByName.split(' ')[0]}`
                          : ''}
                        {order.cancelReason
                          ? `: ${order.cancelReason}`
                          : ' (cliente desistiu)'}
                      </div>
                    )}

                    {order.status === 'Estornado' && order.refundReason && (
                      <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-800 dark:text-rose-200">
                        <span className="font-bold">Estornado</span>
                        {order.refundedByName
                          ? ` por ${order.refundedByName.split(' ')[0]}`
                          : ''}
                        {`: ${order.refundReason}`}
                      </div>
                    )}

                    {/* Admin-only discreet audit trail */}
                    {isAdmin && (order.createdByName || order.completedByName) && (
                      <p className="mt-2 text-[11px] text-muted-foreground/80">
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
                  {order.status !== 'Concluído' &&
                  order.status !== 'Estornado' &&
                  order.status !== 'Cancelado' ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {order.status === 'Aguardando' && (
                        <button
                          type="button"
                          onClick={() => advanceOrderStatus(order.id, 'Lavando')}
                          className="btn-electric flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm"
                        >
                          <Droplets className="h-4 w-4" />
                          <span>Iniciar Lavagem</span>
                        </button>
                      )}

                      {order.status === 'Lavando' && (
                        <button
                          type="button"
                          onClick={() => advanceOrderStatus(order.id, 'Pronto')}
                          className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-sm font-bold text-slate-950 transition-all hover:brightness-110"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>Marcar Pronto</span>
                        </button>
                      )}

                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => setOrderToComplete(order)}
                          className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-bold transition-all ${
                            order.status === 'Pronto'
                              ? 'btn-luxury-primary flex-1'
                              : 'border border-emerald-500/45 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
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
                          <div className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Pronto · Aguardando caixa</span>
                          </div>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => setOrderToCancel(order)}
                        title="Cancelar atendimento (cliente desistiu)"
                        className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>Cancelar</span>
                      </button>
                    </div>
                  ) : (
                    isAdmin &&
                    order.status === 'Concluído' && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setOrderToRefund(order)}
                          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Estornar Lavagem</span>
                        </button>
                      </div>
                    )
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

      <RefundOrderSheet
        order={orderToRefund}
        onClose={() => setOrderToRefund(null)}
      />

      <AddOrderServicesSheet
        order={
          orderToAddService
            ? state.orders.find((o) => o.id === orderToAddService.id) ||
              orderToAddService
            : null
        }
        onClose={() => setOrderToAddService(null)}
      />

      <CancelOrderSheet
        order={
          orderToCancel
            ? state.orders.find((o) => o.id === orderToCancel.id) ||
              orderToCancel
            : null
        }
        onClose={() => setOrderToCancel(null)}
      />
    </div>
  );
}
