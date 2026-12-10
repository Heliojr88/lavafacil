import React, { useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  RotateCcw,
  Search,
  Sparkles,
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
import { CompleteWashSheet } from './CompleteWashSheet';

type CaixaFilter = 'Pronto' | 'EmAtendimento' | 'ConcluidoHoje';

function isSameCalendarDay(isoA: string, dateB: Date): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

export function CaixaView() {
  const { state, isPro } = useLavaFacil();

  const [filter, setFilter] = useState<CaixaFilter>('Pronto');
  const [searchTerm, setSearchTerm] = useState('');
  const [orderToComplete, setOrderToComplete] = useState<WashOrder | null>(null);

  const today = new Date();
  const normalizedSearch = normalizePlate(searchTerm);
  const rawLower = searchTerm.trim().toLowerCase();

  const readyOrders = useMemo(
    () =>
      state.orders
        .filter((o) => o.status === 'Pronto')
        .sort(
          (a, b) =>
            new Date(a.statusChangedAt || a.createdAt).getTime() -
            new Date(b.statusChangedAt || b.createdAt).getTime()
        ),
    [state.orders]
  );

  const inProgressOrders = useMemo(
    () =>
      state.orders
        .filter((o) => o.status === 'Lavando' || o.status === 'Aguardando')
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        ),
    [state.orders]
  );

  const completedTodayOrders = useMemo(
    () =>
      state.orders
        .filter(
          (o) =>
            o.status === 'Concluído' &&
            isSameCalendarDay(o.completedAt || o.createdAt, today)
        )
        .sort(
          (a, b) =>
            new Date(b.completedAt || b.createdAt).getTime() -
            new Date(a.completedAt || a.createdAt).getTime()
        ),
    [state.orders] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const receivedTodayTotal = useMemo(() => {
    const todayDate = new Date();
    const entradas = state.transactions
      .filter(
        (t) =>
          t.type === 'entrada' && isSameCalendarDay(t.date, todayDate)
      )
      .reduce((sum, t) => sum + t.amount, 0);
    const estornos = state.transactions
      .filter(
        (t) =>
          t.type === 'saida' &&
          t.category === 'Estorno' &&
          isSameCalendarDay(t.date, todayDate)
      )
      .reduce((sum, t) => sum + t.amount, 0);
    return Math.max(0, entradas - estornos);
  }, [state.transactions]);

  const baseList =
    filter === 'Pronto'
      ? readyOrders
      : filter === 'EmAtendimento'
      ? inProgressOrders
      : completedTodayOrders;

  const filteredOrders = useMemo(() => {
    if (!rawLower) return baseList;
    return baseList.filter((order) => {
      const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
      const customer = state.customers.find((c) => c.id === order.customerId);
      const matchPlate =
        normalizedSearch.length > 0 && order.plate.includes(normalizedSearch);
      const matchModel = vehicle?.model.toLowerCase().includes(rawLower);
      const matchCustomer = customer?.name.toLowerCase().includes(rawLower);
      const matchService = order.serviceType.toLowerCase().includes(rawLower);
      return Boolean(matchPlate || matchModel || matchCustomer || matchService);
    });
  }, [baseList, rawLower, normalizedSearch, state.vehicles, state.customers]);

  const statusBadge = (status: WashStatus) => {
    switch (status) {
      case 'Pronto':
        return {
          label: 'Pronto p/ Receber',
          classes:
            'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
          icon: Sparkles,
        };
      case 'Lavando':
        return {
          label: 'Lavando',
          classes:
            'border-primary/35 bg-primary/12 text-sky-800 dark:text-primary',
          icon: Droplets,
        };
      case 'Aguardando':
        return {
          label: 'Aguardando',
          classes:
            'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent',
          icon: Clock,
        };
      case 'Estornado':
        return {
          label: 'Estornado',
          classes:
            'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
          icon: RotateCcw,
        };
      case 'Cancelado':
        return {
          label: 'Cancelado',
          classes:
            'border-slate-500/35 bg-slate-500/12 text-slate-700 dark:text-slate-300',
          icon: XCircle,
        };
      default:
        return {
          label: 'Concluído',
          classes:
            'border-border bg-background/70 text-muted-foreground',
          icon: CheckCircle2,
        };
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-foreground sm:text-2xl">
            Frente de Caixa · {state.shopSettings.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Confira os atendimentos prontos, autorize pagamentos e acompanhe as entradas do dia.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
            isPro
              ? 'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent'
              : 'border-primary/35 bg-primary/12 text-sky-800 dark:text-primary'
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          <span>{isPro ? 'Plano Pro · Taxas Ativas' : 'Plano Pátio Organizado'}</span>
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="luxury-card rounded-2xl border-emerald-500/35 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Prontos para receber
            </span>
            <Sparkles className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-kpi mt-1.5 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {readyOrders.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Aguardando autorização de pagamento
          </p>
        </div>

        <div className="luxury-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Lavagens concluídas hoje
            </span>
            <Car className="h-4.5 w-4.5 text-sky-600 dark:text-primary" />
          </div>
          <p className="font-kpi mt-1.5 text-2xl font-extrabold text-foreground">
            {completedTodayOrders.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {inProgressOrders.length} em atendimento no pátio
          </p>
        </div>

        <div className="luxury-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Recebido hoje (Entradas)
            </span>
            <Wallet className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-kpi mt-1.5 text-2xl font-extrabold text-foreground">
            {formatCurrencyBRL(receivedTodayTotal)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Pix, dinheiro e cartões confirmados
          </p>
        </div>
      </div>

      {/* Filter Tabs + Plate/Name Search (read-only lookup, no creation) */}
      <div className="luxury-card space-y-3 rounded-2xl p-4">
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-background/65 p-1">
          <button
            type="button"
            onClick={() => setFilter('Pronto')}
            className={`min-h-[44px] whitespace-nowrap rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'Pronto'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-muted-foreground hover:bg-surface hover:text-foreground'
            }`}
          >
            Prontos ({readyOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('EmAtendimento')}
            className={`min-h-[44px] whitespace-nowrap rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'EmAtendimento'
                ? 'bg-primary text-white dark:text-slate-950'
                : 'text-muted-foreground hover:bg-surface hover:text-foreground'
            }`}
          >
            No Pátio ({inProgressOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('ConcluidoHoje')}
            className={`min-h-[44px] whitespace-nowrap rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'ConcluidoHoje'
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-surface hover:text-foreground'
            }`}
          >
            Pagos Hoje ({completedTodayOrders.length})
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar atendimento por placa, veículo ou cliente..."
            className="luxury-input min-h-[46px] w-full rounded-xl pr-4 pl-10 text-sm"
          />
        </div>
      </div>

      {/* Orders Grid */}
      {filteredOrders.length === 0 ? (
        <div className="luxury-card rounded-2xl border-dashed p-8 text-center">
          <p className="text-sm font-bold text-foreground">
            {filter === 'Pronto'
              ? 'Nenhum veículo pronto aguardando pagamento no momento.'
              : filter === 'EmAtendimento'
              ? 'Nenhum veículo em lavagem ou aguardando no pátio.'
              : 'Nenhum pagamento concluído hoje até o momento.'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Assim que o lavador finalizar os serviços no pátio, eles aparecerão aqui para recebimento.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filteredOrders.map((order) => {
            const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
            const customer = state.customers.find(
              (c) => c.id === order.customerId
            );
            const badge = statusBadge(order.status);
            const BadgeIcon = badge.icon;
            const isCompleted = order.status === 'Concluído';
            const isRefunded = order.status === 'Estornado';
            const timeRef = isCompleted
              ? order.completedAt || order.createdAt
              : order.createdAt;
            const timeLabel = new Date(timeRef).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <article
                key={order.id}
                className="luxury-card luxury-card-hover flex flex-col justify-between gap-3.5 rounded-2xl p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-kpi inline-flex items-center rounded-lg border border-border bg-background/75 px-3 py-1 text-sm font-extrabold text-foreground">
                      {formatPlateDisplay(order.plate)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${badge.classes}`}
                    >
                      <BadgeIcon className="h-3.5 w-3.5" />
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-bold text-foreground">
                      {vehicle?.model || 'Veículo cadastrado'}
                      {vehicle?.color ? ` · ${vehicle.color}` : ''}
                    </h3>
                    <p className="text-xs font-medium text-muted-foreground">
                      Cliente: {customer?.name || 'Cliente'}
                      {customer?.phone ? ` · ${customer.phone}` : ''}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-background/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">
                        {order.serviceType}
                      </span>
                      <span className="font-kpi text-base font-extrabold text-foreground">
                        {formatCurrencyBRL(order.price)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {isCompleted
                        ? `Recebido via ${order.paymentMethod || 'Caixa'} às ${timeLabel}`
                        : isRefunded
                        ? 'Atendimento estornado pelo administrador'
                        : `Entrada no pátio às ${timeLabel}`}
                    </p>
                    {order.notes && (
                      <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-accent">
                        Obs: {order.notes}
                      </p>
                    )}
                  </div>
                </div>

                {!isCompleted && !isRefunded ? (
                  <button
                    type="button"
                    onClick={() => setOrderToComplete(order)}
                    className="btn-luxury-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm"
                  >
                    <CreditCard className="h-4.5 w-4.5" />
                    <span>Autorizar / Receber Pagamento</span>
                  </button>
                ) : isRefunded ? (
                  <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 text-xs font-bold text-rose-700 dark:text-rose-300">
                    <RotateCcw className="h-4 w-4" />
                    <span>Estornado</span>
                  </div>
                ) : (
                  <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      Pagamento Confirmado ({order.paymentMethod || 'Pago'})
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <CompleteWashSheet
        order={orderToComplete}
        onClose={() => setOrderToComplete(null)}
      />
    </div>
  );
}
