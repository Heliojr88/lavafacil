import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Car,
  CheckCheck,
  CheckCircle2,
  Clock,
  Droplets,
  ExternalLink,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  formatCurrencyBRL,
  formatPhoneDisplay,
  formatPlateDisplay,
  normalizePlate,
} from '../data/fipeCatalog';
import { StaffMember, WashOrder, WashStatus } from '../types/lavafacil';
import {
  buildWhatsAppSendUrl,
  getActiveYardCountByStaff,
  getOrderedWasherStaff,
  isOperationalWasherMember,
} from '../utils/roles';
import { formatOrderDateTimeBR } from '../utils/orders';
import { PlateQuickRegisterSheet } from './PlateQuickRegisterSheet';
import { ExistingVehicleSheet } from './ExistingVehicleSheet';
import { CompleteWashSheet } from './CompleteWashSheet';
import { RefundOrderSheet } from './RefundOrderSheet';
import { AddOrderServicesSheet } from './AddOrderServicesSheet';
import { CancelOrderSheet } from './CancelOrderSheet';
import {
  EditCustomerVehicleSheet,
  EditCustomerVehicleTarget,
} from './EditCustomerVehicleSheet';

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

function buildWasherWhatsAppMessage(params: {
  washer: StaffMember;
  activeOrdersForWasher: WashOrder[];
  vehicles: { id: string; model: string; color: string }[];
  unassignedCount: number;
  shopName: string;
  senderFirstName: string;
  focusOrder?: WashOrder;
}): string {
  const {
    washer,
    activeOrdersForWasher,
    vehicles,
    unassignedCount,
    shopName,
    senderFirstName,
    focusOrder,
  } = params;
  const washerFirst = washer.name.trim().split(' ')[0] || washer.name;
  const cleanShop = shopName.trim() || 'Lava-Jato';

  if (focusOrder) {
    const veh = vehicles.find((v) => v.id === focusOrder.vehicleId);
    const plateFmt = formatPlateDisplay(focusOrder.plate);
    const modelName = veh?.model || 'Veículo';
    const stageInstruction =
      focusOrder.status === 'Aguardando'
        ? `Este veículo está na fila *Aguardando* para iniciar a lavagem.`
        : focusOrder.status === 'Lavando'
        ? `Este veículo consta *Em lavagem* no pátio. Consegue nos confirmar a previsão ou marcar como *Pronto* quando finalizar?`
        : `Este veículo já está marcado como *Pronto* para liberação ao cliente.`;

    return [
      `Olá, *${washerFirst}*! Aqui é *${senderFirstName}* da recepção (${cleanShop}). \u{1F44B}`,
      ``,
      `\u{1F697} *Veículo:* ${modelName} (${plateFmt})`,
      `\u{1F9FC} *Serviço:* ${focusOrder.serviceType}`,
      `\u{1F4CC} *Status atual:* ${focusOrder.status}`,
      ``,
      stageInstruction,
    ].join('\n');
  }

  if (washer.status !== 'Ativo') {
    return [
      `Olá, *${washerFirst}*! Aqui é *${senderFirstName}* da recepção (${cleanShop}). \u{1F44B}`,
      ``,
      `Vi que seu status consta como *Folga* no sistema hoje. Se estiver disponível ou precisar alinhar algum retorno para o pátio, me avise por aqui! \u{2615}`,
    ].join('\n');
  }

  const waitingOrder = activeOrdersForWasher.find(
    (o) => o.status === 'Aguardando'
  );
  if (waitingOrder) {
    const veh = vehicles.find((v) => v.id === waitingOrder.vehicleId);
    const plateFmt = formatPlateDisplay(waitingOrder.plate);
    return [
      `Olá, *${washerFirst}*! Aqui é *${senderFirstName}* da recepção (${cleanShop}). \u{1F44B}`,
      ``,
      `\u{1F697} Temos o veículo *${veh?.model || 'Veículo'} (${plateFmt})* aguardando você no pátio (${waitingOrder.serviceType}).`,
      `Assim que puder puxar para o box, me dê um retorno ou atualize no sistema! \u{1F4A7}`,
    ].join('\n');
  }

  const washingOrder = activeOrdersForWasher.find(
    (o) => o.status === 'Lavando'
  );
  if (washingOrder) {
    const veh = vehicles.find((v) => v.id === washingOrder.vehicleId);
    const plateFmt = formatPlateDisplay(washingOrder.plate);
    return [
      `Olá, *${washerFirst}*! Aqui é *${senderFirstName}* da recepção (${cleanShop}). \u{1F44B}`,
      ``,
      `\u{1F9FC} Como está o andamento do *${veh?.model || 'Veículo'} (${plateFmt})* no box? Se precisar de apoio ou já estiver finalizando, me avise! \u{2728}`,
    ].join('\n');
  }

  if (unassignedCount > 0) {
    return [
      `Olá, *${washerFirst}*! Aqui é *${senderFirstName}* da recepção (${cleanShop}). \u{1F44B}`,
      ``,
      `\u{1F697} Você consta *Livre* no painel e temos *${unassignedCount} veículo(s) na fila de entrada* aguardando lavador. Já posso direcionar o próximo para você? \u{1F4A7}`,
    ].join('\n');
  }

  return [
    `Olá, *${washerFirst}*! Aqui é *${senderFirstName}* da recepção (${cleanShop}). \u{1F44B}`,
    ``,
    `Passando para alinhar a próxima entrada no pátio. Tudo certo por aí no box? \u{1F697}\u{2728}`,
  ].join('\n');
}

