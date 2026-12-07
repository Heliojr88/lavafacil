import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCheck,
  Clock,
  Droplets,
  MessageSquarePlus,
  Send,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatPlateDisplay } from '../data/fipeCatalog';
import { WashOrder, WashStatus } from '../types/lavafacil';

interface AdminAlertsSheetProps {
  open: boolean;
  onClose: () => void;
}

type GroupMode = 'atraso' | 'funcionario';

function formatBottleNeckElapsed(fromIso: string, nowMs: number): string {
  const originMs = new Date(fromIso).getTime();
  const totalSeconds = Math.max(0, Math.floor((nowMs - originMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (totalSeconds < 60) {
    return `${secs}s`;
  }
  if (hours === 0) {
    return `${mins} min`;
  }
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

function getPendingStageMeta(status: WashStatus): {
  label: string;
  timerPrefix: string;
  toneClasses: string;
} {
  if (status === 'Aguardando') {
    return {
      label: 'Não iniciou a lavagem',
      timerPrefix: 'sem iniciar',
      toneClasses:
        'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200',
    };
  }
  if (status === 'Lavando') {
    return {
      label: 'Não marcou como pronto',
      timerPrefix: 'em lavagem',
      toneClasses:
        'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200',
    };
  }
  return {
    label: 'Não concluiu/recebeu',
    timerPrefix: 'aguardando recebimento',
    toneClasses:
      'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200',
  };
}

export function AdminAlertsSheet({ open, onClose }: AdminAlertsSheetProps) {
  const { state, isAdmin, sendStaffMessage } = useLavaFacil();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [staffFilter, setStaffFilter] = useState<string>('todos');
  const [groupMode, setGroupMode] = useState<GroupMode>('atraso');

  // Message composer state
  const [recipientId, setRecipientId] = useState<string>('');
  const [messageText, setMessageText] = useState<string>('');
  const messageInputRef = useRef<HTMLTextAreaElement | null>(null);
  const composerRef = useRef<HTMLFormElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setStaffFilter('todos');
      const firstActiveStaff =
        state.staff.find((s) => s.accessEnabled && s.status === 'Ativo') ||
        state.staff[0];
      setRecipientId(firstActiveStaff?.id || '');
      setMessageText('');
    }
    wasOpenRef.current = open;
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const openOrders = useMemo(() => {
    return state.orders
      .filter((o) => o.status !== 'Concluído')
      .sort((a, b) => {
        const aAnchor =
          a.status === 'Aguardando'
            ? a.createdAt
            : a.statusChangedAt || a.createdAt;
        const bAnchor =
          b.status === 'Aguardando'
            ? b.createdAt
            : b.statusChangedAt || b.createdAt;
        return new Date(aAnchor).getTime() - new Date(bAnchor).getTime();
      });
  }, [state.orders]);

  const resolveOwnerName = (staffId?: string): string => {
    if (!staffId) return 'Sem responsável';
    if (staffId === state.adminProfile.id) {
      return `${state.adminProfile.name.split(' ')[0]} (Admin)`;
    }
    return (
      state.staff.find((s) => s.id === staffId)?.name || 'Funcionário'
    );
  };

  // Unique owners present in open orders for quick filtering
  const ownerFilterOptions = useMemo(() => {
    const map = new Map<string, { id: string; label: string; count: number }>();
    for (const o of openOrders) {
      const key = o.staffId || 'sem-responsavel';
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          id: key,
          label:
            key === 'sem-responsavel'
              ? 'Sem responsável'
              : resolveOwnerName(o.staffId),
          count: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [openOrders, state.staff, state.adminProfile]);

  const filteredOrders = useMemo(() => {
    if (staffFilter === 'todos') return openOrders;
    if (staffFilter === 'sem-responsavel') {
      return openOrders.filter((o) => !o.staffId);
    }
    return openOrders.filter((o) => o.staffId === staffFilter);
  }, [openOrders, staffFilter]);

  const groupedOrders = useMemo(() => {
    const groups = new Map<string, { ownerId: string; ownerName: string; items: WashOrder[] }>();
    for (const o of filteredOrders) {
      const key = o.staffId || 'sem-responsavel';
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(o);
      } else {
        groups.set(key, {
          ownerId: key,
          ownerName:
            key === 'sem-responsavel'
              ? 'Sem responsável atribuído'
              : resolveOwnerName(o.staffId),
          items: [o],
        });
      }
    }
    return Array.from(groups.values());
  }, [filteredOrders, state.staff, state.adminProfile]);

  const waitingCount = openOrders.filter((o) => o.status === 'Aguardando').length;
  const washingCount = openOrders.filter((o) => o.status === 'Lavando').length;
  const readyCount = openOrders.filter((o) => o.status === 'Pronto').length;

  const handleQuickRemind = (order: WashOrder) => {
    const staffMatch = state.staff.find((s) => s.id === order.staffId);
    const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
    const plateFmt = formatPlateDisplay(order.plate);
    const modelShort = vehicle?.model.split(' ').slice(0, 2).join(' ') || 'veículo';

    if (staffMatch) {
      setRecipientId(staffMatch.id);
      const firstName = staffMatch.name.split(' ')[0];
      const stageAction =
        order.status === 'Aguardando'
          ? 'iniciar a lavagem'
          : order.status === 'Lavando'
            ? 'finalizar e marcar como pronto'
            : 'concluir a entrega';
      setMessageText(
        `${firstName}, prioridade no ${modelShort} (${plateFmt}) — favor ${stageAction} assim que possível.`
      );
    }
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      messageInputRef.current?.focus();
    }, 200);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || !messageText.trim()) return;
    sendStaffMessage(recipientId, messageText);
    setMessageText('');
  };

  if (!isAdmin) return null;

  const renderOrderAuditCard = (order: WashOrder, showOwnerChip: boolean) => {
    const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
    const plateFmt = formatPlateDisplay(order.plate);
    const modelName = vehicle?.model || 'Veículo';
    const stageMeta = getPendingStageMeta(order.status);
    const anchorIso =
      order.status === 'Aguardando'
        ? order.createdAt
        : order.statusChangedAt || order.createdAt;
    const elapsed = formatBottleNeckElapsed(anchorIso, nowMs);
    const isStaffMember = state.staff.some((s) => s.id === order.staffId);

    return (
      <div
        key={order.id}
        className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-num rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                {plateFmt}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${stageMeta.toneClasses}`}
              >
                {order.status === 'Aguardando' ? (
                  <AlertTriangle className="h-3 w-3" />
                ) : order.status === 'Lavando' ? (
                  <Droplets className="h-3 w-3" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span>{stageMeta.label}</span>
              </span>
            </div>

            <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
              {modelName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {order.serviceType}
            </p>
          </div>

          <div className="shrink-0 text-right">
            <span className="font-mono-num inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
              <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                Há {elapsed} {stageMeta.timerPrefix}
              </span>
            </span>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          {showOwnerChip ? (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <UserCheck className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>{resolveOwnerName(order.staffId)}</span>
            </div>
          ) : (
            <span className="text-[11px] font-medium text-slate-400">
              Etapa: {order.status}
            </span>
          )}

          {isStaffMember && (
            <button
              type="button"
              onClick={() => handleQuickRemind(order)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 text-xs font-bold text-sky-800 transition-colors hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Cobrar / Enviar recado</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Painel de Alertas e Gargalos"
      subtitle={`${openOrders.length} serviço(s) em aberto na equipe agora`}
    >
      <div className="space-y-5">
        {/* Bottleneck summary strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-center dark:border-amber-900/60 dark:bg-amber-950/30">
            <p className="font-mono-num text-xl font-extrabold text-amber-800 dark:text-amber-300">
              {waitingCount}
            </p>
            <p className="text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80">
              Sem iniciar
            </p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 text-center dark:border-sky-900/60 dark:bg-sky-950/30">
            <p className="font-mono-num text-xl font-extrabold text-sky-800 dark:text-sky-300">
              {washingCount}
            </p>
            <p className="text-[11px] font-semibold text-sky-900/80 dark:text-sky-200/80">
              Em lavagem
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
            <p className="font-mono-num text-xl font-extrabold text-rose-800 dark:text-rose-300">
              {readyCount}
            </p>
            <p className="text-[11px] font-semibold text-rose-900/80 dark:text-rose-200/80">
              Sem receber
            </p>
          </div>
        </div>

        {/* Group Mode + Employee Filter */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <BellRing className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>Serviços pendentes da equipe</span>
            </span>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setGroupMode('atraso')}
                className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                  groupMode === 'atraso'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Mais atrasados
              </button>
              <button
                type="button"
                onClick={() => setGroupMode('funcionario')}
                className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                  groupMode === 'funcionario'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Por funcionário
              </button>
            </div>
          </div>

          {ownerFilterOptions.length > 0 && (
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setStaffFilter('todos')}
                className={`min-h-[34px] shrink-0 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                  staffFilter === 'todos'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Todos ({openOrders.length})
              </button>
              {ownerFilterOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStaffFilter(opt.id)}
                  className={`min-h-[34px] shrink-0 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                    staffFilter === opt.id
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {opt.label.split(' ')[0]} ({opt.count})
                </button>
              ))}
            </div>
          )}

          {/* Open alerts list */}
          {filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-800/40">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Nenhum serviço pendente no momento!
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Todos os atendimentos já foram finalizados e recebidos.
              </p>
            </div>
          ) : groupMode === 'atraso' ? (
            <div className="space-y-2.5">
              {filteredOrders.map((order) => renderOrderAuditCard(order, true))}
            </div>
          ) : (
            <div className="space-y-4">
              {groupedOrders.map((group) => (
                <div key={group.ownerId} className="space-y-2">
                  <div className="flex items-center justify-between rounded-lg bg-slate-100 px-3 py-1.5 dark:bg-slate-800">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Users className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                      <span>{group.ownerName}</span>
                    </span>
                    <span className="font-mono-num text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {group.items.length} em aberto
                    </span>
                  </div>
                  <div className="space-y-2">
                    {group.items.map((order) =>
                      renderOrderAuditCard(order, false)
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Send Message to Employee Section */}
        <form
          ref={composerRef}
          onSubmit={handleSend}
          className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-900 dark:bg-sky-950/25"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Send className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>Enviar mensagem para o funcionário</span>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Funcionário destinatário
            </label>
            <select
              value={recipientId}
              onChange={(e) => setRecipientId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {state.staff.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Recado rápido
            </label>
            <textarea
              ref={messageInputRef}
              rows={2}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Ex.: João, prioridade no HB20 placa ABC1D23 que o cliente já está chegando!"
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={!recipientId || !messageText.trim()}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950"
          >
            <Send className="h-4 w-4" />
            <span>Enviar Mensagem</span>
          </button>
        </form>

        {/* Recent Sent Messages History */}
        {(state.staffMessages || []).length > 0 && (
          <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Mensagens enviadas recentemente
            </h3>
            <div className="space-y-2">
              {(state.staffMessages || []).slice(0, 5).map((msg) => {
                const rec = state.staff.find((s) => s.id === msg.recipientId);
                const sentTime = new Date(msg.createdAt).toLocaleTimeString(
                  'pt-BR',
                  { hour: '2-digit', minute: '2-digit' }
                );
                return (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        Para: {rec?.name || 'Funcionário'} · {sentTime}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          msg.readAt || msg.lida
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                        }`}
                      >
                        {msg.readAt || msg.lida ? (
                          <>
                            <CheckCheck className="h-3 w-3" />
                            <span>Lida</span>
                          </>
                        ) : (
                          <span>Não lida</span>
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      {msg.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
