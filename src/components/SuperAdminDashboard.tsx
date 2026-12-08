import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Crown,
  DollarSign,
  Droplets,
  History,
  KeyRound,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  Moon,
  Phone,
  RotateCcw,
  Save,
  Search,
  ShieldBan,
  ShieldCheck,
  Sun,
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { EmpresaPlan, EmpresaRecord, EmpresaStatus } from '../types/lavafacil';
import {
  PLAN_LIST,
  getEmpresaPlanNumericPrice,
  getEmpresaPlanPrice,
  getEmpresaPlanTitle,
  isProPlan,
  normalizeEmpresaPlan,
} from '../utils/plans';
import { usernameToFirebaseEmail } from '../lib/firebase';
import { BottomSheet } from './BottomSheet';

type StatusFilter = 'todos' | EmpresaStatus | 'vencendo';

interface DueStatusInfo {
  state: 'none' | 'overdue' | 'soon' | 'ok';
  diffDays: number | null;
  badgeText: string;
}

function formatCurrencyBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatDatePtBr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateTimePtBr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDueDatePtBr(ymd?: string): string {
  if (!ymd) return 'Não definido';
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getDueStatus(ymd?: string): DueStatusInfo {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return { state: 'none', diffDays: null, badgeText: 'Sem vencimento' };
  }
  const [y, m, d] = ymd.split('-').map(Number);
  const dueMidnight = new Date(y, m - 1, d);
  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffDays = Math.round(
    (dueMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      state: 'overdue',
      diffDays,
      badgeText:
        overdueDays === 1 ? 'Vencido há 1 dia' : `Vencido há ${overdueDays} dias`,
    };
  }
  if (diffDays === 0) {
    return { state: 'soon', diffDays, badgeText: 'Vence hoje' };
  }
  if (diffDays <= 5) {
    return {
      state: 'soon',
      diffDays,
      badgeText: diffDays === 1 ? 'Vence amanhã' : `Vence em ${diffDays} dias`,
    };
  }
  return {
    state: 'ok',
    diffDays,
    badgeText: `Em dia (${diffDays}d)`,
  };
}