export function HomeDashboard() {
  const {
    state,
    currentUser,
    isAdmin,
    isRecepcionista,
    isFuncionarioOperacional,
    roleCapabilities,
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
  const [editTarget, setEditTarget] =
    useState<EditCustomerVehicleTarget | null>(null);
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(
    null
  );
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      clearInterval(interval);
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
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

  const nowDate = new Date(nowMs);
  const todayKey = `${nowDate.getFullYear()}-${nowDate.getMonth()}-${nowDate.getDate()}`;
  const today = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    return new Date(y, m, d);
  }, [todayKey]);

  // Today's orders + any still active orders from earlier (strictly scoped by role)
  const todayOrders = useMemo(() => {
    return state.orders
      .filter((o) => {
        const isTodayOrActive =
          isSameCalendarDay(o.createdAt, today) ||
          Boolean(o.completedAt && isSameCalendarDay(o.completedAt, today)) ||
          Boolean(o.canceledAt && isSameCalendarDay(o.canceledAt, today)) ||
          Boolean(o.refundedAt && isSameCalendarDay(o.refundedAt, today)) ||
          (o.status !== 'Concluído' &&
            o.status !== 'Estornado' &&
            o.status !== 'Cancelado');
        if (!isTodayOrActive) return false;

        if (isFuncionarioOperacional) {
          return (
            Boolean(currentUser?.id) &&
            o.staffId === currentUser?.id &&
            o.status !== 'Cancelado' &&
            o.status !== 'Estornado'
          );
        }

        if (isRecepcionista) {
          return o.status !== 'Concluído' && o.status !== 'Estornado';
        }

        return true;
      })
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
  }, [
    state.orders,
    today,
    isFuncionarioOperacional,
    isRecepcionista,
    currentUser?.id,
  ]);

  const availableQueueTabs = useMemo<QueueFilter[]>(() => {
    if (isRecepcionista) {
      return ['Todos', 'Aguardando', 'Lavando', 'Pronto', 'Cancelado'];
    }
    if (isFuncionarioOperacional) {
      return ['Todos', 'Aguardando', 'Lavando', 'Pronto', 'Concluído'];
    }
    return [
      'Todos',
      'Aguardando',
      'Lavando',
      'Pronto',
      'Concluído',
      'Cancelado',
      'Estornado',
    ];
  }, [isRecepcionista, isFuncionarioOperacional]);

  const effectiveFilter: QueueFilter = availableQueueTabs.includes(filter)
    ? filter
    : 'Todos';

  const filteredOrders = useMemo(() => {
    if (effectiveFilter === 'Todos') return todayOrders;
    return todayOrders.filter((o) => o.status === effectiveFilter);
  }, [todayOrders, effectiveFilter]);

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

  const myStaffStats = useMemo(() => {
    if (!currentUser?.id) {
      return {
        inYardCount: 0,
        waitingCount: 0,
        washingCount: 0,
        completedTodayCount: 0,
        todayCommission: 0,
        inYardEstimatedCommission: 0,
        defaultCommissionPercent: 0,
      };
    }

    const myOrders = state.orders.filter((o) => o.staffId === currentUser.id);
    const myInYard = myOrders.filter(
      (o) =>
        o.status === 'Aguardando' ||
        o.status === 'Lavando' ||
        o.status === 'Pronto'
    );
    const myCompletedToday = myOrders.filter(
      (o) =>
        o.status === 'Concluído' &&
        isSameCalendarDay(o.completedAt || o.createdAt, today)
    );

    const calcCommission = (ord: WashOrder) =>
      Math.round(ord.price * ((ord.commissionPercent || 0) / 100) * 100) / 100;

    const todayCommission =
      Math.round(
        myCompletedToday.reduce((sum, o) => sum + calcCommission(o), 0) * 100
      ) / 100;

    const inYardEstimatedCommission =
      Math.round(
        myInYard.reduce((sum, o) => sum + calcCommission(o), 0) * 100
      ) / 100;

    const staffMember = state.staff.find((s) => s.id === currentUser.id);

    return {
      inYardCount: myInYard.length,
      waitingCount: myInYard.filter((o) => o.status === 'Aguardando').length,
      washingCount: myInYard.filter((o) => o.status === 'Lavando').length,
      completedTodayCount: myCompletedToday.length,
      todayCommission,
      inYardEstimatedCommission,
      defaultCommissionPercent: staffMember?.defaultCommissionPercent ?? 0,
    };
  }, [state.orders, state.staff, currentUser?.id, today]);

  const activeYardCountByStaff = useMemo(
    () => getActiveYardCountByStaff(state.orders),
    [state.orders]
  );

  const orderedSelectStaff = useMemo(
    () => getOrderedWasherStaff(state.staff, activeYardCountByStaff),
    [state.staff, activeYardCountByStaff]
  );

  const washerStaffList = useMemo(
    () => orderedSelectStaff.filter((m) => isOperationalWasherMember(m)),
    [orderedSelectStaff]
  );

  const receptionMetrics = useMemo(() => {
    const activeYardOrders = state.orders.filter(
      (o) =>
        o.status === 'Aguardando' ||
        o.status === 'Lavando' ||
        o.status === 'Pronto'
    );
    const unassignedOrders = activeYardOrders.filter(
      (o) =>
        (o.status === 'Aguardando' || o.status === 'Lavando') && !o.staffId
    );
    const waitingOrders = activeYardOrders.filter(
      (o) => o.status === 'Aguardando'
    );
    const washingOrders = activeYardOrders.filter(
      (o) => o.status === 'Lavando'
    );
    const readyOrders = activeYardOrders.filter((o) => o.status === 'Pronto');
    const delayedWaitingOrders = waitingOrders.filter(
      (o) => nowMs - new Date(o.createdAt).getTime() >= 15 * 60 * 1000
    );
    const freeWashersCount = washerStaffList.filter(
      (w) => w.status === 'Ativo' && (activeYardCountByStaff[w.id] || 0) === 0
    ).length;

    return {
      unassignedOrders,
      waitingOrders,
      washingOrders,
      readyOrders,
      delayedWaitingOrders,
      freeWashersCount,
    };
  }, [state.orders, washerStaffList, activeYardCountByStaff, nowMs]);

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

  const handleViewOrderInYard = (order: WashOrder) => {
    setRegisterPlate(null);
    setSelectedExistingPlate(null);
    if (availableQueueTabs.includes(order.status)) {
      setFilter(order.status);
    } else {
      setFilter('Todos');
    }
    setHighlightedOrderId(order.id);
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }
    setTimeout(() => {
      const el = document.getElementById(`order-card-${order.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedOrderId((prev) => (prev === order.id ? null : prev));
    }, 3500);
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
            const msgTime = formatOrderDateTimeBR(msg.createdAt);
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
              const plateFmt = formatPlateDisplay(vehicle?.plate || order.plate);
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

      {/* Primary Quick Action Bar: Search or Register by PLACA (Admin & Recepcionista only) */}
      {roleCapabilities.canOpenOrders && (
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
      )}

      {/* Summary KPI Cards (Tailored strictly per role) */}
      {isAdmin ? (
        <section
          aria-label="Resumo do dia"
          className="grid grid-cols-2 gap-3 md:grid-cols-3"
        >
          <div className="luxury-card rounded-2xl p-4 md:order-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Carros lavados hoje
              </span>
              <CheckCircle2 className="h-5 w-5 text-sky-600 dark:text-primary" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tabular-nums text-foreground">
              {stats.washedTodayCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Finalizados e pagos
            </p>
          </div>

          <div className="luxury-card col-span-2 rounded-2xl p-4 md:col-span-1 md:order-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Faturamento do dia
              </span>
              <Wallet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-foreground">
              {formatCurrencyBRL(stats.todayRevenue)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Entradas confirmadas hoje
            </p>
          </div>

          <div className="luxury-card rounded-2xl p-4 md:order-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Carros no pátio
              </span>
              <Car className="h-5 w-5 text-amber-600 dark:text-accent" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tabular-nums text-foreground">
              {stats.inYardCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Em andamento agora
            </p>
          </div>
        </section>
      ) : isRecepcionista ? (
        <section
          aria-label="Resumo operacional da recepção"
          className="grid grid-cols-2 gap-3 md:grid-cols-3"
        >
          <div className="luxury-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Carros no pátio
              </span>
              <Car className="h-5 w-5 text-amber-600 dark:text-accent" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tabular-nums text-foreground">
              {stats.inYardCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Em operação no turno
            </p>
          </div>

          <div className="luxury-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Aguardando / Lavando
              </span>
              <Droplets className="h-5 w-5 text-sky-600 dark:text-primary" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tabular-nums text-foreground">
              {receptionMetrics.waitingOrders.length +
                receptionMetrics.washingOrders.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {receptionMetrics.waitingOrders.length} aguardando ·{' '}
              {receptionMetrics.washingOrders.length} no box
            </p>
          </div>

          <div className="luxury-card col-span-2 rounded-2xl p-4 md:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Prontos p/ caixa
              </span>
              <Sparkles className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tabular-nums text-foreground">
              {receptionMetrics.readyOrders.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Liberados do box para entrega
            </p>
          </div>
        </section>
      ) : (
        <section
          aria-label="Meu resumo do dia"
          className="grid grid-cols-2 gap-3 md:grid-cols-3"
        >
          <div className="luxury-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Meus carros no pátio
              </span>
              <Car className="h-5 w-5 text-amber-600 dark:text-accent" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tabular-nums text-foreground">
              {myStaffStats.inYardCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {myStaffStats.waitingCount} aguardando · {myStaffStats.washingCount}{' '}
              lavando
            </p>
          </div>

          <div className="luxury-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Meus concluídos hoje
              </span>
              <CheckCircle2 className="h-5 w-5 text-sky-600 dark:text-primary" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tabular-nums text-foreground">
              {myStaffStats.completedTodayCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Finalizados por você hoje
            </p>
          </div>

          <div className="luxury-card col-span-2 rounded-2xl p-4 md:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">
                Minha comissão prevista hoje
              </span>
              <Wallet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="font-kpi mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatCurrencyBRL(myStaffStats.todayCommission)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {myStaffStats.inYardEstimatedCommission > 0
                ? `+ ${formatCurrencyBRL(
                    myStaffStats.inYardEstimatedCommission
                  )} em aberto no pátio`
                : myStaffStats.defaultCommissionPercent > 0
                  ? `Sua taxa padrão: ${myStaffStats.defaultCommissionPercent}% por serviço`
                  : 'Diária fixa / comissão 0%'}
            </p>
          </div>
        </section>
      )}

      {/* Central de Recepção: Alertas Operacionais + Ocupação dos Lavadores + WhatsApp */}
      {isRecepcionista && (
        <section
          aria-label="Central de Recepção e Ocupação dos Lavadores"
          className="space-y-4"
        >
          {/* Alertas operacionais do fluxo de entrada */}
          <div className="luxury-card rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="h-4.5 w-4.5 text-amber-600 dark:text-accent" />
                <h2 className="font-display text-base font-bold text-foreground">
                  Alertas Operacionais da Recepção
                </h2>
              </div>
              <span className="text-xs font-medium text-muted-foreground">
                {receptionMetrics.freeWashersCount} lavador(es) livre(s) agora
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => setFilter('Aguardando')}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  receptionMetrics.unassignedOrders.length > 0
                    ? 'border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/15'
                    : 'border-border bg-background/60 hover:border-primary/40'
                }`}
              >
                <p className="font-kpi text-xl font-extrabold tabular-nums text-foreground">
                  {receptionMetrics.unassignedOrders.length}
                </p>
                <p className="text-xs font-semibold text-muted-foreground">
                  Sem lavador
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFilter('Aguardando')}
                className="rounded-xl border border-border bg-background/60 p-3 text-left transition-colors hover:border-primary/40"
              >
                <p className="font-kpi text-xl font-extrabold tabular-nums text-foreground">
                  {receptionMetrics.waitingOrders.length}
                </p>
                <p className="text-xs font-semibold text-muted-foreground">
                  Aguardando
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFilter('Lavando')}
                className="rounded-xl border border-border bg-background/60 p-3 text-left transition-colors hover:border-primary/40"
              >
                <p className="font-kpi text-xl font-extrabold tabular-nums text-sky-700 dark:text-primary">
                  {receptionMetrics.washingOrders.length}
                </p>
                <p className="text-xs font-semibold text-muted-foreground">
                  Lavando
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFilter('Pronto')}
                className="rounded-xl border border-border bg-background/60 p-3 text-left transition-colors hover:border-primary/40"
              >
                <p className="font-kpi text-xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {receptionMetrics.readyOrders.length}
                </p>
                <p className="text-xs font-semibold text-muted-foreground">
                  Prontos p/ caixa
                </p>
              </button>
            </div>

            {(receptionMetrics.unassignedOrders.length > 0 ||
              receptionMetrics.delayedWaitingOrders.length > 0) && (
              <div className="mt-3 divide-y divide-border rounded-xl border border-border bg-background/50">
                {receptionMetrics.unassignedOrders.slice(0, 4).map((ord) => {
                  const veh = state.vehicles.find((v) => v.id === ord.vehicleId);
                  return (
                    <div
                      key={`unassigned-${ord.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1.5 font-bold text-amber-800 dark:text-accent">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span className="font-kpi">
                            {formatPlateDisplay(ord.plate)}
                          </span>
                        </span>
                        <span className="mx-1.5 text-muted-foreground">·</span>
                        <span className="font-semibold text-foreground">
                          {veh?.model || 'Veículo'}
                        </span>
                        <span className="mx-1.5 text-muted-foreground">·</span>
                        <span className="text-muted-foreground">
                          Aguardando direcionamento ({formatElapsedTimer(ord.createdAt, nowMs)})
                        </span>
                      </div>

                      <select
                        aria-label={`Direcionar lavador para ${formatPlateDisplay(ord.plate)}`}
                        value={ord.staffId || ''}
                        onChange={(e) => {
                          const id = e.target.value;
                          const m = state.staff.find((s) => s.id === id);
                          assignOrderStaff(
                            ord.id,
                            id,
                            m?.defaultCommissionPercent ?? 0
                          );
                        }}
                        className="luxury-input min-h-[36px] rounded-lg px-2.5 text-xs font-semibold"
                      >
                        <option value="">Direcionar lavador...</option>
                        {orderedSelectStaff.map((m) => {
                          const cnt = activeYardCountByStaff[m.id] || 0;
                          return (
                            <option key={m.id} value={m.id}>
                              {m.name} (
                              {m.status === 'Folga'
                                ? 'Folga'
                                : `${m.role} · ${cnt === 0 ? 'Livre' : `${cnt} no pátio`}`}
                              )
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}

                {receptionMetrics.delayedWaitingOrders
                  .filter(
                    (ord) =>
                      !receptionMetrics.unassignedOrders.some(
                        (u) => u.id === ord.id
                      )
                  )
                  .slice(0, 3)
                  .map((ord) => {
                    const veh = state.vehicles.find(
                      (v) => v.id === ord.vehicleId
                    );
                    const assignedWasher = state.staff.find(
                      (s) => s.id === ord.staffId
                    );
                    const senderFirst =
                      currentUser?.name.trim().split(' ')[0] || 'Recepção';
                    const quickUrl = assignedWasher
                      ? buildWhatsAppSendUrl(
                          assignedWasher.phone,
                          buildWasherWhatsAppMessage({
                            washer: assignedWasher,
                            activeOrdersForWasher: [ord],
                            vehicles: state.vehicles,
                            unassignedCount:
                              receptionMetrics.unassignedOrders.length,
                            shopName: state.shopSettings.name,
                            senderFirstName: senderFirst,
                            focusOrder: ord,
                          })
                        )
                      : null;

                    return (
                      <div
                        key={`delayed-${ord.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-kpi font-bold text-foreground">
                            {formatPlateDisplay(ord.plate)}
                          </span>
                          <span className="mx-1.5 text-muted-foreground">·</span>
                          <span className="font-semibold text-foreground">
                            {veh?.model || 'Veículo'}
                          </span>
                          <span className="mx-1.5 text-muted-foreground">·</span>
                          <span className="font-medium text-amber-800 dark:text-accent">
                            Em espera há {formatElapsedTimer(ord.createdAt, nowMs)}
                            {assignedWasher ? ` com ${assignedWasher.name}` : ''}
                          </span>
                        </div>

                        {quickUrl && (
                          <a
                            href={quickUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Cobrar via WhatsApp</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Ocupação dos lavadores e contato rápido via WhatsApp */}
          <div className="luxury-card rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-sky-600 dark:text-primary" />
                <h2 className="font-display text-base font-bold text-foreground">
                  Ocupação dos Lavadores & WhatsApp
                </h2>
              </div>
              <span className="text-xs text-muted-foreground">
                Disponibilidade em tempo real para direcionar a fila
              </span>
            </div>

            {washerStaffList.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                Nenhum lavador ou polidor cadastrado na equipe ainda.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {washerStaffList.map((washer) => {
                  const washerActiveOrders = state.orders.filter(
                    (o) =>
                      o.staffId === washer.id &&
                      (o.status === 'Aguardando' || o.status === 'Lavando')
                  );
                  const activeCount = washerActiveOrders.length;
                  const isFolga = washer.status !== 'Ativo';
                  const isFree = !isFolga && activeCount === 0;
                  const senderFirst =
                    currentUser?.name.trim().split(' ')[0] || 'Recepção';
                  const whatsappUrl = buildWhatsAppSendUrl(
                    washer.phone,
                    buildWasherWhatsAppMessage({
                      washer,
                      activeOrdersForWasher: washerActiveOrders,
                      vehicles: state.vehicles,
                      unassignedCount: receptionMetrics.unassignedOrders.length,
                      shopName: state.shopSettings.name,
                      senderFirstName: senderFirst,
                    })
                  );

                  return (
                    <div
                      key={washer.id}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-background/60 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">
                            {washer.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {washer.role} ·{' '}
                            <span className="font-kpi">
                              {formatPhoneDisplay(washer.phone) || 'Sem telefone'}
                            </span>
                          </p>
                        </div>

                        <span
                          className={`font-kpi shrink-0 text-xs font-bold tabular-nums ${
                            isFolga
                              ? 'text-muted-foreground'
                              : isFree
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-sky-700 dark:text-primary'
                          }`}
                        >
                          {isFolga
                            ? 'Folga'
                            : isFree
                            ? 'Livre (0)'
                            : `${activeCount} no pátio`}
                        </span>
                      </div>

                      {washerActiveOrders.length > 0 ? (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {washerActiveOrders
                            .map(
                              (o) =>
                                `${formatPlateDisplay(o.plate)} (${o.status})`
                            )
                            .join(' · ')}
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          {isFolga
                            ? 'Fora de escala no turno atual'
                            : 'Disponível para próximo veículo'}
                        </p>
                      )}

                      <div className="border-t border-border pt-2">
                        {whatsappUrl ? (
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Chamar {washer.name.split(' ')[0]} no WhatsApp</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title="Cadastre um telefone válido na equipe para enviar WhatsApp"
                            className="inline-flex min-h-[38px] w-full cursor-not-allowed items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-muted-foreground opacity-60"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Telefone não cadastrado</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Queue List Section */}
      <section aria-label="Carros do dia" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-foreground">
            {isFuncionarioOperacional
              ? 'Meus veículos no turno'
              : 'Movimento de hoje'}
          </h2>
          {roleCapabilities.canOpenOrders && (
            <button
              type="button"
              onClick={() => setRegisterPlate('')}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-bold text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10"
            >
              <Plus className="h-4 w-4 text-sky-600 dark:text-primary" />
              <span>Novo Carro</span>
            </button>
          )}
        </div>

        {/* Filter bar */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {availableQueueTabs.map((tab) => {
            const active = effectiveFilter === tab;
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
              {isFuncionarioOperacional
                ? 'Nenhum veículo atribuído a você nessa fila'
                : 'Nenhum carro nessa fila'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {isFuncionarioOperacional
                ? 'Assim que a recepção ou o administrador direcionar um carro para você, ele aparecerá aqui.'
                : 'Busque uma placa acima ou cadastre o próximo cliente.'}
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
              const displayPlate = vehicle?.plate || order.plate;
              const st = statusMeta[order.status];
              const StatusIcon = st.icon;
              const timeStr = formatOrderDateTimeBR(order.createdAt);
              const isOpenOrder =
                order.status !== 'Concluído' &&
                order.status !== 'Estornado' &&
                order.status !== 'Cancelado';
              const canAdvanceThisOrder =
                isOpenOrder &&
                (roleCapabilities.canAdvanceAnyOrder ||
                  (roleCapabilities.canAdvanceOwnOrderOnly &&
                    order.staffId === currentUser?.id));
              const staffOrderCommission =
                order.commissionPercent > 0
                  ? Math.round(
                      order.price * (order.commissionPercent / 100) * 100
                    ) / 100
                  : 0;

              return (
                <article
                  key={order.id}
                  id={`order-card-${order.id}`}
                  className={`luxury-card luxury-card-hover flex flex-col justify-between gap-3 rounded-2xl p-4 transition-all ${
                    highlightedOrderId === order.id
                      ? 'ring-2 ring-amber-500/70 shadow-lg'
                      : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      {roleCapabilities.canOpenOrders ? (
                        <button
                          type="button"
                          onClick={() => setSelectedExistingPlate(displayPlate)}
                          className="min-w-0 flex-1 text-left transition-opacity hover:opacity-80"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-kpi rounded-lg border border-border bg-background/75 px-2.5 py-1 text-sm font-bold tracking-wide text-foreground">
                              {formatPlateDisplay(displayPlate)}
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
                            {vehicle?.color ? ` · ${vehicle.color}` : ''} · Chegou em {timeStr}
                          </p>
                        </button>
                      ) : (
                        <div className="min-w-0 flex-1 text-left">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-kpi rounded-lg border border-border bg-background/75 px-2.5 py-1 text-sm font-bold tracking-wide text-foreground">
                              {formatPlateDisplay(displayPlate)}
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
                            {vehicle?.color ? `${vehicle.color} · ` : ''}
                            Chegou em {timeStr}
                          </p>
                        </div>
                      )}

                      <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                        {isAdmin || isRecepcionista ? (
                          <p className="font-kpi text-lg font-bold tabular-nums text-foreground">
                            {formatCurrencyBRL(order.price)}
                          </p>
                        ) : (
                          <p className="font-kpi text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {staffOrderCommission > 0
                              ? `Comissão: ${formatCurrencyBRL(staffOrderCommission)}`
                              : 'Seu Box'}
                          </p>
                        )}
                        {roleCapabilities.canEditCustomerVehicle && vehicle && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditTarget({
                                vehicleId: vehicle.id,
                                customerId: order.customerId,
                                orderId: isOpenOrder ? order.id : undefined,
                              })
                            }
                            title="Editar dados do cliente e veículo"
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-border bg-background/70 px-2 text-[11px] font-bold text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Editar</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/50 px-3 py-2">
                      <p className="min-w-0 flex-1 break-words text-xs font-medium leading-relaxed text-sky-700 dark:text-primary">
                        {order.serviceType}
                      </p>
                      {roleCapabilities.canAddOrderServices && isOpenOrder && (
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

                      {!isOpenOrder || !roleCapabilities.canAssignWasher ? (
                        <span className="text-xs font-semibold text-foreground">
                          {responsibleName || 'Não informado'}
                          {isAdmin && order.paymentMethod
                            ? ` · Pago no ${order.paymentMethod}`
                            : ''}
                        </span>
                      ) : (
                        <select
                          aria-label={`Selecionar lavador para ${formatPlateDisplay(displayPlate)}`}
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
                          {orderedSelectStaff.map((m) => {
                            const loadCount = activeYardCountByStaff[m.id] || 0;
                            const loadLabel =
                              m.status === 'Folga'
                                ? `Folga · ${m.role}`
                                : `${m.role} · ${
                                    loadCount === 0
                                      ? 'Livre'
                                      : `${loadCount} no pátio`
                                  }`;
                            return (
                              <option key={m.id} value={m.id}>
                                {m.name} ({loadLabel})
                              </option>
                            );
                          })}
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
                          ? `Lançado por: ${order.createdByName.split(' ')[0]} em ${timeStr}`
                          : ''}
                        {order.createdByName && order.completedByName ? ' · ' : ''}
                        {order.completedByName && order.completedAt
                          ? `Finalizado por: ${order.completedByName.split(' ')[0]} em ${formatOrderDateTimeBR(
                              order.completedAt
                            )}`
                          : ''}
                      </p>
                    )}
                  </div>

                  {/* Quick action buttons */}
                  {isOpenOrder ? (
                    <div className="space-y-2 pt-1">
                      {isRecepcionista && (
                        <div
                          role="group"
                          aria-label={`Mudar status no pátio para ${formatPlateDisplay(displayPlate)}`}
                          className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-background/60 p-1"
                        >
                          {(['Aguardando', 'Lavando', 'Pronto'] as WashStatus[]).map(
                            (stage) => {
                              const isCurrentStage = order.status === stage;
                              return (
                                <button
                                  key={stage}
                                  type="button"
                                  disabled={isCurrentStage}
                                  onClick={() =>
                                    advanceOrderStatus(order.id, stage)
                                  }
                                  className={`min-h-[36px] rounded-lg px-2 text-xs font-bold whitespace-nowrap transition-colors ${
                                    isCurrentStage
                                      ? 'bg-primary text-white shadow-xs dark:text-slate-950'
                                      : 'text-muted-foreground hover:bg-surface hover:text-foreground'
                                  }`}
                                >
                                  {stage}
                                </button>
                              );
                            }
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {canAdvanceThisOrder && order.status === 'Aguardando' && (
                          <button
                            type="button"
                            onClick={() => advanceOrderStatus(order.id, 'Lavando')}
                            className="btn-electric flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm"
                          >
                            <Droplets className="h-4 w-4" />
                            <span>Iniciar Lavagem</span>
                          </button>
                        )}

                        {canAdvanceThisOrder && order.status === 'Lavando' && (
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

                        {isRecepcionista &&
                          staffMember &&
                          (() => {
                            const senderFirst =
                              currentUser?.name.trim().split(' ')[0] ||
                              'Recepção';
                            const orderWhatsappUrl = buildWhatsAppSendUrl(
                              staffMember.phone,
                              buildWasherWhatsAppMessage({
                                washer: staffMember,
                                activeOrdersForWasher: [order],
                                vehicles: state.vehicles,
                                unassignedCount:
                                  receptionMetrics.unassignedOrders.length,
                                shopName: state.shopSettings.name,
                                senderFirstName: senderFirst,
                                focusOrder: order,
                              })
                            );
                            return orderWhatsappUrl ? (
                              <a
                                href={orderWhatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Enviar WhatsApp para ${staffMember.name}`}
                                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
                              >
                                <MessageCircle className="h-4 w-4" />
                                <span>WhatsApp</span>
                              </a>
                            ) : null;
                          })()}

                        {roleCapabilities.canCancelOpenOrder && (
                          <button
                            type="button"
                            onClick={() => setOrderToCancel(order)}
                            title="Cancelar atendimento (cliente desistiu)"
                            className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>Cancelar</span>
                          </button>
                        )}
                      </div>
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
        onOpenExistingPlate={(p) => setSelectedExistingPlate(p)}
        onOpenAddServices={(ord) => setOrderToAddService(ord)}
        onViewOrderInYard={handleViewOrderInYard}
      />

      <ExistingVehicleSheet
        plateQuery={selectedExistingPlate}
        onClose={() => setSelectedExistingPlate(null)}
        onOpenComplete={openCompleteById}
        onOpenEdit={(target) => setEditTarget(target)}
        onOpenAddServices={(ord) => setOrderToAddService(ord)}
        onViewOrderInYard={handleViewOrderInYard}
      />

      <EditCustomerVehicleSheet
        target={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={(updatedPlate) => {
          if (selectedExistingPlate) {
            setSelectedExistingPlate(updatedPlate);
          }
        }}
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
