import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Database,
  DollarSign,
  Download,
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
  Trash2,
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  AssinaturaGateway,
  AssinaturaMetodo,
  AssinaturaStatusPagamento,
  EmpresaPlan,
  EmpresaRecord,
  EmpresaStatus,
  SuperAdminCompanyProfile,
} from '../types/lavafacil';
import {
  ASSINATURA_GATEWAY_OPTIONS,
  ASSINATURA_METODO_OPTIONS,
  ASSINATURA_STATUS_OPTIONS,
  PLAN_LIST,
  computeRenewedDueDateYmd,
  getAssinaturaGatewayLabel,
  getAssinaturaMetodoLabel,
  getAssinaturaStatusLabel,
  getEmpresaPlanNumericPrice,
  getEmpresaPlanPrice,
  getEmpresaPlanTitle,
  isProPlan,
  normalizeEmpresaPlan,
} from '../utils/plans';
import {
  DEMO_FIREBASE_AUTH_EMAILS,
  isDemoEmpresaId,
} from '../utils/storageCleanup';
import {
  buildPlatformBackupSnapshot,
  ProductionCleanupResult,
} from '../services/firestoreSync';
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

function getDueStatus(
  ymd?: string,
  assinaturaStatus?: AssinaturaStatusPagamento
): DueStatusInfo {
  if (assinaturaStatus === 'isento') {
    return { state: 'ok', diffDays: null, badgeText: 'Isento de cobrança' };
  }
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
  const dueFormatted = formatDueDatePtBr(
    empresa.assinaturaProximoVencimento || empresa.dueDate
  );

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

function getAssinaturaStatusBadgeClasses(
  status?: AssinaturaStatusPagamento
): string {
  switch (status) {
    case 'pago':
      return 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
    case 'atrasado':
      return 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300';
    case 'isento':
      return 'border-primary/35 bg-primary/12 text-sky-800 dark:text-primary';
    default:
      return 'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent';
  }
}

export function SuperAdminDashboard() {
  const {
    empresas,
    platformUsuarios,
    platformAnnouncement,
    superAdminCompany,
    currentUser,
    cloudStatus,
    theme,
    toggleTheme,
    showToast,
    approveEmpresa,
    blockEmpresa,
    reactivateEmpresa,
    updateEmpresaPlan,
    updateEmpresaBilling,
    renewEmpresa30Days,
    updateEmpresaDetails,
    sendOwnerPasswordReset,
    savePlatformAnnouncement,
    saveSuperAdminProfileAndCompany,
    cleanupTestEnvironment,
    firebaseConfigured,
    logout,
  } = useLavaFacil();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Editor inline de cobrança no card
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dueDateDraft, setDueDateDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [subStatusDraft, setSubStatusDraft] =
    useState<AssinaturaStatusPagamento>('pendente');
  const [subMetodoDraft, setSubMetodoDraft] =
    useState<AssinaturaMetodo>('pix');
  const [subGatewayDraft, setSubGatewayDraft] =
    useState<AssinaturaGateway>('manual');
  const [subIdExternoDraft, setSubIdExternoDraft] = useState('');

  // Modal de Aviso Global
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [annAtivoDraft, setAnnAtivoDraft] = useState(false);
  const [annMsgDraft, setAnnMsgDraft] = useState('');
  const [annTipoDraft, setAnnTipoDraft] = useState<'info' | 'warning'>('info');
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  // Modal de Perfil do Super Admin & Dados da Empresa Operadora
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [companyDraft, setCompanyDraft] =
    useState<SuperAdminCompanyProfile>(superAdminCompany);
  const [cnaesTextDraft, setCnaesTextDraft] = useState('');
  const [companyFormError, setCompanyFormError] = useState('');
  const [savingCompany, setSavingCompany] = useState(false);

  // Modal de Detalhes, Assinatura e Suporte da Empresa
  const [supportEmpresaId, setSupportEmpresaId] = useState<string | null>(null);
  const [detailNomeFantasia, setDetailNomeFantasia] = useState('');
  const [detailCnpj, setDetailCnpj] = useState('');
  const [detailNomeDono, setDetailNomeDono] = useState('');
  const [detailEmail, setDetailEmail] = useState('');
  const [detailTelefone, setDetailTelefone] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetEmailDraft, setResetEmailDraft] = useState('');

  // Campos de assinatura/cobrança dentro do modal de detalhes
  const [modalSubStatus, setModalSubStatus] =
    useState<AssinaturaStatusPagamento>('pendente');
  const [modalSubMetodo, setModalSubMetodo] =
    useState<AssinaturaMetodo>('pix');
  const [modalSubGateway, setModalSubGateway] =
    useState<AssinaturaGateway>('manual');
  const [modalSubIdExterno, setModalSubIdExterno] = useState('');
  const [modalDueDate, setModalDueDate] = useState('');
  const [modalNotes, setModalNotes] = useState('');
  const [modalRenewObs, setModalRenewObs] = useState('');

  // Modal de Limpeza / Preparação para Produção
  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
  const [selectedCleanupEmpIds, setSelectedCleanupEmpIds] = useState<string[]>([]);
  const [cleanupRemoveAviso, setCleanupRemoveAviso] = useState(true);
  const [cleanupBackupDownloaded, setCleanupBackupDownloaded] = useState(false);
  const [cleanupConfirmText, setCleanupConfirmText] = useState('');
  const [cleanupRunning, setCleanupRunning] = useState(false);
  const [cleanupResult, setCleanupResult] =
    useState<ProductionCleanupResult | null>(null);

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
      const due = getDueStatus(
        emp.assinaturaProximoVencimento || emp.dueDate,
        emp.assinaturaStatusPagamento
      );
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
          const due = getDueStatus(
            emp.assinaturaProximoVencimento || emp.dueDate,
            emp.assinaturaStatusPagamento
          );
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

  const handleCopyExternalId = async (value: string, key: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      showToast(`ID externo "${value}" copiado!`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      showToast('Não foi possível copiar o ID automaticamente.', 'warning');
    }
  };

  const openEditBilling = (emp: EmpresaRecord) => {
    if (editingId === emp.id) {
      setEditingId(null);
      return;
    }
    setEditingId(emp.id);
    setDueDateDraft(emp.assinaturaProximoVencimento || emp.dueDate || '');
    setNotesDraft(emp.internalNotes || '');
    setSubStatusDraft(emp.assinaturaStatusPagamento || 'pendente');
    setSubMetodoDraft(emp.assinaturaMetodo || 'manual');
    setSubGatewayDraft(emp.assinaturaGateway || 'manual');
    setSubIdExternoDraft(emp.assinaturaIdExterno || '');
  };

  const handleSaveBilling = async (empId: string) => {
    setBusyId(empId);
    try {
      await updateEmpresaBilling(empId, {
        dueDate: dueDateDraft,
        internalNotes: notesDraft,
        assinaturaStatusPagamento: subStatusDraft,
        assinaturaMetodo: subMetodoDraft,
        assinaturaGateway: subGatewayDraft,
        assinaturaIdExterno: subIdExternoDraft,
      });
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPaymentInline = async (empId: string) => {
    setBusyId(empId);
    try {
      await renewEmpresa30Days(empId, {
        assinaturaMetodo: subMetodoDraft,
        assinaturaGateway: subGatewayDraft,
        assinaturaIdExterno: subIdExternoDraft,
        observacao: notesDraft.trim() || undefined,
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

  const openCompanyProfileModal = () => {
    setCompanyDraft(superAdminCompany);
    setCnaesTextDraft((superAdminCompany.cnaesSecundarios || []).join('\n'));
    setCompanyFormError('');
    setCompanyModalOpen(true);
  };

  const handleSaveCompanyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCompany) return;
    setCompanyFormError('');
    setSavingCompany(true);
    try {
      const cnaesList = cnaesTextDraft
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const res = await saveSuperAdminProfileAndCompany({
        ...companyDraft,
        cnaesSecundarios: cnaesList,
      });
      if (!res.ok && res.error) {
        setCompanyFormError(res.error);
        return;
      }
      setCompanyModalOpen(false);
    } finally {
      setSavingCompany(false);
    }
  };

  const openCleanupModal = () => {
    const defaultIds = empresas
      .filter((e) => isDemoEmpresaId(e.id))
      .map((e) => e.id);
    setSelectedCleanupEmpIds(defaultIds);
    setCleanupRemoveAviso(Boolean(platformAnnouncement));
    setCleanupBackupDownloaded(false);
    setCleanupConfirmText('');
    setCleanupResult(null);
    setCleanupModalOpen(true);
  };

  const toggleCleanupEmpresa = (empresaId: string) => {
    setSelectedCleanupEmpIds((prev) =>
      prev.includes(empresaId)
        ? prev.filter((id) => id !== empresaId)
        : [...prev, empresaId]
    );
  };

  const cleanupSelectedUsers = useMemo(() => {
    const selectedSet = new Set(selectedCleanupEmpIds);
    return platformUsuarios.filter(
      (u) => u.perfil !== 'super_admin' && selectedSet.has(u.empresaId)
    );
  }, [platformUsuarios, selectedCleanupEmpIds]);

  const handleDownloadBackupSnapshot = () => {
    const snapshot = buildPlatformBackupSnapshot({
      mode: firebaseConfigured ? 'cloud' : 'local',
      superAdminCompany,
      platformAnnouncement,
      empresas,
      usuarios: platformUsuarios,
    });
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lavafacil-backup-pre-limpeza-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setCleanupBackupDownloaded(true);
    showToast('Backup JSON pré-limpeza baixado com sucesso!');
  };

  const handleExecuteCleanup = async () => {
    if (cleanupRunning) return;
    if (cleanupConfirmText.trim().toUpperCase() !== 'LIMPAR TESTES') {
      showToast('Digite LIMPAR TESTES para confirmar a remoção.', 'warning');
      return;
    }
    setCleanupRunning(true);
    try {
      const res = await cleanupTestEnvironment({
        empresaIds: selectedCleanupEmpIds,
        deleteAvisoGlobal: cleanupRemoveAviso && Boolean(platformAnnouncement),
      });
      setCleanupResult(res);
      setSelectedCleanupEmpIds([]);
      setCleanupConfirmText('');
    } finally {
      setCleanupRunning(false);
    }
  };

  const openSupportModal = (emp: EmpresaRecord) => {
    setSupportEmpresaId(emp.id);
    setDetailNomeFantasia(emp.nomeFantasia);
    setDetailCnpj(emp.cnpj || '');
    setDetailNomeDono(emp.nomeDono);
    setDetailEmail(emp.email);
    setDetailTelefone(emp.telefone);

    setModalSubStatus(emp.assinaturaStatusPagamento || 'pendente');
    setModalSubMetodo(emp.assinaturaMetodo || 'manual');
    setModalSubGateway(emp.assinaturaGateway || 'manual');
    setModalSubIdExterno(emp.assinaturaIdExterno || '');
    setModalDueDate(emp.assinaturaProximoVencimento || emp.dueDate || '');
    setModalNotes(emp.internalNotes || '');
    setModalRenewObs('');

    const empUsers = usersByEmpresa.get(emp.id) || [];
    const owner =
      empUsers.find((u) => u.id === emp.ownerUid) ||
      empUsers.find((u) => u.perfil === 'admin');
    const authEmail = owner?.usuario
      ? usernameToFirebaseEmail(owner.usuario)
      : usernameToFirebaseEmail(emp.email);
    setResetEmailDraft(authEmail);
  };

  const handleSaveModalBilling = async () => {
    if (!supportEmpresa) return;
    setBusyId(supportEmpresa.id);
    try {
      await updateEmpresaBilling(supportEmpresa.id, {
        dueDate: modalDueDate,
        internalNotes: modalNotes,
        assinaturaStatusPagamento: modalSubStatus,
        assinaturaMetodo: modalSubMetodo,
        assinaturaGateway: modalSubGateway,
        assinaturaIdExterno: modalSubIdExterno,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPaymentModal = async () => {
    if (!supportEmpresa) return;
    setBusyId(supportEmpresa.id);
    try {
      const expectedNextDue = computeRenewedDueDateYmd(
        supportEmpresa.assinaturaProximoVencimento || supportEmpresa.dueDate,
        30
      );

      await renewEmpresa30Days(supportEmpresa.id, {
        assinaturaMetodo: modalSubMetodo,
        assinaturaGateway: modalSubGateway,
        assinaturaIdExterno: modalSubIdExterno,
        observacao: modalRenewObs.trim() || undefined,
      });
      setModalSubStatus('pago');
      setModalDueDate(expectedNextDue);
      setModalRenewObs('');
    } finally {
      setBusyId(null);
    }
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
    <div className="luxury-glow-bg flex min-h-screen w-full flex-col bg-background text-foreground transition-colors">
      {/* Top Bar */}
      <header className="bg-surface-glass sticky top-0 z-30 w-full border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/35 bg-primary/15 text-primary shadow-sm">
              <Droplets className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0 leading-tight">
              <span className="font-display block truncate text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                LavaFácil SaaS
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    cloudStatus === 'connected'
                      ? 'bg-emerald-500'
                      : cloudStatus === 'connecting'
                      ? 'bg-primary'
                      : 'bg-accent'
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
              onClick={openCleanupModal}
              aria-label="Limpeza e Produção"
              title="Limpar dados de teste para produção"
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface/80 px-3 text-xs font-bold whitespace-nowrap text-foreground transition-colors hover:border-amber-500/45 hover:bg-surface"
            >
              <Database className="h-4 w-4 text-amber-500" />
              <span className="hidden md:inline">Limpeza / Produção</span>
            </button>

            <button
              type="button"
              onClick={openCompanyProfileModal}
              aria-label="Perfil & Empresa"
              title="Perfil & Empresa"
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface/80 px-3 text-xs font-bold whitespace-nowrap text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
            >
              <Building2 className="h-4 w-4 text-primary" />
              <span className="hidden sm:inline">Perfil &amp; Empresa</span>
            </button>

            <button
              type="button"
              onClick={openAnnouncementModal}
              className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                platformAnnouncement?.ativo
                  ? 'border-primary/40 bg-primary/12 text-sky-800 hover:bg-primary/20 dark:text-primary'
                  : 'border-border bg-surface/80 text-foreground hover:border-primary/40 hover:bg-surface'
              }`}
            >
              <Megaphone className="h-4 w-4 text-primary" />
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
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-border bg-surface/80 text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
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
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border bg-surface/80 px-3 text-xs font-bold whitespace-nowrap text-foreground transition-colors hover:border-rose-500/40 hover:bg-rose-500/12 hover:text-rose-700 dark:hover:text-rose-300"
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
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Painel do Super Administrador
            </p>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground">
              Gestão de Lava-Jatos Assinantes
            </h1>
            <p className="font-kpi mt-1 text-xs text-muted-foreground">
              {superAdminCompany.nomeFantasia} · CNPJ {superAdminCompany.cnpj} · Resp.:{' '}
              <span className="font-semibold text-foreground">
                {superAdminCompany.responsavelNome}
              </span>{' '}
              (CPF {superAdminCompany.responsavelCpf})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              Logado como {currentUser?.name || superAdminCompany.responsavelNome} ·{' '}
              {currentUser?.email || superAdminCompany.responsavelEmail} · Tel.:{' '}
              <span className="font-kpi">
                {currentUser?.phone || superAdminCompany.responsavelTelefone}
              </span>
            </span>
          </div>
        </div>

        {/* Aviso Global da Plataforma (Barra discreta) */}
        <section
          aria-label="Aviso global da plataforma"
          className="luxury-card flex flex-col justify-between gap-3 rounded-2xl px-4 py-3 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                platformAnnouncement?.ativo
                  ? platformAnnouncement.tipo === 'warning'
                    ? 'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent'
                    : 'border-primary/35 bg-primary/15 text-primary'
                  : 'border-border bg-background/60 text-muted-foreground'
              }`}
            >
              <Megaphone className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-foreground">
                  Aviso Global da Plataforma
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                    platformAnnouncement?.ativo
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'border-border bg-background/60 text-muted-foreground'
                  }`}
                >
                  {platformAnnouncement?.ativo
                    ? 'Visível aos assinantes ativos'
                    : 'Desativado'}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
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
                className="min-h-[36px] rounded-xl border border-border bg-background/60 px-3 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:border-primary/35 hover:text-foreground"
              >
                Desativar
              </button>
            )}
            <button
              type="button"
              onClick={openAnnouncementModal}
              className="btn-electric min-h-[36px] rounded-xl px-3.5 text-xs whitespace-nowrap"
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
          <div className="luxury-card luxury-card-hover rounded-2xl border-primary/35 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-primary">
              <span>Faturamento (MRR)</span>
              <DollarSign className="h-4 w-4" />
            </div>
            <p className="font-kpi mt-2 text-xl font-extrabold text-foreground sm:text-2xl">
              {formatCurrencyBrl(summary.mrr)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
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
            className={`luxury-card luxury-card-hover rounded-2xl p-4 text-left ${
              statusFilter === 'vencendo'
                ? 'border-rose-500/80 bg-rose-500/12 ring-2 ring-rose-500/30'
                : summary.vencendoOuVencidos > 0
                ? 'border-rose-500/40 bg-rose-500/8'
                : ''
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-rose-700 dark:text-rose-300">
              <span>Vencendo / Vencidos</span>
              <AlertTriangle className="h-4 w-4" />
            </div>
            <p className="font-kpi mt-2 text-2xl font-extrabold text-rose-700 dark:text-rose-300">
              {summary.vencendoOuVencidos}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Clique para filtrar (≤ 5 dias)
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'ativo' ? 'todos' : 'ativo'))
            }
            className={`luxury-card luxury-card-hover rounded-2xl p-4 text-left ${
              statusFilter === 'ativo'
                ? 'border-emerald-500/75 bg-emerald-500/12 ring-2 ring-emerald-500/25'
                : 'border-emerald-500/30'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <span>Ativos</span>
              <ShieldCheck className="h-4 w-4" />
            </div>
            <p className="font-kpi mt-2 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
              {summary.ativos}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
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
            className={`luxury-card luxury-card-hover rounded-2xl p-4 text-left ${
              statusFilter === 'aguardando_aprovacao'
                ? 'border-accent bg-accent/15 ring-2 ring-accent/30'
                : summary.aguardando > 0
                ? 'border-accent/45 bg-accent/8'
                : ''
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-accent">
              <span>Aguardando</span>
              <Clock className="h-4 w-4" />
            </div>
            <p className="font-kpi mt-2 text-2xl font-extrabold text-amber-700 dark:text-accent">
              {summary.aguardando}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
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
            className={`luxury-card luxury-card-hover rounded-2xl p-4 text-left ${
              statusFilter === 'bloqueado'
                ? 'border-rose-500/75 bg-rose-500/12 ring-2 ring-rose-500/25'
                : 'border-rose-500/30'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-rose-700 dark:text-rose-400">
              <span>Bloqueados</span>
              <ShieldBan className="h-4 w-4" />
            </div>
            <p className="font-kpi mt-2 text-2xl font-extrabold text-rose-700 dark:text-rose-400">
              {summary.bloqueados}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Acesso suspenso
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('todos')}
            className={`luxury-card luxury-card-hover rounded-2xl p-4 text-left ${
              statusFilter === 'todos'
                ? 'border-primary/70 ring-2 ring-primary/25'
                : ''
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Total Cadastrados</span>
              <Building2 className="h-4 w-4 text-primary" />
            </div>
            <p className="font-kpi mt-2 text-2xl font-extrabold text-foreground">
              {summary.total}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Mostrar todos
            </p>
          </button>
        </section>

        {/* Search & Status Filter Controls */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar lava-jato por nome, dono, CNPJ ou e-mail..."
              className="luxury-input min-h-[44px] w-full rounded-xl pr-4 pl-10 text-sm"
            />
          </div>

          <div className="luxury-card flex flex-wrap items-center gap-1 rounded-xl p-1">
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
                className={`min-h-[36px] rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                  statusFilter === tab.id
                    ? tab.id === 'vencendo'
                      ? 'bg-rose-600 text-white'
                      : 'bg-primary text-white dark:text-slate-950'
                    : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {/* Empresas List */}
        {filteredEmpresas.length === 0 ? (
          <div className="luxury-card rounded-2xl p-8 text-center">
            <Building2 className="mx-auto h-9 w-9 text-muted-foreground/60" />
            <p className="mt-2 text-sm font-bold text-foreground">
              Nenhuma empresa encontrada neste filtro
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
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
              const dueInfo = getDueStatus(
                emp.assinaturaProximoVencimento || emp.dueDate,
                emp.assinaturaStatusPagamento
              );
              const empUsers = usersByEmpresa.get(emp.id) || [];
              const activeUsersCount = empUsers.filter((u) => u.ativo).length;

              return (
                <article
                  key={emp.id}
                  className={`luxury-card luxury-card-hover flex flex-col justify-between rounded-2xl p-5 ${
                    isPending
                      ? 'border-accent/55'
                      : dueInfo.state === 'overdue' && isActive
                      ? 'border-rose-500/55'
                      : ''
                  }`}
                >
                  <div>
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display truncate text-lg font-extrabold text-foreground">
                          {emp.nomeFantasia}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                              empIsPro
                                ? 'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent'
                                : 'border-primary/35 bg-primary/12 text-sky-800 dark:text-primary'
                            }`}
                          >
                            {empIsPro && (
                              <Crown className="h-3 w-3 text-accent" />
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
                        className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
                          isActive
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : isPending
                            ? 'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent'
                            : 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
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
                    <div className="mt-4 grid grid-cols-1 gap-2 border-t border-border pt-3.5 text-xs text-muted-foreground sm:grid-cols-2">
                      <div className="flex items-center gap-2">
                        <User className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate font-medium text-foreground">
                          {emp.nomeDono}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="font-kpi truncate">
                          CNPJ: {emp.cnpj || 'Não informado'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{emp.telefone}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{emp.email}</span>
                      </div>
                      <div className="flex items-center gap-2 sm:col-span-2">
                        <Users className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="font-medium text-foreground">
                          {activeUsersCount === 1
                            ? '1 usuário ativo'
                            : `${activeUsersCount} usuários ativos`}
                          {empUsers.length > activeUsersCount
                            ? ` (${empUsers.length} cadastrados)`
                            : ''}
                        </span>
                      </div>

                      {/* Status Financeiro, Método, Gateway e ID Externo da Assinatura */}
                      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${getAssinaturaStatusBadgeClasses(
                              emp.assinaturaStatusPagamento
                            )}`}
                          >
                            <CreditCard className="h-3 w-3" />
                            <span>
                              {getAssinaturaStatusLabel(
                                emp.assinaturaStatusPagamento
                              )}
                            </span>
                          </span>
                          <span className="rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-foreground">
                            {getAssinaturaMetodoLabel(emp.assinaturaMetodo)}
                          </span>
                          <span className="rounded-md border border-border bg-surface/60 px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                            {getAssinaturaGatewayLabel(emp.assinaturaGateway)}
                          </span>
                        </div>

                        {emp.assinaturaIdExterno && emp.assinaturaIdExterno.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              void handleCopyExternalId(
                                emp.assinaturaIdExterno || '',
                                `card-${emp.id}`
                              );
                            }}
                            title="Copiar ID Externo / Referência"
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                          >
                            <span className="font-kpi max-w-[130px] truncate">
                              Ref: {emp.assinaturaIdExterno}
                            </span>
                            {copiedId === `card-${emp.id}` ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3 opacity-70" />
                            )}
                          </button>
                        )}
                      </div>

                      {/* Destaque de Vencimento + Botão Confirmar Pagamento (+30 dias) */}
                      <div
                        className={`sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                          dueInfo.state === 'overdue'
                            ? 'border-rose-500/45 bg-rose-500/12 text-rose-800 dark:text-rose-200'
                            : dueInfo.state === 'soon'
                            ? 'border-accent/45 bg-accent/12 text-amber-900 dark:text-amber-200'
                            : dueInfo.state === 'ok'
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                            : 'border-border bg-background/60 text-muted-foreground'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold">
                                Vencimento:{' '}
                                <span className="font-kpi">
                                  {formatDueDatePtBr(
                                    emp.assinaturaProximoVencimento || emp.dueDate
                                  )}
                                </span>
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

                        {!isPending && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              void handleAction(emp.id, renewEmpresa30Days);
                            }}
                            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold whitespace-nowrap text-white transition-colors hover:bg-emerald-500 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>Confirmar Pagamento (+30d)</span>
                          </button>
                        )}
                      </div>

                      {emp.internalNotes && (
                        <p className="sm:col-span-2 text-xs text-muted-foreground">
                          Obs: {emp.internalNotes}
                        </p>
                      )}
                    </div>

                    {/* Alterar Plano em Tempo Real */}
                    <div className="mt-3 rounded-xl border border-border bg-background/55 p-2.5">
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-foreground">
                        <span>Alterar Plano</span>
                        <span className="font-normal text-muted-foreground">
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
                                    ? 'border-accent bg-accent text-slate-950'
                                    : 'border-primary bg-primary text-white dark:text-slate-950'
                                  : 'border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground'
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

                    {/* Inline Billing/Subscription Editor */}
                    {isEditing && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-border bg-background/75 p-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-foreground">
                              Status do Pagamento
                            </label>
                            <select
                              value={subStatusDraft}
                              onChange={(e) =>
                                setSubStatusDraft(
                                  e.target.value as AssinaturaStatusPagamento
                                )
                              }
                              className="luxury-input min-h-[38px] w-full rounded-lg px-2.5 text-xs font-semibold"
                            >
                              {ASSINATURA_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-foreground">
                              Método de Pagamento
                            </label>
                            <select
                              value={subMetodoDraft}
                              onChange={(e) =>
                                setSubMetodoDraft(
                                  e.target.value as AssinaturaMetodo
                                )
                              }
                              className="luxury-input min-h-[38px] w-full rounded-lg px-2.5 text-xs font-semibold"
                            >
                              {ASSINATURA_METODO_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-foreground">
                              Gateway / Origem
                            </label>
                            <select
                              value={subGatewayDraft}
                              onChange={(e) =>
                                setSubGatewayDraft(
                                  e.target.value as AssinaturaGateway
                                )
                              }
                              className="luxury-input min-h-[38px] w-full rounded-lg px-2.5 text-xs font-semibold"
                            >
                              {ASSINATURA_GATEWAY_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-foreground">
                              Vencimento
                            </label>
                            <input
                              type="date"
                              value={dueDateDraft}
                              onChange={(e) => setDueDateDraft(e.target.value)}
                              className="luxury-input min-h-[38px] w-full rounded-lg px-2.5 text-xs"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-foreground">
                            ID Externo da Cobrança / Comprovante
                          </label>
                          <input
                            type="text"
                            value={subIdExternoDraft}
                            onChange={(e) =>
                              setSubIdExternoDraft(e.target.value)
                            }
                            placeholder="Ex: sub_12345 ou comprovante Pix"
                            className="luxury-input min-h-[38px] w-full rounded-lg px-3 text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-foreground">
                            Observação interna
                          </label>
                          <input
                            type="text"
                            value={notesDraft}
                            onChange={(e) => setNotesDraft(e.target.value)}
                            placeholder="Ex: Pagou Pix em 08/12"
                            className="luxury-input min-h-[38px] w-full rounded-lg px-3 text-xs"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[34px] rounded-lg px-2.5 text-xs font-semibold text-muted-foreground hover:bg-surface hover:text-foreground"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              void handleSaveBilling(emp.id);
                            }}
                            className="btn-electric min-h-[34px] rounded-lg px-3 text-xs whitespace-nowrap disabled:opacity-60"
                          >
                            Salvar Cobrança
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              void handleConfirmPaymentInline(emp.id);
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold whitespace-nowrap text-white hover:bg-emerald-500 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>Confirmar (+30d)</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Bar */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3.5">
                    {isPending && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            void handleAction(emp.id, renewEmpresa30Days);
                          }}
                          className="btn-luxury-primary flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs whitespace-nowrap disabled:opacity-60"
                        >
                          <CalendarPlus className="h-4 w-4" />
                          <span>Confirmar Pagamento e Ativar (+30d)</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            void handleAction(emp.id, approveEmpresa);
                          }}
                          className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/12 px-3 text-xs font-bold whitespace-nowrap text-sky-800 transition-colors hover:bg-primary/20 disabled:opacity-60 dark:text-primary"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Ativar Teste / Cortesia</span>
                        </button>
                      </>
                    )}

                    {isActive && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          void handleAction(emp.id, blockEmpresa);
                        }}
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/12 px-3.5 text-xs font-bold whitespace-nowrap text-rose-700 transition-colors hover:bg-rose-500/20 disabled:opacity-60 dark:text-rose-300"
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
                          void handleAction(
                            emp.id,
                            dueInfo.state === 'overdue'
                              ? renewEmpresa30Days
                              : reactivateEmpresa
                          );
                        }}
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold whitespace-nowrap text-white transition-colors hover:bg-emerald-500 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>
                          {dueInfo.state === 'overdue'
                            ? 'Renovar (+30d) e Reativar'
                            : 'Reativar'}
                        </span>
                      </button>
                    )}

                    {isPending && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          void handleAction(emp.id, blockEmpresa);
                        }}
                        className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-surface px-3 text-xs font-bold whitespace-nowrap text-rose-700 hover:bg-rose-500/12 disabled:opacity-60 dark:text-rose-300"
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
                        className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-bold whitespace-nowrap text-foreground transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/12 hover:text-emerald-700 dark:hover:text-emerald-300"
                      >
                        <MessageCircle className="h-4 w-4 text-emerald-500" />
                        <span>WhatsApp</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditBilling(emp)}
                      className="flex min-h-[42px] items-center justify-center rounded-xl border border-border bg-surface px-3 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      {isEditing ? 'Fechar' : 'Cobrança / Venc.'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openSupportModal(emp)}
                      className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-primary/35 bg-primary/12 px-3 text-xs font-bold text-sky-800 transition-colors hover:bg-primary/20 dark:text-primary"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>Assinatura, Detalhes e Suporte</span>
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
          <div className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-3.5 py-3">
            <div>
              <p className="text-sm font-bold text-foreground">
                Exibir aviso aos assinantes
              </p>
              <p className="text-xs text-muted-foreground">
                Quando ativado, aparece como banner no topo de todos os lava-jatos ativos.
              </p>
            </div>
            <input
              type="checkbox"
              checked={annAtivoDraft}
              onChange={(e) => setAnnAtivoDraft(e.target.checked)}
              aria-label="Ativar aviso global"
              className="h-5 w-5 accent-primary"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
              Tipo do comunicado
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAnnTipoDraft('info')}
                className={`min-h-[42px] rounded-xl border text-xs font-bold transition-colors ${
                  annTipoDraft === 'info'
                    ? 'border-primary bg-primary text-white dark:text-slate-950'
                    : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                }`}
              >
                Informativo (Azul)
              </button>
              <button
                type="button"
                onClick={() => setAnnTipoDraft('warning')}
                className={`min-h-[42px] rounded-xl border text-xs font-bold transition-colors ${
                  annTipoDraft === 'warning'
                    ? 'border-accent bg-accent text-slate-950'
                    : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                }`}
              >
                Atenção / Manutenção (Âmbar)
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
              Mensagem do comunicado (máx. 400 caracteres)
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={annMsgDraft}
              onChange={(e) => setAnnMsgDraft(e.target.value)}
              placeholder="Ex: Novidade no LavaFácil: já está disponível o perfil Caixa para controle de recebimentos!"
              className="luxury-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
            <p className="mt-1 text-right text-[11px] text-muted-foreground">
              {annMsgDraft.length}/400
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAnnouncementModalOpen(false)}
              className="min-h-[42px] rounded-xl px-4 text-xs font-bold text-muted-foreground hover:bg-surface hover:text-foreground"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingAnnouncement}
              className="btn-electric inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs disabled:opacity-60"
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
            <section className="space-y-3 rounded-2xl border border-border bg-background/60 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-primary">
                <KeyRound className="h-4 w-4" />
                <span>Acesso do Dono / Suporte de Senha</span>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-surface p-2.5">
                  <span className="block text-[11px] text-muted-foreground">
                    Usuário de login (Dono/Admin)
                  </span>
                  <strong className="font-kpi text-sm text-foreground">
                    {supportOwnerUser?.usuario || 'Não localizado'}
                  </strong>
                </div>
                <div className="rounded-xl border border-border bg-surface p-2.5">
                  <span className="block text-[11px] text-muted-foreground">
                    Usuários cadastrados
                  </span>
                  <strong className="font-kpi text-sm text-foreground">
                    {supportEmpresaUsers.filter((u) => u.ativo).length} ativos /{' '}
                    {supportEmpresaUsers.length} total
                  </strong>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  E-mail do Firebase Auth para redefinição de senha
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={resetEmailDraft}
                    onChange={(e) => setResetEmailDraft(e.target.value)}
                    placeholder="usuario@lavafacil.app ou email@cliente.com"
                    className="luxury-input min-h-[42px] flex-1 rounded-xl px-3 text-sm"
                  />
                  <button
                    type="button"
                    disabled={sendingReset}
                    onClick={() => {
                      void handleSendPasswordReset();
                    }}
                    className="btn-electric inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs whitespace-nowrap disabled:opacity-60"
                  >
                    <Mail className="h-4 w-4" />
                    <span>
                      {sendingReset ? 'Enviando...' : 'Redefinir senha'}
                    </span>
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Dispara o link de redefinição via Firebase Auth (`sendPasswordResetEmail`). Contas criadas com usuário simples utilizam o identificador interno `@lavafacil.app`.
                </p>
              </div>

              {supportEmpresaUsers.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-bold text-muted-foreground">
                    Equipe vinculada à loja:
                  </p>
                  <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                    {supportEmpresaUsers.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-bold text-foreground">
                            {u.nome}
                          </span>{' '}
                          <span className="text-muted-foreground">
                            (@{u.usuario})
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            u.ativo
                              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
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
            <section className="space-y-3 rounded-2xl border border-border bg-surface/60 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-foreground">
                <Building2 className="h-4 w-4 text-primary" />
                <span>Corrigir Dados Cadastrais da Loja</span>
              </div>

              <form onSubmit={handleSaveEmpresaDetails} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      Nome do Lava-Jato *
                    </label>
                    <input
                      type="text"
                      required
                      value={detailNomeFantasia}
                      onChange={(e) => setDetailNomeFantasia(e.target.value)}
                      className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      CNPJ
                    </label>
                    <input
                      type="text"
                      value={detailCnpj}
                      onChange={(e) => setDetailCnpj(e.target.value)}
                      className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      Nome do Responsável *
                    </label>
                    <input
                      type="text"
                      required
                      value={detailNomeDono}
                      onChange={(e) => setDetailNomeDono(e.target.value)}
                      className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      Telefone / WhatsApp *
                    </label>
                    <input
                      type="text"
                      required
                      value={detailTelefone}
                      onChange={(e) => setDetailTelefone(e.target.value)}
                      className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-foreground">
                      E-mail de contato *
                    </label>
                    <input
                      type="email"
                      required
                      value={detailEmail}
                      onChange={(e) => setDetailEmail(e.target.value)}
                      className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingDetails}
                    className="btn-luxury-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {savingDetails ? 'Salvando...' : 'Salvar dados da loja'}
                    </span>
                  </button>
                </div>
              </form>
            </section>

            {/* Seção 3: Gestão de Assinatura, Cobrança e Histórico de Mensalidades */}
            <section className="space-y-4 rounded-2xl border border-border bg-background/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <CreditCard className="h-4 w-4" />
                  <span>Assinatura Recorrente e Cobrança</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${getAssinaturaStatusBadgeClasses(
                    supportEmpresa.assinaturaStatusPagamento
                  )}`}
                >
                  {getAssinaturaStatusLabel(
                    supportEmpresa.assinaturaStatusPagamento
                  )}
                </span>
              </div>

              {supportEmpresa.assinaturaUltimoPagamentoEm && (
                <p className="text-[11px] text-muted-foreground">
                  Último pagamento confirmado em{' '}
                  <strong className="text-foreground">
                    {formatDateTimePtBr(
                      supportEmpresa.assinaturaUltimoPagamentoEm
                    )}
                  </strong>
                </p>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    Status do Pagamento
                  </label>
                  <select
                    value={modalSubStatus}
                    onChange={(e) =>
                      setModalSubStatus(
                        e.target.value as AssinaturaStatusPagamento
                      )
                    }
                    className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm font-medium"
                  >
                    {ASSINATURA_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    Método de Pagamento
                  </label>
                  <select
                    value={modalSubMetodo}
                    onChange={(e) =>
                      setModalSubMetodo(e.target.value as AssinaturaMetodo)
                    }
                    className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm font-medium"
                  >
                    {ASSINATURA_METODO_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    Gateway / Origem
                  </label>
                  <select
                    value={modalSubGateway}
                    onChange={(e) =>
                      setModalSubGateway(e.target.value as AssinaturaGateway)
                    }
                    className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm font-medium"
                  >
                    {ASSINATURA_GATEWAY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    Próximo Vencimento
                  </label>
                  <input
                    type="date"
                    value={modalDueDate}
                    onChange={(e) => setModalDueDate(e.target.value)}
                    className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    ID Externo da Cobrança / Comprovante
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={modalSubIdExterno}
                      onChange={(e) => setModalSubIdExterno(e.target.value)}
                      placeholder="Ex: sub_12345, pay_asaas_99 ou código do comprovante"
                      className="luxury-input min-h-[40px] flex-1 rounded-xl px-3 text-sm"
                    />
                    {modalSubIdExterno.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleCopyExternalId(
                            modalSubIdExterno.trim(),
                            'modal-ext-id'
                          );
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-border bg-surface px-3 text-xs font-bold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        {copiedId === 'modal-ext-id' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Copiar</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    Observação do pagamento / registro interno
                  </label>
                  <input
                    type="text"
                    value={modalRenewObs || modalNotes}
                    onChange={(e) => {
                      setModalRenewObs(e.target.value);
                      setModalNotes(e.target.value);
                    }}
                    placeholder="Ex: Comprovante Pix conferido no WhatsApp"
                    className="luxury-input min-h-[40px] w-full rounded-xl px-3 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busyId === supportEmpresa.id}
                  onClick={() => {
                    void handleSaveModalBilling();
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/12 px-3.5 text-xs font-bold text-sky-800 transition-colors hover:bg-primary/20 disabled:opacity-60 dark:text-primary"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Salvar Cobrança</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === supportEmpresa.id}
                  onClick={() => {
                    void handleConfirmPaymentModal();
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Confirmar Pagamento (+30 dias)</span>
                </button>
              </div>

              {/* Histórico de Mensalidades */}
              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-foreground">
                  <History className="h-4 w-4 text-emerald-500" />
                  <span>Histórico de Mensalidades</span>
                </div>

                {supportEmpresa.historicoAssinatura &&
                supportEmpresa.historicoAssinatura.length > 0 ? (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {supportEmpresa.historicoAssinatura.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-1 rounded-xl border border-border bg-surface px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-foreground">
                            {getEmpresaPlanTitle(item.plano)} ·{' '}
                            {getAssinaturaMetodoLabel(item.metodo)}
                          </p>
                          <span className="font-kpi shrink-0 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                            {formatCurrencyBrl(item.valor)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span>
                            Pago em {formatDateTimePtBr(item.dataPagamento)}
                            {item.registradoPor
                              ? ` · Por: ${item.registradoPor}`
                              : ''}
                          </span>
                          {item.idExterno && (
                            <button
                              type="button"
                              onClick={() => {
                                void handleCopyExternalId(
                                  item.idExterno || '',
                                  `hist-${item.id}`
                                );
                              }}
                              className="font-kpi inline-flex items-center gap-1 rounded border border-border bg-background/60 px-1.5 py-0.5 text-[10px] font-semibold text-foreground hover:text-primary"
                            >
                              <span>ID: {item.idExterno}</span>
                              {copiedId === `hist-${item.id}` ? (
                                <Check className="h-2.5 w-2.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-2.5 w-2.5" />
                              )}
                            </button>
                          )}
                        </div>
                        {item.observacao && (
                          <p className="text-[11px] text-muted-foreground">
                            {item.observacao}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : supportEmpresa.paymentHistory &&
                  supportEmpresa.paymentHistory.length > 0 ? (
                  <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                    {supportEmpresa.paymentHistory.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-foreground">
                            {getEmpresaPlanTitle(item.plan)} · +{item.daysAdded}{' '}
                            dias
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Pago em {formatDateTimePtBr(item.paidAt)} · Novo
                            venc.: {formatDueDatePtBr(item.newDueDate)}
                          </p>
                        </div>
                        <span className="font-kpi shrink-0 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2 py-1 font-extrabold text-emerald-700 dark:text-emerald-300">
                          {formatCurrencyBrl(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-border bg-surface px-3 py-4 text-center text-xs text-muted-foreground">
                    Nenhuma mensalidade registrada ainda. Clique em &ldquo;Confirmar Pagamento (+30 dias)&rdquo; para registrar o primeiro pagamento.
                  </p>
                )}
              </div>
            </section>
          </div>
        )}
      </BottomSheet>

      {/* Modal: Perfil do Super Admin & Dados Cadastrais da Empresa Operadora (CNPJ) */}
      <BottomSheet
        open={companyModalOpen}
        onClose={() => setCompanyModalOpen(false)}
        title="Perfil & Empresa (Super Admin)"
        subtitle="Cadastro oficial da empresa operadora (CNPJ) e dados do responsável legal"
      >
        <form onSubmit={handleSaveCompanyProfile} className="space-y-5">
          {companyFormError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-200">
              {companyFormError}
            </div>
          )}

          {/* Seção 1: Responsável / Super Admin */}
          <section className="space-y-3 rounded-2xl border border-border bg-background/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-primary">
                <User className="h-4 w-4" />
                <span>Responsável / Super Administrador</span>
              </div>
              <span className="font-kpi text-[11px] font-semibold text-muted-foreground">
                Login da plataforma: {currentUser?.email || `@${currentUser?.username || 'superadmin'}`}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={companyDraft.responsavelNome}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      responsavelNome: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  CPF *
                </label>
                <input
                  type="text"
                  required
                  value={companyDraft.responsavelCpf}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      responsavelCpf: e.target.value,
                    }))
                  }
                  className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  E-mail do responsável *
                </label>
                <input
                  type="email"
                  required
                  value={companyDraft.responsavelEmail}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      responsavelEmail: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Telefone / WhatsApp *
                </label>
                <input
                  type="text"
                  required
                  value={companyDraft.responsavelTelefone}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      responsavelTelefone: e.target.value,
                    }))
                  }
                  className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>
            </div>
          </section>

          {/* Seção 2: Dados da Empresa (CNPJ) */}
          <section className="space-y-3 rounded-2xl border border-border bg-background/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-foreground">
                <Building2 className="h-4 w-4 text-primary" />
                <span>Dados da Empresa (Comprovante CNPJ)</span>
              </div>
              <span className="font-kpi text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                {companyDraft.situacaoCadastral} · Desde {companyDraft.situacaoDesde}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  CNPJ *
                </label>
                <input
                  type="text"
                  required
                  value={companyDraft.cnpj}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({ ...p, cnpj: e.target.value }))
                  }
                  className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Estabelecimento / Porte
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={companyDraft.tipoEstabelecimento}
                    onChange={(e) =>
                      setCompanyDraft((p) => ({
                        ...p,
                        tipoEstabelecimento: e.target.value,
                      }))
                    }
                    placeholder="Matriz"
                    className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                  />
                  <input
                    type="text"
                    value={companyDraft.porte}
                    onChange={(e) =>
                      setCompanyDraft((p) => ({ ...p, porte: e.target.value }))
                    }
                    placeholder="ME"
                    className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Razão Social / Nome Empresarial *
                </label>
                <input
                  type="text"
                  required
                  value={companyDraft.razaoSocial}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      razaoSocial: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Nome Fantasia *
                </label>
                <input
                  type="text"
                  required
                  value={companyDraft.nomeFantasia}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      nomeFantasia: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Data de Abertura
                </label>
                <input
                  type="text"
                  value={companyDraft.dataAbertura}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      dataAbertura: e.target.value,
                    }))
                  }
                  className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Natureza Jurídica
                </label>
                <input
                  type="text"
                  value={companyDraft.naturezaJuridica}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      naturezaJuridica: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Situação Cadastral
                </label>
                <input
                  type="text"
                  value={companyDraft.situacaoCadastral}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      situacaoCadastral: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Data da Situação Cadastral
                </label>
                <input
                  type="text"
                  value={companyDraft.situacaoDesde}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      situacaoDesde: e.target.value,
                    }))
                  }
                  className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  CNAE Principal
                </label>
                <input
                  type="text"
                  value={companyDraft.cnaePrincipal}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      cnaePrincipal: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  CNAEs Secundários (um por linha)
                </label>
                <textarea
                  rows={4}
                  value={cnaesTextDraft}
                  onChange={(e) => setCnaesTextDraft(e.target.value)}
                  className="luxury-input w-full rounded-xl px-3 py-2 text-xs leading-relaxed"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Endereço (Logradouro)
                </label>
                <input
                  type="text"
                  value={companyDraft.enderecoLogradouro}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      enderecoLogradouro: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Bairro
                </label>
                <input
                  type="text"
                  value={companyDraft.enderecoBairro}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      enderecoBairro: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    Município
                  </label>
                  <input
                    type="text"
                    value={companyDraft.enderecoMunicipio}
                    onChange={(e) =>
                      setCompanyDraft((p) => ({
                        ...p,
                        enderecoMunicipio: e.target.value,
                      }))
                    }
                    className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-foreground">
                    UF
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={companyDraft.enderecoUf}
                    onChange={(e) =>
                      setCompanyDraft((p) => ({
                        ...p,
                        enderecoUf: e.target.value.toUpperCase(),
                      }))
                    }
                    className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  CEP
                </label>
                <input
                  type="text"
                  value={companyDraft.enderecoCep}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      enderecoCep: e.target.value,
                    }))
                  }
                  className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  Telefone da Empresa
                </label>
                <input
                  type="text"
                  value={companyDraft.empresaTelefone}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      empresaTelefone: e.target.value,
                    }))
                  }
                  className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-foreground">
                  E-mail da Empresa
                </label>
                <input
                  type="email"
                  value={companyDraft.empresaEmail}
                  onChange={(e) =>
                    setCompanyDraft((p) => ({
                      ...p,
                      empresaEmail: e.target.value,
                    }))
                  }
                  className="luxury-input min-h-[42px] w-full rounded-xl px-3 text-sm"
                />
              </div>
            </div>
          </section>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompanyModalOpen(false)}
              className="min-h-[44px] rounded-xl border border-border px-4 text-xs font-bold text-muted-foreground hover:text-foreground"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={savingCompany}
              className="btn-electric inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-5 text-xs font-bold disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>
                {savingCompany ? 'Salvando...' : 'Salvar Dados do Super Admin'}
              </span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal: Limpeza Segura & Prontidão para Produção */}
      <BottomSheet
        open={cleanupModalOpen}
        onClose={() => setCleanupModalOpen(false)}
        title="Limpeza Segura & Prontidão para Produção"
        subtitle="Gere backup prévio e remova lojas/usuários de teste preservando Super Admin e Operadora"
      >
        <div className="space-y-4">
          {/* 1. Itens preservados */}
          <section className="space-y-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-4">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              <span>Registros Preservados (Intocáveis)</span>
            </div>
            <ul className="space-y-1 text-xs text-foreground">
              <li>
                • <strong>Super Admin:</strong> {superAdminCompany.responsavelNome} (CPF{' '}
                <span className="font-kpi">{superAdminCompany.responsavelCpf}</span> ·{' '}
                <span className="font-kpi">
                  {currentUser?.email || superAdminCompany.responsavelEmail}
                </span>
                )
              </li>
              <li>
                • <strong>Operadora (`plataforma_config/perfil_operadora`):</strong>{' '}
                {superAdminCompany.nomeFantasia} (CNPJ{' '}
                <span className="font-kpi">{superAdminCompany.cnpj}</span>)
              </li>
              <li>
                • <strong>Segurança (`firestore.rules`):</strong> Isolamento por{' '}
                <code className="font-kpi">empresaId</code>, checagem de{' '}
                <code className="font-kpi">dueAt</code> e bloqueio{' '}
                <code className="font-kpi">mustChangePassword</code> preservados.
              </li>
            </ul>
          </section>

          {/* 2. Inventário do que será removido */}
          <section className="space-y-3 rounded-2xl border border-border bg-background/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-accent">
                <Trash2 className="h-4 w-4" />
                <span>Inventário Exato para Remoção</span>
              </div>
              <span className="font-kpi text-[11px] font-semibold text-muted-foreground">
                {selectedCleanupEmpIds.length} loja(s) · {cleanupSelectedUsers.length}{' '}
                usuário(s)
              </span>
            </div>

            {empresas.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-surface px-3 py-4 text-center text-xs text-muted-foreground">
                Nenhuma empresa de demonstração ou cliente cadastrada no momento. Banco limpo!
              </p>
            ) : (
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {empresas.map((emp) => {
                  const checked = selectedCleanupEmpIds.includes(emp.id);
                  const isDemo = isDemoEmpresaId(emp.id);
                  const empUsersCount = (usersByEmpresa.get(emp.id) || []).length;
                  return (
                    <label
                      key={emp.id}
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                        checked
                          ? 'border-rose-500/45 bg-rose-500/10'
                          : 'border-border bg-surface/60 hover:border-primary/40'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCleanupEmpresa(emp.id)}
                          className="mt-0.5 h-4 w-4 accent-rose-500"
                        />
                        <div>
                          <p className="font-bold text-foreground">
                            {emp.nomeFantasia}{' '}
                            <span className="font-kpi text-[11px] font-normal text-muted-foreground">
                              ({emp.id})
                            </span>
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Dono: {emp.nomeDono} · {empUsersCount} usuário(s) vinculado(s)
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          isDemo
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-accent'
                            : 'border-border bg-background text-muted-foreground'
                        }`}
                      >
                        {isDemo ? 'Modelo / Teste' : 'Cadastro'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {platformAnnouncement && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface/60 px-3 py-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={cleanupRemoveAviso}
                  onChange={(e) => setCleanupRemoveAviso(e.target.checked)}
                  className="h-4 w-4 accent-rose-500"
                />
                <span>
                  Remover também <code className="font-kpi">plataforma_config/aviso_global</code>
                </span>
              </label>
            )}

            {cleanupSelectedUsers.length > 0 && (
              <div className="rounded-xl border border-border bg-surface/50 p-3 text-[11px] text-muted-foreground">
                <p className="mb-1 font-bold text-foreground">
                  Documentos em <code className="font-kpi">usuarios/&#123;uid&#125;</code> a remover:
                </p>
                <p className="font-kpi break-all">
                  {cleanupSelectedUsers
                    .map((u) => `${u.usuario || u.email} (${u.id})`)
                    .join(', ')}
                </p>
              </div>
            )}
          </section>

          {/* 3. Backup pré-limpeza & Confirmação */}
          <section className="space-y-3 rounded-2xl border border-border bg-background/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground">
                1. Backup de Segurança Pré-Limpeza
              </span>
              <button
                type="button"
                onClick={handleDownloadBackupSnapshot}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/12 px-3 text-xs font-bold text-sky-800 transition-colors hover:bg-primary/20 dark:text-primary"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {cleanupBackupDownloaded
                    ? 'Backup JSON Baixado ✓'
                    : 'Baixar Backup JSON'}
                </span>
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">
                2. Para confirmar a remoção dos registros selecionados, digite{' '}
                <code className="font-kpi font-bold text-rose-500">LIMPAR TESTES</code>:
              </label>
              <input
                type="text"
                value={cleanupConfirmText}
                onChange={(e) => setCleanupConfirmText(e.target.value)}
                placeholder="LIMPAR TESTES"
                className="luxury-input font-kpi min-h-[42px] w-full rounded-xl px-3 text-sm"
              />
            </div>

            {firebaseConfigured && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                <p className="font-bold">
                  Observação de Isolamento (`firestore.rules` + Firebase Auth):
                </p>
                <p className="mt-1">
                  Por segurança multi-tenant, as subcoleções operacionais internas (
                  <code className="font-kpi">
                    clientes_veiculos, atendimentos, financeiro_movimentacoes, estoque,
                    mensagens_alertas
                  </code>
                  ) e contas no <strong>Firebase Authentication</strong> não são removidas pelo SDK
                  cliente do Super Admin. Após esta limpeza, remova também no{' '}
                  <strong>Firebase Console</strong> eventuais documentos residuais dessas lojas e as
                  contas demo:{' '}
                  <span className="font-kpi">{DEMO_FIREBASE_AUTH_EMAILS.join(', ')}</span>.
                </p>
              </div>
            )}
          </section>

          {cleanupResult && (
            <section className="space-y-1.5 rounded-2xl border border-primary/35 bg-primary/8 p-4 text-xs text-foreground">
              <p className="font-bold text-primary">Resultado da Limpeza Executada</p>
              <p>
                • Empresas removidas:{' '}
                <strong className="font-kpi">{cleanupResult.deletedEmpresas.length}</strong> ·
                Configs removidas:{' '}
                <strong className="font-kpi">{cleanupResult.deletedConfigs.length}</strong> ·
                Usuários removidos:{' '}
                <strong className="font-kpi">{cleanupResult.deletedUsuarios.length}</strong>
              </p>
              {cleanupResult.deletedAvisoGlobal && (
                <p>• Aviso global de teste removido com sucesso.</p>
              )}
              {cleanupResult.errors.length > 0 && (
                <p className="text-rose-600 dark:text-rose-300">
                  Avisos: {cleanupResult.errors.join(' | ')}
                </p>
              )}
            </section>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCleanupModalOpen(false)}
              className="min-h-[44px] rounded-xl border border-border px-4 text-xs font-bold text-muted-foreground hover:text-foreground"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={
                cleanupRunning ||
                cleanupConfirmText.trim().toUpperCase() !== 'LIMPAR TESTES' ||
                (selectedCleanupEmpIds.length === 0 &&
                  !(cleanupRemoveAviso && platformAnnouncement))
              }
              onClick={() => {
                void handleExecuteCleanup();
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-5 text-xs font-bold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              <span>{cleanupRunning ? 'Limpando...' : 'Executar Limpeza Segura'}</span>
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
