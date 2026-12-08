import React, { useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  Search,
  Sparkles,
  Wallet,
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

  const receivedTodayTotal = useMemo(
    () =>
      state.transactions
        .filter(
          (t) =>
            t.type === 'entrada' &&
            isSameCalendarDay(t.date, new Date())
        )
        .reduce((sum, t) => sum + t.amount, 0),
    [state.transactions]
  );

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
            'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
          icon: Sparkles,
        };
      case 'Lavando':
        return {
          label: 'Lavando',
          classes:
            'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
          icon: Droplets,
        };
      case 'Aguardando':
        return {
          label: 'Aguardando',
          classes:
            'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
          icon: Clock,
        };
      default:
        return {
          label: 'Concluído',
          classes:
            'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
          icon: CheckCircle2,
        };
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl dark:text-white">
            Frente de Caixa · {state.shopSettings.name}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Confira os atendimentos prontos, autorize pagamentos e acompanhe as entradas do dia.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300">
          <CreditCard className="h-3.5 w-3.5" />
          <span>{isPro ? 'Plano Pro · Taxas Ativas' : 'Plano Pátio Organizado'}</span>
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 dark:border-emerald-900/60 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Prontos para receber
            </span>
            <Sparkles className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-mono-num mt-1.5 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {readyOrders.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Aguardando autorização de pagamento
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Lavagens concluídas hoje
            </span>
            <Car className="h-4.5 w-4.5 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white">
            {completedTodayOrders.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {inProgressOrders.length} em atendimento no pátio
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Recebido hoje (Entradas)
            </span>
            <Wallet className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-mono-num mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white">
            {formatCurrencyBRL(receivedTodayTotal)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Pix, dinheiro e cartões confirmados
          </p>
        </div>
      </div>

      {/* Filter Tabs + Plate/Name Search (read-only lookup, no creation) */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-800/70">
          <button
            type="button"
            onClick={() => setFilter('Pronto')}
            className={`min-h-[42px] rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'Pronto'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Prontos ({readyOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('EmAtendimento')}
            className={`min-h-[42px] rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'EmAtendimento'
                ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            No Pátio ({inProgressOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('ConcluidoHoje')}
            className={`min-h-[42px] rounded-lg px-2 text-xs font-bold transition-colors sm:text-sm ${
              filter === 'ConcluidoHoje'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Pagos Hoje ({completedTodayOrders.length})
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar atendimento por placa, veículo ou cliente..."
            className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      </div>

      {/* Orders Grid */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {filter === 'Pronto'
              ? 'Nenhum veículo pronto aguardando pagamento no momento.'
              : filter === 'EmAtendimento'
              ? 'Nenhum veículo em lavagem ou aguardando no pátio.'
              : 'Nenhum pagamento concluído hoje até o momento.'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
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
                className="flex flex-col justify-between gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono-num inline-flex items-center rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 text-sm font-extrabold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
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
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {vehicle?.model || 'Veículo cadastrado'}
                      {vehicle?.color ? ` · ${vehicle.color}` : ''}
                    </h3>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Cliente: {customer?.name || 'Cliente'}
                      {customer?.phone ? ` · ${customer.phone}` : ''}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {order.serviceType}
                      </span>
                      <span className="font-mono-num text-base font-extrabold text-slate-900 dark:text-white">
                        {formatCurrencyBRL(order.price)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {isCompleted
                        ? `Recebido via ${order.paymentMethod || 'Caixa'} às ${timeLabel}`
                        : `Entrada no pátio às ${timeLabel}`}
                    </p>
                    {order.notes && (
                      <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        Obs: {order.notes}
                      </p>
                    )}
                  </div>
                </div>

                {!isCompleted ? (
                  <button
                    type="button"
                    onClick={() => setOrderToComplete(order)}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-700 active:scale-[0.99] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <CreditCard className="h-4.5 w-4.5" />
                    <span>Autorizar / Receber Pagamento</span>
                  </button>
                ) : (
                  <div className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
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