function buildSmartWhatsappUrl(
  phone: string,
  empresa: EmpresaRecord,
  dueInfo: DueStatusInfo
): string {
  const digits = phone.replace(/\D/g, '');
  const full = digits.startsWith('55') ? digits : `55${digits}`;
  const firstName = empresa.nomeDono.trim().split(' ')[0] || 'parceiro';
  const planTitle = getEmpresaPlanTitle(empresa.plano);
  const planPrice = getEmpresaPlanPrice(empresa.plano);
  const dueFormatted = formatDueDatePtBr(empresa.dueDate);

  let text = '';
  if (empresa.status === 'aguardando_aprovacao') {
    text = `Olá ${firstName}! Seja bem-vindo(a) ao LavaFácil! Recebemos o cadastro do "${empresa.nomeFantasia}" no plano ${planTitle} (${planPrice}). Para liberar o acesso imediato ao seu painel, envie o comprovante da primeira mensalidade por aqui que ativamos na hora!`;
  } else if (empresa.status === 'bloqueado') {
    text = `Olá ${firstName}! Aqui é do suporte LavaFácil. O acesso do "${empresa.nomeFantasia}" encontra-se temporariamente suspenso por pendência na mensalidade do plano ${planTitle} (${planPrice}). Responda esta mensagem ou envie o comprovante para reativarmos seu sistema agora mesmo.`;
  } else if (dueInfo.state === 'overdue') {
    text = `Olá ${firstName}, tudo bem? Passando para lembrar que a mensalidade do "${empresa.nomeFantasia}" (${planTitle} · ${planPrice}) venceu em ${dueFormatted}. Envie o comprovante por aqui para renovarmos por +30 dias e manter seu sistema operando sem interrupções!`;
  } else if (dueInfo.state === 'soon') {
    const quando =
      dueInfo.diffDays === 0
        ? 'hoje'
        : dueInfo.diffDays === 1
        ? 'amanhã'
        : `em ${dueInfo.diffDays} dias`;
    text = `Olá ${firstName}, tudo bem? A mensalidade do "${empresa.nomeFantasia}" (${planTitle} · ${planPrice}) vence ${quando} (${dueFormatted}). Se quiser a chave Pix para renovar por +30 dias com antecedência, é só responder aqui!`;
  } else {
    text = `Olá ${firstName}! Aqui é da equipe LavaFácil. Tudo certo com a operação do "${empresa.nomeFantasia}"? Qualquer dúvida ou suporte que precisar, estamos à disposição por aqui!`;
  }

  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export function SuperAdminDashboard() {
  const {
    empresas,
    platformUsuarios,
    platformAnnouncement,
    currentUser,
    cloudStatus,
    theme,
    toggleTheme,
    approveEmpresa,
    blockEmpresa,
    reactivateEmpresa,
    updateEmpresaPlan,
    updateEmpresaBilling,
    renewEmpresa30Days,
    updateEmpresaDetails,
    sendOwnerPasswordReset,
    savePlatformAnnouncement,
    logout,
  } = useLavaFacil();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dueDateDraft, setDueDateDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');

  // Modal de Aviso Global
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [annAtivoDraft, setAnnAtivoDraft] = useState(false);
  const [annMsgDraft, setAnnMsgDraft] = useState('');
  const [annTipoDraft, setAnnTipoDraft] = useState<'info' | 'warning'>('info');
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  // Modal de Detalhes e Suporte da Empresa
  const [supportEmpresaId, setSupportEmpresaId] = useState<string | null>(null);
  const [detailNomeFantasia, setDetailNomeFantasia] = useState('');
  const [detailCnpj, setDetailCnpj] = useState('');
  const [detailNomeDono, setDetailNomeDono] = useState('');
  const [detailEmail, setDetailEmail] = useState('');
  const [detailTelefone, setDetailTelefone] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetEmailDraft, setResetEmailDraft] = useState('');

  const usersByEmpresa = useMemo(() => {
    const map = new Map<string, typeof platformUsuarios>();
    for (const u of platformUsuarios) {
      if (u.perfil === 'super_admin') continue;
      const list = map.get(u.empresaId) || [];
      list.push(u);
      map.set(u.empresaId, list);
    }
    return map;
  }, [platformUsuarios]);

  const summary = useMemo(() => {
    const total = empresas.length;
    const activeList = empresas.filter((e) => e.status === 'ativo');
    const ativos = activeList.length;
    const aguardando = empresas.filter(
      (e) => e.status === 'aguardando_aprovacao'
    ).length;
    const bloqueados = empresas.filter((e) => e.status === 'bloqueado').length;
    const mrr = activeList.reduce(
      (acc, emp) => acc + getEmpresaPlanNumericPrice(emp.plano),
      0
    );
    const vencendoOuVencidos = activeList.filter((emp) => {
      const due = getDueStatus(emp.dueDate);
      return due.state === 'overdue' || due.state === 'soon';
    }).length;

    return { total, ativos, aguardando, bloqueados, mrr, vencendoOuVencidos };
  }, [empresas]);

  const filteredEmpresas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return empresas
      .filter((emp) => {
        if (statusFilter === 'vencendo') {
          if (emp.status !== 'ativo') return false;
          const due = getDueStatus(emp.dueDate);
          if (due.state !== 'overdue' && due.state !== 'soon') return false;
        } else if (statusFilter !== 'todos' && emp.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          emp.nomeFantasia.toLowerCase().includes(q) ||
          emp.nomeDono.toLowerCase().includes(q) ||
          emp.cnpj.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.telefone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (
          a.status === 'aguardando_aprovacao' &&
          b.status !== 'aguardando_aprovacao'
        ) {
          return -1;
        }
        if (
          b.status === 'aguardando_aprovacao' &&
          a.status !== 'aguardando_aprovacao'
        ) {
          return 1;
        }
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      });
  }, [empresas, statusFilter, searchTerm]);

  const supportEmpresa = useMemo(
    () => empresas.find((e) => e.id === supportEmpresaId) || null,
    [empresas, supportEmpresaId]
  );

  const supportEmpresaUsers = useMemo(() => {
    if (!supportEmpresa) return [];
    return usersByEmpresa.get(supportEmpresa.id) || [];
  }, [supportEmpresa, usersByEmpresa]);

  const supportOwnerUser = useMemo(() => {
    if (!supportEmpresa) return null;
    return (
      supportEmpresaUsers.find((u) => u.id === supportEmpresa.ownerUid) ||
      supportEmpresaUsers.find((u) => u.perfil === 'admin') ||
      null
    );
  }, [supportEmpresa, supportEmpresaUsers]);

  const openEditBilling = (emp: EmpresaRecord) => {
    if (editingId === emp.id) {
      setEditingId(null);
      return;
    }
    setEditingId(emp.id);
    setDueDateDraft(emp.dueDate || '');
    setNotesDraft(emp.internalNotes || '');
  };

  const handleSaveBilling = async (empId: string) => {
    setBusyId(empId);
    try {
      await updateEmpresaBilling(empId, {
        dueDate: dueDateDraft,
        internalNotes: notesDraft,
      });
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleAction = async (
    empId: string,
    fn: (id: string) => Promise<void>
  ) => {
    setBusyId(empId);
    try {
      await fn(empId);
    } finally {
      setBusyId(null);
    }
  };

  const openAnnouncementModal = () => {
    setAnnAtivoDraft(platformAnnouncement?.ativo ?? true);
    setAnnMsgDraft(platformAnnouncement?.mensagem || '');
    setAnnTipoDraft(platformAnnouncement?.tipo || 'info');
    setAnnouncementModalOpen(true);
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnnouncement(true);
    try {
      await savePlatformAnnouncement({
        ativo: annAtivoDraft,
        mensagem: annMsgDraft,
        tipo: annTipoDraft,
      });
      setAnnouncementModalOpen(false);
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const openSupportModal = (emp: EmpresaRecord) => {
    setSupportEmpresaId(emp.id);
    setDetailNomeFantasia(emp.nomeFantasia);
    setDetailCnpj(emp.cnpj || '');
    setDetailNomeDono(emp.nomeDono);
    setDetailEmail(emp.email);
    setDetailTelefone(emp.telefone);

    const empUsers = usersByEmpresa.get(emp.id) || [];
    const owner =
      empUsers.find((u) => u.id === emp.ownerUid) ||
      empUsers.find((u) => u.perfil === 'admin');
    const authEmail = owner?.usuario
      ? usernameToFirebaseEmail(owner.usuario)
      : usernameToFirebaseEmail(emp.email);
    setResetEmailDraft(authEmail);
  };

  const handleSaveEmpresaDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportEmpresa) return;
    setSavingDetails(true);
    try {
      await updateEmpresaDetails(supportEmpresa.id, {
        nomeFantasia: detailNomeFantasia,
        cnpj: detailCnpj,
        nomeDono: detailNomeDono,
        email: detailEmail,
        telefone: detailTelefone,
      });
    } finally {
      setSavingDetails(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!supportEmpresa) return;
    setSendingReset(true);
    try {
      await sendOwnerPasswordReset(supportEmpresa.id, resetEmailDraft);
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 w-full border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950">
              <Droplets className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0 leading-tight">
              <span className="block truncate font-display text-base font-extrabold tracking-tight text-slate-900 sm:text-lg dark:text-white">
                LavaFácil SaaS
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    cloudStatus === 'connected'
                      ? 'bg-emerald-500'
                      : cloudStatus === 'connecting'
                      ? 'bg-sky-500 animate-pulse'
                      : 'bg-amber-500'
                  }`}
                />
                <span>
                  {cloudStatus === 'connected'
                    ? 'Nuvem Conectada'
                    : cloudStatus === 'connecting'
                    ? 'Conectando...'
                    : 'Modo Local/Offline'}
                </span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={openAnnouncementModal}
              className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                platformAnnouncement?.ativo
                  ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Megaphone className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span className="hidden sm:inline">Aviso Global</span>
              {platformAnnouncement?.ativo && (
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'light'
                  ? 'Mudar para modo escuro'
                  : 'Mudar para modo claro'
              }
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                void logout();
              }}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        {/* Platform Title */}
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
              Painel do Super Administrador
            </p>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Gestão de Lava-Jatos Assinantes
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Logado como {currentUser?.name || 'Super Admin'} · Visão administrativa da plataforma
          </p>
        </div>

        {/* Aviso Global da Plataforma (Barra discreta) */}
        <section
          aria-label="Aviso global da plataforma"
          className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                platformAnnouncement?.ativo
                  ? platformAnnouncement.tipo === 'warning'
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              <Megaphone className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Aviso Global da Plataforma
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    platformAnnouncement?.ativo
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {platformAnnouncement?.ativo
                    ? 'Visível aos assinantes ativos'
                    : 'Desativado'}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {platformAnnouncement?.ativo && platformAnnouncement.mensagem
                  ? platformAnnouncement.mensagem
                  : 'Publique um comunicado curto no topo do painel dos lava-jatos ativos.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {platformAnnouncement?.ativo && (
              <button
                type="button"
                onClick={() => {
                  void savePlatformAnnouncement({
                    ativo: false,
                    mensagem: platformAnnouncement.mensagem,
                    tipo: platformAnnouncement.tipo,
                  });
                }}
                className="min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Desativar
              </button>
            )}
            <button
              type="button"
              onClick={openAnnouncementModal}
              className="min-h-[36px] rounded-xl bg-sky-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
            >
              {platformAnnouncement?.ativo ? 'Editar comunicado' : 'Criar aviso'}
            </button>
          </div>
        </section>

        {/* Top Summary KPI Grid (incluindo MRR e Vencendo/Vencidos) */}
        <section
          aria-label="Resumo financeiro e de empresas cadastradas"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"
        >
          <div className="rounded-2xl border border-sky-200 bg-white p-4 dark:border-sky-900/60 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-700 dark:text-sky-400">
              <span>Faturamento (MRR)</span>
              <DollarSign className="h-4 w-4" />
            </div>
            <p className="font-mono-num mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl dark:text-white">
              {formatCurrencyBrl(summary.mrr)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {summary.ativos} {summary.ativos === 1 ? 'assinatura ativa' : 'assinaturas ativas'}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) =>
                prev === 'vencendo' ? 'todos' : 'vencendo'
              )
            }
            className={`rounded-2xl border p-4 text-left transition-colors ${
              statusFilter === 'vencendo'
                ? 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/30 dark:border-rose-500 dark:bg-rose-950/50'
                : summary.vencendoOuVencidos > 0
                ? 'border-rose-300 bg-rose-50/70 hover:bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30 dark:hover:bg-rose-950/50'
                : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-rose-700 dark:text-rose-300">
              <span>Vencendo / Vencidos</span>
              <AlertTriangle className="h-4 w-4" />
            </div>
            <p className="font-mono-num mt-2 text-2xl font-extrabold text-rose-700 dark:text-rose-300">
              {summary.vencendoOuVencidos}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Clique para filtrar (≤ 5 dias)
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'ativo' ? 'todos' : 'ativo'))
            }
            className={`rounded-2xl border p-4 text-left transition-colors ${
              statusFilter === 'ativo'
                ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/40'
                : 'border-emerald-200 bg-white hover:bg-slate-50 dark:border-emerald-900/60 dark:bg-slate-900 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <span>Ativos</span>
              <ShieldCheck className="h-4 w-4" />
            </div>
            <p className="font-mono-num mt-2 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
              {summary.ativos}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Operando normalmente
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) =>
                prev === 'aguardando_aprovacao'
                  ? 'todos'
                  : 'aguardando_aprovacao'
              )
            }
            className={`rounded-2xl border p-4 text-left transition-colors ${
              statusFilter === 'aguardando_aprovacao'
                ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/30 dark:border-amber-500 dark:bg-amber-950/50'
                : summary.aguardando > 0
                ? 'border-amber-300 bg-amber-50/70 hover:bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 dark:hover:bg-amber-950/50'
                : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-300">
              <span>Aguardando</span>
              <Clock className="h-4 w-4" />
            </div>
            <p className="font-mono-num mt-2 text-2xl font-extrabold text-amber-700 dark:text-amber-300">
              {summary.aguardando}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Aprovação pendente
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) =>
                prev === 'bloqueado' ? 'todos' : 'bloqueado'
              )
            }
            className={`rounded-2xl border p-4 text-left transition-colors ${
              statusFilter === 'bloqueado'
                ? 'border-rose-500 bg-rose-50/60 ring-2 ring-rose-500/30 dark:border-rose-600 dark:bg-rose-950/40'
                : 'border-rose-200 bg-white hover:bg-slate-50 dark:border-rose-900/60 dark:bg-slate-900 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-rose-700 dark:text-rose-400">
              <span>Bloqueados</span>
              <ShieldBan className="h-4 w-4" />
            </div>
            <p className="font-mono-num mt-2 text-2xl font-extrabold text-rose-700 dark:text-rose-400">
              {summary.bloqueados}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Acesso suspenso
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('todos')}
            className={`rounded-2xl border p-4 text-left transition-colors ${
              statusFilter === 'todos'
                ? 'border-sky-500 bg-white ring-2 ring-sky-500/20 dark:border-sky-500 dark:bg-slate-900'
                : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>Total Cadastrados</span>
              <Building2 className="h-4 w-4 text-slate-400" />
            </div>
            <p className="font-mono-num mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
              {summary.total}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Mostrar todos
            </p>
          </button>
        </section>

        {/* Search & Status Filter Controls */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar lava-jato por nome, dono, CNPJ ou e-mail..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:focus:border-sky-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'vencendo', label: 'Vencendo / Vencidos' },
                { id: 'aguardando_aprovacao', label: 'Aguardando' },
                { id: 'ativo', label: 'Ativos' },
                { id: 'bloqueado', label: 'Bloqueados' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-bold transition-colors ${
                  statusFilter === tab.id
                    ? tab.id === 'vencendo'
                      ? 'bg-rose-600 text-white dark:bg-rose-500 dark:text-white'
                      : 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {/* Empresas List */}
        {filteredEmpresas.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <Building2 className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              Nenhuma empresa encontrada neste filtro
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Altere o filtro acima ou aguarde novos cadastros de lava-jatos.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredEmpresas.map((emp) => {
              const isPending = emp.status === 'aguardando_aprovacao';
              const isActive = emp.status === 'ativo';
              const isBlocked = emp.status === 'bloqueado';
              const isBusy = busyId === emp.id;
              const isEditing = editingId === emp.id;
              const normalizedPlano = normalizeEmpresaPlan(emp.plano);
              const empIsPro = isProPlan(emp.plano);
              const dueInfo = getDueStatus(emp.dueDate);
              const empUsers = usersByEmpresa.get(emp.id) || [];
              const activeUsersCount = empUsers.filter((u) => u.ativo).length;

              return (
                <article
                  key={emp.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-5 transition-colors dark:bg-slate-900 ${
                    isPending
                      ? 'border-amber-300 dark:border-amber-800'
                      : dueInfo.state === 'overdue' && isActive
                      ? 'border-rose-300 dark:border-rose-900'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-lg font-extrabold text-slate-900 dark:text-white">
                          {emp.nomeFantasia}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              empIsPro
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                            }`}
                          >
                            {empIsPro && (
                              <Crown className="h-3 w-3 text-amber-500" />
                            )}
                            <span>
                              {getEmpresaPlanTitle(emp.plano)} ·{' '}
                              {getEmpresaPlanPrice(emp.plano)}
                            </span>
                          </span>
                          <span>
                            · Cadastro em {formatDatePtBr(emp.createdAt)}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : isPending
                            ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {isActive
                          ? 'Ativo'
                          : isPending
                          ? 'Aguardando Aprovação'
                          : 'Bloqueado'}
                      </span>
                    </div>

                    {/* Details */}
                    <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3.5 text-xs text-slate-600 sm:grid-cols-2 dark:border-slate-800 dark:text-slate-300">
                      <div className="flex items-center gap-2">
                        <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate font-medium">
                          {emp.nomeDono}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="font-mono-num truncate">
                          CNPJ: {emp.cnpj || 'Não informado'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{emp.telefone}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{emp.email}</span>
                      </div>
                      <div className="flex items-center gap-2 sm:col-span-2">
                        <Users className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {activeUsersCount === 1
                            ? '1 usuário ativo'
                            : `${activeUsersCount} usuários ativos`}
                          {empUsers.length > activeUsersCount
                            ? ` (${empUsers.length} cadastrados)`
                            : ''}
                        </span>
                      </div>

                      {/* Destaque de Vencimento + Botão Renovar +30 dias */}
                      <div
                        className={`sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                          dueInfo.state === 'overdue'
                            ? 'border-rose-300 bg-rose-50/90 text-rose-800 dark:border-rose-900/80 dark:bg-rose-950/40 dark:text-rose-200'
                            : dueInfo.state === 'soon'
                            ? 'border-amber-300 bg-amber-50/90 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                            : dueInfo.state === 'ok'
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                            : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold">
                                Vencimento: {formatDueDatePtBr(emp.dueDate)}
                              </span>
                              {dueInfo.state === 'overdue' && (
                                <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                  Vencido
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] opacity-85">
                              {dueInfo.badgeText}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            void handleAction(emp.id, renewEmpresa30Days);
                          }}
                          className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          <span>Renovar +30 dias</span>
                        </button>
                      </div>

                      {emp.internalNotes && (
                        <p className="sm:col-span-2 text-xs text-slate-500 dark:text-slate-400">
                          Obs: {emp.internalNotes}
                        </p>
                      )}
                    </div>

                    {/* Alterar Plano em Tempo Real */}
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        <span>Alterar Plano</span>
                        <span className="font-normal text-slate-400 dark:text-slate-500">
                          Atualiza em tempo real
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {PLAN_LIST.map((planOpt) => {
                          const selected = normalizedPlano === planOpt.id;
                          return (
                            <button
                              key={planOpt.id}
                              type="button"
                              disabled={isBusy || selected}
                              onClick={() => {
                                void (async () => {
                                  setBusyId(emp.id);
                                  try {
                                    await updateEmpresaPlan(
                                      emp.id,
                                      planOpt.id as EmpresaPlan
                                    );
                                  } finally {
                                    setBusyId(null);
                                  }
                                })();
                              }}
                              className={`flex min-h-[36px] items-center justify-center gap-1 rounded-lg border px-2 text-xs font-bold transition-colors disabled:cursor-default ${
                                selected
                                  ? planOpt.id === 'gestao_total'
                                    ? 'border-amber-500 bg-amber-500 text-slate-950'
                                    : 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                              }`}
                            >
                              {planOpt.id === 'gestao_total' && (
                                <Crown className="h-3 w-3 shrink-0" />
                              )}
                              <span className="truncate">{planOpt.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Inline Billing/Notes Editor */}
                    {isEditing && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Vencimento da mensalidade
                          </label>
                          <input
                            type="date"
                            value={dueDateDraft}
                            onChange={(e) => setDueDateDraft(e.target.value)}
                            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Observação interna
                          </label>
                          <input
                            type="text"
                            value={notesDraft}
                            onChange={(e) => setNotesDraft(e.target.value)}
                            placeholder="Ex: Pagou Pix em 08/12"
                            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[36px] rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              void handleSaveBilling(emp.id);
                            }}
                            className="min-h-[36px] rounded-lg bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950"
                          >
                            Salvar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Bar */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                    {isPending && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          void handleAction(emp.id, approveEmpresa);
                        }}
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Aprovar e Ativar</span>
                      </button>
                    )}

                    {isActive && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          void handleAction(emp.id, blockEmpresa);
                        }}
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        <ShieldBan className="h-4 w-4" />
                        <span>Desativar / Bloquear</span>
                      </button>
                    )}

                    {isBlocked && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          void handleAction(emp.id, reactivateEmpresa);
                        }}
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Reativar</span>
                      </button>
                    )}

                    {isPending && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          void handleAction(emp.id, blockEmpresa);
                        }}
                        className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900/70 dark:bg-slate-900 dark:text-rose-300"
                      >
                        <ShieldBan className="h-4 w-4" />
                        <span>Bloquear</span>
                      </button>
                    )}

                    {emp.telefone && (
                      <a
                        href={buildSmartWhatsappUrl(emp.telefone, emp, dueInfo)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition-colors hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-emerald-300"
                      >
                        <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span>WhatsApp</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditBilling(emp)}
                      className="flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {isEditing ? 'Fechar' : 'Vencimento / Obs'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openSupportModal(emp)}
                      className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3 text-xs font-bold text-sky-800 transition-colors hover:bg-sky-100 dark:border-sky-900/70 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-950/70"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>Detalhes e Suporte</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Modal: Aviso Global da Plataforma */}
      <BottomSheet
        open={announcementModalOpen}
        onClose={() => setAnnouncementModalOpen(false)}
        title="Aviso Global da Plataforma"
        subtitle="Comunicado exibido no topo do painel dos lava-jatos ativos"
      >
        <form onSubmit={handleSaveAnnouncement} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Exibir aviso aos assinantes
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Quando ativado, aparece como banner no topo de todos os lava-jatos ativos.
              </p>
            </div>
            <input
              type="checkbox"
              checked={annAtivoDraft}
              onChange={(e) => setAnnAtivoDraft(e.target.checked)}
              aria-label="Ativar aviso global"
              className="h-5 w-5 accent-sky-600"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tipo do comunicado
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAnnTipoDraft('info')}
                className={`min-h-[42px] rounded-xl border text-xs font-bold transition-colors ${
                  annTipoDraft === 'info'
                    ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                Informativo (Azul)
              </button>
              <button
                type="button"
                onClick={() => setAnnTipoDraft('warning')}
                className={`min-h-[42px] rounded-xl border text-xs font-bold transition-colors ${
                  annTipoDraft === 'warning'
                    ? 'border-amber-500 bg-amber-500 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                Atenção / Manutenção (Âmbar)
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mensagem do comunicado (máx. 400 caracteres)
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={annMsgDraft}
              onChange={(e) => setAnnMsgDraft(e.target.value)}
              placeholder="Ex: Novidade no LavaFácil: já está disponível o perfil Caixa para controle de recebimentos!"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <p className="mt-1 text-right text-[11px] text-slate-400">
              {annMsgDraft.length}/400
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAnnouncementModalOpen(false)}
              className="min-h-[42px] rounded-xl px-4 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingAnnouncement}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950"
            >
              <Save className="h-4 w-4" />
              <span>
                {savingAnnouncement ? 'Salvando...' : 'Salvar Aviso Global'}
              </span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal: Detalhes e Suporte da Empresa */}
      <BottomSheet
        open={Boolean(supportEmpresa)}
        onClose={() => setSupportEmpresaId(null)}
        title={supportEmpresa?.nomeFantasia || 'Detalhes e Suporte'}
        subtitle={
          supportEmpresa
            ? `${getEmpresaPlanTitle(supportEmpresa.plano)} · ${supportEmpresaUsers.length} usuário(s) na empresa`
            : undefined
        }
      >
        {supportEmpresa && (
          <div className="space-y-5">
            {/* Seção 1: Login do Dono/Admin e Redefinição de Senha */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                <KeyRound className="h-4 w-4" />
                <span>Acesso do Dono / Suporte de Senha</span>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Usuário de login (Dono/Admin)
                  </span>
                  <strong className="font-mono-num text-sm text-slate-900 dark:text-white">
                    {supportOwnerUser?.usuario || 'Não localizado'}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Usuários cadastrados
                  </span>
                  <strong className="text-sm text-slate-900 dark:text-white">
                    {supportEmpresaUsers.filter((u) => u.ativo).length} ativos /{' '}
                    {supportEmpresaUsers.length} total
                  </strong>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  E-mail do Firebase Auth para redefinição de senha
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={resetEmailDraft}
                    onChange={(e) => setResetEmailDraft(e.target.value)}
                    placeholder="usuario@lavafacil.app ou email@cliente.com"
                    className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={sendingReset}
                    onClick={() => {
                      void handleSendPasswordReset();
                    }}
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950"
                  >
                    <Mail className="h-4 w-4" />
                    <span>
                      {sendingReset ? 'Enviando...' : 'Redefinir senha'}
                    </span>
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Dispara o link de redefinição via Firebase Auth (`sendPasswordResetEmail`). Contas criadas com usuário simples utilizam o identificador interno `@lavafacil.app`.
                </p>
              </div>

              {supportEmpresaUsers.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Equipe vinculada à loja:
                  </p>
                  <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                    {supportEmpresaUsers.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            {u.nome}
                          </span>{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            (@{u.usuario})
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            u.ativo
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {u.perfil} · {u.ativo ? 'Ativo' : 'Bloq.'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Seção 2: Atualizar Dados Cadastrais da Loja */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                <Building2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Corrigir Dados Cadastrais da Loja</span>
              </div>

              <form onSubmit={handleSaveEmpresaDetails} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nome do Lava-Jato *
                    </label>
                    <input
                      type="text"
                      required
                      value={detailNomeFantasia}
                      onChange={(e) => setDetailNomeFantasia(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      CNPJ
                    </label>
                    <input
                      type="text"
                      value={detailCnpj}
                      onChange={(e) => setDetailCnpj(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nome do Responsável *
                    </label>
                    <input
                      type="text"
                      required
                      value={detailNomeDono}
                      onChange={(e) => setDetailNomeDono(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Telefone / WhatsApp *
                    </label>
                    <input
                      type="text"
                      required
                      value={detailTelefone}
                      onChange={(e) => setDetailTelefone(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      E-mail de contato *
                    </label>
                    <input
                      type="email"
                      required
                      value={detailEmail}
                      onChange={(e) => setDetailEmail(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingDetails}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {savingDetails ? 'Salvando...' : 'Salvar dados da loja'}
                    </span>
                  </button>
                </div>
              </form>
            </section>

            {/* Seção 3: Histórico de Mensalidades Renovadas */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <History className="h-4 w-4" />
                  <span>Histórico de Mensalidades Renovadas</span>
                </div>
                <button
                  type="button"
                  disabled={busyId === supportEmpresa.id}
                  onClick={() => {
                    void handleAction(supportEmpresa.id, renewEmpresa30Days);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Renovar +30 dias</span>
                </button>
              </div>

              {!supportEmpresa.paymentHistory ||
              supportEmpresa.paymentHistory.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                  Nenhuma renovação registrada ainda. Clique em &ldquo;Renovar +30 dias&rdquo; para registrar o primeiro pagamento.
                </p>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {supportEmpresa.paymentHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {getEmpresaPlanTitle(item.plan)} · +{item.daysAdded}{' '}
                          dias
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Pago em {formatDateTimePtBr(item.paidAt)} · Novo venc.:{' '}
                          {formatDueDatePtBr(item.newDueDate)}
                        </p>
                      </div>
                      <span className="font-mono-num shrink-0 rounded-lg bg-emerald-50 px-2 py-1 font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {formatCurrencyBrl(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
