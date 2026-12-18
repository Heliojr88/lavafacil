import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Coffee,
  Copy,
  Edit3,
  ExternalLink,
  KeyRound,
  Layers,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  Trash2,
  Unlock,
  User,
  Users,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatCurrencyBRL, formatPhoneDisplay } from '../data/fipeCatalog';
import { PlanTierId, StaffMember, StaffRole } from '../types/lavafacil';
import { normalizeUsername } from '../utils/auth';
import { TIER_CATALOG } from '../utils/plans';
import {
  buildWhatsAppSendUrl,
  isFrenteDeCaixaStaffMember,
  isRecepcionistaStaffMember,
  normalizeWhatsappLocalDigits,
} from '../utils/roles';
import { BottomSheet } from './BottomSheet';
import { PlansComparisonModal } from './PlansComparisonModal';

type StaffWhatsAppIntentId =
  | 'acesso_login'
  | 'recepcao_cadastro_fila'
  | 'recepcao_direcionamento'
  | 'caixa_abertura_fechamento'
  | 'caixa_atendimento_cobranca'
  | 'patio_servicos'
  | 'comissoes_fechamento'
  | 'acesso_status_conta'
  | 'escala_chamado'
  | 'boas_vindas_equipe';

type StaffRoleCategory = 'recepcionista' | 'caixa' | 'patio';

interface StaffWhatsAppIntentOption {
  id: StaffWhatsAppIntentId;
  title: string;
  subtitle: string;
}

interface StaffMetricsSnapshot {
  activeCount: number;
  completedCount: number;
  totalCommission: number;
}

function getStaffRoleCategory(member: StaffMember): StaffRoleCategory {
  if (isRecepcionistaStaffMember(member)) return 'recepcionista';
  if (isFrenteDeCaixaStaffMember(member)) return 'caixa';
  return 'patio';
}

function getStaffIntentOptions(
  category: StaffRoleCategory
): readonly StaffWhatsAppIntentOption[] {
  if (category === 'recepcionista') {
    return [
      {
        id: 'acesso_login',
        title: 'Acesso, Login e Troca de Senha',
        subtitle: 'Credenciais e 1º acesso',
      },
      {
        id: 'recepcao_cadastro_fila',
        title: 'Recepção, Cadastro e Fila de Entrada',
        subtitle: 'Chegada e abertura de OS',
      },
      {
        id: 'recepcao_direcionamento',
        title: 'Direcionamento de Lavadores',
        subtitle: 'Distribuição no pátio',
      },
      {
        id: 'comissoes_fechamento',
        title: 'Comissões / Combinado',
        subtitle: 'Diária fixa e repasse',
      },
      {
        id: 'acesso_status_conta',
        title: 'Acesso / Status da Conta',
        subtitle: 'Bloqueio ou liberação',
      },
      {
        id: 'escala_chamado',
        title: 'Escala e Chamado do Dia',
        subtitle: 'Horário e recepção',
      },
      {
        id: 'boas_vindas_equipe',
        title: 'Boas-vindas e Padrão de Recepção',
        subtitle: 'Acolhimento ao cliente',
      },
    ];
  }

  if (category === 'caixa') {
    return [
      {
        id: 'acesso_login',
        title: 'Acesso, Login e Troca de Senha',
        subtitle: 'Credenciais e 1º acesso',
      },
      {
        id: 'caixa_abertura_fechamento',
        title: 'Abertura e Fechamento de Caixa',
        subtitle: 'Conferência e turno',
      },
      {
        id: 'caixa_atendimento_cobranca',
        title: 'Atendimento, Cobrança e Liberação',
        subtitle: 'Recebimentos e saída',
      },
      {
        id: 'comissoes_fechamento',
        title: 'Comissões e Fechamento',
        subtitle: 'Resumo e repasse',
      },
      {
        id: 'acesso_status_conta',
        title: 'Acesso / Status da Conta',
        subtitle: 'Bloqueio ou liberação',
      },
      {
        id: 'escala_chamado',
        title: 'Escala e Chamado do Dia',
        subtitle: 'Horário e balcão',
      },
      {
        id: 'boas_vindas_equipe',
        title: 'Boas-vindas e Padrão de Atendimento',
        subtitle: 'Orientação ao cliente',
      },
    ];
  }

  return [
    {
      id: 'acesso_login',
      title: 'Acesso e Login / Troca de Senha',
      subtitle: 'Credenciais e 1º acesso',
    },
    {
      id: 'patio_servicos',
      title: 'Acompanhamento de Pátio e Serviços',
      subtitle: 'Veículos e entregas',
    },
    {
      id: 'comissoes_fechamento',
      title: 'Comissões e Fechamento',
      subtitle: 'Resumo e repasse',
    },
    {
      id: 'acesso_status_conta',
      title: 'Acesso / Status da Conta',
      subtitle: 'Bloqueio ou liberação',
    },
    {
      id: 'escala_chamado',
      title: 'Escala e Chamado do Dia',
      subtitle: 'Turno e chamado',
    },
    {
      id: 'boas_vindas_equipe',
      title: 'Boas-vindas e Padrão da Equipe',
      subtitle: 'Integração e checklist',
    },
  ];
}

function getStaffRecommendedIntent(
  member: StaffMember,
  category: StaffRoleCategory
): StaffWhatsAppIntentId {
  // Prioridade: Bloqueado/Inativo -> Troca de senha pendente -> Contexto da função -> Padrão
  if (!member.accessEnabled || member.status !== 'Ativo') {
    return 'acesso_status_conta';
  }
  if (member.mustChangePassword) {
    return 'acesso_login';
  }
  if (category === 'recepcionista') {
    return 'recepcao_cadastro_fila';
  }
  if (category === 'caixa') {
    return 'caixa_abertura_fechamento';
  }
  return 'patio_servicos';
}

function getStaffStatusSummary(member: StaffMember): string {
  const parts = [
    member.status,
    member.accessEnabled ? 'Acesso liberado' : 'Acesso bloqueado',
  ];
  if (member.mustChangePassword) {
    parts.push('Troca de senha pendente');
  }
  return parts.join(' \u{00B7} ');
}

function buildStaffWhatsAppIntentMessage(params: {
  member: StaffMember;
  metrics: StaffMetricsSnapshot;
  intentId: StaffWhatsAppIntentId;
  shopName: string;
  sessionTempPassword?: string;
}): string {
  const { member, metrics, intentId, shopName, sessionTempPassword } = params;
  const category = getStaffRoleCategory(member);
  const firstName = member.name.trim().split(' ')[0] || member.name;
  const cleanShopName = shopName.trim() || 'Lava-Jato';
  const loginUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/login`
      : 'https://lavafacil.app/login';
  const commissionRule =
    member.defaultCommissionPercent > 0
      ? `${member.defaultCommissionPercent}% por serviço`
      : '0% (diária fixa)';
  const combinedNote = member.paymentNote.trim() || 'A combinar';

  let blockBody = '';
  switch (intentId) {
    case 'acesso_login': {
      const passwordLine = sessionTempPassword
        ? `\u{1F511} *Senha provisória:* ${sessionTempPassword}`
        : `\u{1F511} *Senha provisória:* `;
      const mustChangeLine = member.mustChangePassword
        ? `\u{26A0}\u{FE0F} *Importante:* Como a troca de senha está pendente, no 1º acesso o sistema vai pedir para você cadastrar uma senha pessoal nova.`
        : `\u{2705} Seu acesso já está configurado para entrar normalmente no sistema.`;
      const roleIntro =
        category === 'recepcionista'
          ? `Seguem os seus dados de acesso para atuar na *Recepção e Fila de Entrada* da *${cleanShopName}* no *LavaFácil*:`
          : category === 'caixa'
          ? `Seguem os seus dados de acesso para operar a *Frente de Caixa* da *${cleanShopName}* no *LavaFácil*:`
          : `Seguem os seus dados de acesso ao painel da equipe da *${cleanShopName}* no *LavaFácil*:`;
      blockBody = [
        roleIntro,
        ``,
        `\u{1F517} *Link de acesso:* ${loginUrl}`,
        `\u{1F464} *Usuário / Login:* @${member.username}`,
        passwordLine,
        ``,
        mustChangeLine,
      ].join('\n');
      break;
    }
    case 'recepcao_cadastro_fila':
      blockBody = [
        `Alinhamento sobre a rotina de *Recepção, Cadastro e Fila de Entrada* na *${cleanShopName}*: \u{1F4CB}`,
        ``,
        `\u{2022} Receba o cliente na chegada e busque a placa no painel para abrir a OS rapidamente (ou cadastrar cliente e carro novos).`,
        `\u{2022} Registre os serviços escolhidos e observações importantes do estado do veículo na entrada.`,
        `\u{2022} Acompanhe a fila de entrada e atualize o status no pátio (*Aguardando*, *Lavando* e *Pronto* para o caixa).`,
        ``,
        `\u{1F697} Conte comigo se precisar priorizar algum atendimento na entrada!`,
      ].join('\n');
      break;
    case 'recepcao_direcionamento':
      blockBody = [
        `Passando para alinhar o *Direcionamento de Lavadores* na *${cleanShopName}*: \u{1F9ED}`,
        ``,
        `\u{2022} Antes de distribuir a OS, confira no painel quem está *Livre* e quantos veículos cada lavador tem no pátio.`,
        `\u{2022} Direcione ou ajuste o lavador responsável diretamente no card da fila para evitar gargalos no box.`,
        `\u{2022} Sempre que precisar chamar um lavador para agilizar ou assumir um carro, use o atalho rápido de *WhatsApp* no painel.`,
        ``,
        `\u{1F4AC} Qualquer ajuste na equipe do turno, me avise por aqui!`,
      ].join('\n');
      break;
    case 'caixa_abertura_fechamento':
      blockBody = [
        `Passando para alinhar a rotina de *Abertura e Fechamento de Caixa* do seu turno na *${cleanShopName}*! \u{1F4B3}`,
        ``,
        `\u{2022} Confira o saldo inicial/troco na abertura do caixa.`,
        `\u{2022} Registre eventuais sangrias, reforços ou despesas do dia com descrição clara.`,
        `\u{2022} Ao encerrar o expediente, valide os totais por forma de pagamento (Pix, Cartão e Dinheiro).`,
        ``,
        `\u{1F4CA} *Resumo atual no sistema:* ${metrics.activeCount} no pátio \u{00B7} ${metrics.completedCount} concluído(s).`,
      ].join('\n');
      break;
    case 'caixa_atendimento_cobranca':
      blockBody = [
        `Alinhamento rápido sobre *Atendimento, Cobrança e Liberação* na *${cleanShopName}*: \u{1F9FE}`,
        ``,
        `Sempre confirme a forma de pagamento correta (Pix, Débito, Crédito ou Dinheiro) antes de concluir e liberar a saída do veículo no sistema, garantindo que o cliente receba o comprovante/aviso certinho.`,
        ``,
        `\u{1F697} *Movimento atual:* ${metrics.activeCount} veículo(s) no pátio \u{00B7} ${metrics.completedCount} atendimento(s) concluído(s).`,
      ].join('\n');
      break;
    case 'patio_servicos':
      blockBody =
        metrics.activeCount > 0
          ? `Passando para acompanhar os serviços no pátio da *${cleanShopName}*! \u{1F697}\u{1F4A7}\n\nNo momento você tem *${metrics.activeCount} veículo(s) no pátio* e *${metrics.completedCount} serviço(s) concluído(s)*. Me avise se precisar de apoio em algum atendimento ou priorização de entrega!`
          : `Passando para acompanhar a rotina do pátio na *${cleanShopName}*! \u{1F697}\u{1F4A7}\n\nNo momento estamos com *${metrics.activeCount} veículo(s) no pátio* sob sua responsabilidade e *${metrics.completedCount} serviço(s) concluído(s)*. Seguimos prontos para as próximas entradas!`;
      break;
    case 'comissoes_fechamento':
      blockBody = [
        `Segue o resumo para conferência de *Comissões / Combinado* na *${cleanShopName}*: \u{1F4B0}`,
        ``,
        `\u{1F4CC} *Regra combinada:* ${commissionRule}`,
        `\u{1F4DD} *Observação / Diária:* ${combinedNote}`,
        ...(category === 'recepcionista'
          ? []
          : [
              `\u{2705} *Serviços concluídos:* ${metrics.completedCount}`,
              `\u{1F4B5} *Comissões acumuladas:* ${formatCurrencyBRL(metrics.totalCommission)}`,
            ]),
        ``,
        `Qualquer dúvida sobre os valores ou combinado do fechamento, me responda por aqui!`,
      ].join('\n');
      break;
    case 'acesso_status_conta':
      if (!member.accessEnabled) {
        blockBody = `Informando que o seu acesso ao sistema da *${cleanShopName}* está temporariamente *bloqueado*. \u{1F512}\n\nFale comigo por aqui para alinharmos os detalhes e realizarmos a liberação assim que possível.`;
      } else if (member.status !== 'Ativo') {
        blockBody = `Seu cadastro na *${cleanShopName}* consta atualmente como *${member.status}*. \u{2615}\n\nQuando for retornar ao turno ou precisar ajustar sua disponibilidade no sistema, me avise por aqui!`;
      } else {
        blockBody = `Seu acesso ao sistema da *${cleanShopName}* (@${member.username}) está *liberado e ativo*. \u{2705}\n\nSe precisar de redefinição de senha ou suporte para entrar, é só chamar por aqui.`;
      }
      break;
    case 'escala_chamado':
      blockBody =
        category === 'recepcionista'
          ? `Chamado rápido da *${cleanShopName}*! \u{1F552}\n\nConsegue confirmar seu horário de chegada e disponibilidade para a escala na *Recepção* hoje? Me dê um retorno por aqui assim que puder.`
          : category === 'caixa'
          ? `Chamado rápido da *${cleanShopName}*! \u{1F552}\n\nConsegue confirmar seu horário e disponibilidade para a escala na *Frente de Caixa* hoje? Me dê um retorno por aqui assim que puder.`
          : `Chamado rápido da *${cleanShopName}*! \u{1F552}\n\nConsegue confirmar sua presença, horário de entrada e disponibilidade para a escala do pátio? Me responda por aqui assim que visualizar.`;
      break;
    case 'boas_vindas_equipe':
      blockBody =
        category === 'recepcionista'
          ? `Seja muito bem-vindo(a) à equipe da *${cleanShopName}*! \u{1F389}\n\nNa *Recepção*, você será a porta de entrada da loja: acolhendo bem cada cliente, abrindo as OS com agilidade, acompanhando os alertas da fila e direcionando os veículos para os lavadores no *LavaFácil*. Conte com a gestão no dia a dia! \u{2728}`
          : category === 'caixa'
          ? `Seja muito bem-vindo(a) à equipe da *${cleanShopName}*! \u{1F389}\n\nNa *Frente de Caixa*, você será peça-chave no atendimento cordial aos clientes, conferência de recebimentos e agilidade na liberação dos veículos pelo *LavaFácil*. Conte com a gestão no dia a dia! \u{2728}`
          : `Seja muito bem-vindo(a) à equipe da *${cleanShopName}*! \u{1F389}\n\nContamos com você para manter o padrão de qualidade no pátio, capricho nos detalhes de cada lavagem e atualização rápida dos serviços pelo *LavaFácil*. Bom trabalho com a gente! \u{1F697}\u{2728}`;
      break;
  }

  return [
    `Olá, *${firstName}*! Tudo bem? \u{1F44B}`,
    ``,
    blockBody,
    ``,
    `\u{1F4CB} *Resumo do colaborador:*`,
    `\u{1F464} *Nome:* ${member.name}`,
    `\u{1F6E0}\u{FE0F} *Função:* ${member.role}`,
    `\u{1F511} *Login:* @${member.username}`,
    `\u{2139}\u{FE0F} *Status:* ${getStaffStatusSummary(member)}`,
    ``,
    `Gestão *${cleanShopName}* \u{1F91D}`,
  ].join('\n');
}

export function EquipeView() {
  const {
    state,
    isAdmin,
    currentPlanTier,
    planCapabilities,
    activeUsersCount,
    firebaseConfigured,
    addStaffMember,
    updateStaffMember,
    deleteStaffMember,
    toggleStaffStatus,
    toggleStaffAccess,
    resetStaffPassword,
    showToast,
  } = useLavaFacil();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [plansModalOpen, setPlansModalOpen] = useState(false);
  const [plansInitialTier, setPlansInitialTier] = useState<PlanTierId | undefined>(
    undefined
  );
  const [plansHighlightFeature, setPlansHighlightFeature] = useState<
    string | undefined
  >(undefined);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffRole>('Lavador');
  const [perfil, setPerfil] = useState<
    'funcionario' | 'recepcionista' | 'caixa' | 'admin'
  >('funcionario');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [accessEnabled, setAccessEnabled] = useState(true);
  const [paymentNote, setPaymentNote] = useState('');
  const [commissionPct, setCommissionPct] = useState('15');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [resetTempPass, setResetTempPass] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');

  // Senhas provisórias em memória da sessão atual (nunca persistidas)
  const [sessionTempPasswords, setSessionTempPasswords] = useState<
    Record<string, string>
  >({});

  // Modal Seletor de Mensagem WhatsApp do Funcionário
  const [whatsappTarget, setWhatsappTarget] = useState<{
    member: StaffMember;
    metrics: StaffMetricsSnapshot;
  } | null>(null);
  const [whatsappIntentId, setWhatsappIntentId] =
    useState<StaffWhatsAppIntentId>('patio_servicos');
  const [whatsappDraftText, setWhatsappDraftText] = useState('');
  const [copiedWhatsappDraft, setCopiedWhatsappDraft] = useState(false);

  if (!isAdmin) return null;

  const openCreateSheet = () => {
    setEditingMember(null);
    setName('');
    setRole('Lavador');
    setPerfil('funcionario');
    setPhone('');
    setEmail('');
    setUsername('');
    setPassword('');
    setAccessEnabled(true);
    setPaymentNote('');
    setCommissionPct('15');
    setFormError('');
    setIsSaving(false);
    setResetTempPass('');
    setResetError('');
    setResetBusy(false);
    setSheetOpen(true);
  };

  const openEditSheet = (member: StaffMember) => {
    setEditingMember(member);
    setName(member.name);
    setRole(member.role);
    setPerfil(
      member.perfil ||
        (isRecepcionistaStaffMember(member) ? 'recepcionista' : 'funcionario')
    );
    setPhone(member.phone);
    setEmail(member.email);
    setUsername(member.username);
    setPassword('');
    setAccessEnabled(member.accessEnabled);
    setPaymentNote(member.paymentNote);
    setCommissionPct(String(member.defaultCommissionPercent));
    setFormError('');
    setIsSaving(false);
    setResetTempPass('');
    setResetError('');
    setResetBusy(false);
    setSheetOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError('');

    if (!name.trim() || !phone.trim()) {
      setFormError('Informe o nome e o telefone do funcionário.');
      return;
    }

    const comm = Math.max(0, Math.min(100, Number(commissionPct) || 0));
    setIsSaving(true);

    try {
      if (editingMember) {
        const res = await updateStaffMember({
          id: editingMember.id,
          name,
          role,
          perfil,
          phone,
          email,
          username,
          accessEnabled,
          paymentNote: paymentNote || 'A combinar',
          defaultCommissionPercent: comm,
        });
        if (!res.ok) {
          setFormError(res.error || 'Erro ao salvar.');
          return;
        }
        setSheetOpen(false);
      } else {
        if (!username.trim()) {
          setFormError('Defina o usuário de acesso para login.');
          return;
        }
        const res = await addStaffMember({
          name,
          role,
          perfil,
          phone,
          email,
          username,
          password,
          accessEnabled,
          paymentNote: paymentNote || 'A combinar',
          defaultCommissionPercent: comm,
        });
        if (!res.ok) {
          setFormError(res.error || 'Erro ao cadastrar.');
          return;
        }
        const cleanUserKey = normalizeUsername(username);
        if (cleanUserKey && password.trim()) {
          setSessionTempPasswords((prev) => ({
            ...prev,
            [cleanUserKey]: password,
          }));
        }
        setSheetOpen(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingMember && !username) {
      const firstWord = normalizeUsername(val.split(' ')[0] || '');
      if (firstWord.length >= 2) {
        // Keep suggested username helpful only when user hasn't typed one manually
      }
    }
  };

  const handleResetStaffPassword = async () => {
    if (!editingMember || resetBusy) return;
    setResetError('');
    if (!firebaseConfigured && resetTempPass.trim().length < 6) {
      setResetError('Informe a nova senha provisória (mínimo 6 caracteres).');
      return;
    }
    setResetBusy(true);
    try {
      const res = await resetStaffPassword(
        editingMember.id,
        firebaseConfigured ? undefined : resetTempPass
      );
      if (!res.ok) {
        setResetError(res.error || 'Não foi possível redefinir a senha.');
        return;
      }
      if (!firebaseConfigured && resetTempPass.trim()) {
        const cleanUserKey = normalizeUsername(editingMember.username);
        if (cleanUserKey) {
          setSessionTempPasswords((prev) => ({
            ...prev,
            [cleanUserKey]: resetTempPass,
          }));
        }
      }
      setResetTempPass('');
      setEditingMember((prev) =>
        prev ? { ...prev, mustChangePassword: true } : prev
      );
    } finally {
      setResetBusy(false);
    }
  };

  const whatsappTargetCategory = useMemo<StaffRoleCategory>(
    () =>
      whatsappTarget
        ? getStaffRoleCategory(whatsappTarget.member)
        : 'patio',
    [whatsappTarget]
  );

  const whatsappTargetOptions = useMemo(
    () => getStaffIntentOptions(whatsappTargetCategory),
    [whatsappTargetCategory]
  );

  const whatsappTargetRecommendedIntent = useMemo(
    () =>
      whatsappTarget
        ? getStaffRecommendedIntent(
            whatsappTarget.member,
            whatsappTargetCategory
          )
        : 'patio_servicos',
    [whatsappTarget, whatsappTargetCategory]
  );

  const whatsappLocalDigits = useMemo(
    () => normalizeWhatsappLocalDigits(whatsappTarget?.member.phone),
    [whatsappTarget]
  );

  const whatsappSendUrl = useMemo(
    () => buildWhatsAppSendUrl(whatsappTarget?.member.phone, whatsappDraftText),
    [whatsappTarget, whatsappDraftText]
  );

  const openStaffWhatsappModal = (
    member: StaffMember,
    metrics: StaffMetricsSnapshot
  ) => {
    const category = getStaffRoleCategory(member);
    const recommended = getStaffRecommendedIntent(member, category);
    const cleanUserKey = normalizeUsername(member.username);
    setWhatsappTarget({ member, metrics });
    setWhatsappIntentId(recommended);
    setWhatsappDraftText(
      buildStaffWhatsAppIntentMessage({
        member,
        metrics,
        intentId: recommended,
        shopName: state.shopSettings.name,
        sessionTempPassword: cleanUserKey
          ? sessionTempPasswords[cleanUserKey]
          : undefined,
      })
    );
    setCopiedWhatsappDraft(false);
  };

  const handleSelectStaffWhatsappIntent = (intentId: StaffWhatsAppIntentId) => {
    if (!whatsappTarget) return;
    const cleanUserKey = normalizeUsername(whatsappTarget.member.username);
    setWhatsappIntentId(intentId);
    setWhatsappDraftText(
      buildStaffWhatsAppIntentMessage({
        member: whatsappTarget.member,
        metrics: whatsappTarget.metrics,
        intentId,
        shopName: state.shopSettings.name,
        sessionTempPassword: cleanUserKey
          ? sessionTempPasswords[cleanUserKey]
          : undefined,
      })
    );
    setCopiedWhatsappDraft(false);
  };

  const handleCopyStaffWhatsappDraft = async () => {
    if (!whatsappDraftText.trim()) return;
    try {
      await navigator.clipboard.writeText(whatsappDraftText);
      setCopiedWhatsappDraft(true);
      showToast('Mensagem copiada para a área de transferência!');
      window.setTimeout(() => {
        setCopiedWhatsappDraft(false);
      }, 2500);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const openPlansComparison = (tier?: PlanTierId, feature?: string) => {
    setPlansInitialTier(tier);
    setPlansHighlightFeature(feature);
    setPlansModalOpen(true);
  };

  const quotaLimit = planCapabilities.maxActiveUsers;
  const isQuotaReached = quotaLimit !== null && activeUsersCount >= quotaLimit;

  if (!isAdmin) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
            Equipe do Lava-Jato
          </h2>
          <p className="text-sm text-muted-foreground">
            Gerencie funções, acessos ao sistema e comissões
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openPlansComparison()}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
              isQuotaReached
                ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 hover:bg-amber-500/20 dark:text-accent'
                : 'border-border bg-surface/80 text-foreground hover:border-primary/40'
            }`}
          >
            <Users className="h-4 w-4 text-primary" />
            <span className="font-kpi tabular-nums">
              {activeUsersCount} de {quotaLimit ?? 'Ilimitado'} usuários
            </span>
            <span className="text-muted-foreground">
              · Plano {TIER_CATALOG[currentPlanTier].title}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={openCreateSheet}
              className="btn-electric flex min-h-[46px] items-center gap-1.5 rounded-xl px-4 text-sm whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Funcionário</span>
            </button>
          )}
        </div>
      </div>

      {isQuotaReached && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-foreground">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-accent" />
            <span>
              Limite de usuários ativos do plano{' '}
              <strong>{TIER_CATALOG[currentPlanTier].title}</strong> atingido (
              <strong className="font-kpi tabular-nums">
                {activeUsersCount}/{quotaLimit}
              </strong>
              ). Os acessos atuais continuam funcionando normalmente.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              openPlansComparison(
                currentPlanTier === 'basico' ? 'intermediario' : 'completo',
                'Ampliação de Limite de Usuários'
              )
            }
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-extrabold text-slate-950 transition-opacity hover:opacity-90"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Ampliar limite</span>
          </button>
        </div>
      )}

      {/* Staff cards */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {state.staff.map((member) => {
          const isActive = member.status === 'Ativo';
          const memberOrders = state.orders.filter(
            (o) => o.staffId === member.id
          );
          const completedCount = memberOrders.filter(
            (o) => o.status === 'Concluído'
          ).length;
          const activeCount = memberOrders.filter(
            (o) =>
              o.status !== 'Concluído' &&
              o.status !== 'Estornado' &&
              o.status !== 'Cancelado'
          ).length;

          const totalCommission = memberOrders
            .filter((o) => o.status === 'Concluído' && o.commissionPaid)
            .reduce(
              (sum, o) =>
                sum +
                Math.round(o.price * (o.commissionPercent / 100) * 100) / 100,
              0
            );

          return (
            <article
              key={member.id}
              className="luxury-card luxury-card-hover flex flex-col justify-between gap-3 rounded-2xl p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-background/70 text-foreground">
                      <User className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-foreground">
                        {member.name}
                      </h3>
                      <p className="text-xs font-medium text-sky-700 dark:text-primary">
                        {member.role}
                        {isAdmin ? ` · @${member.username}` : ''}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {(() => {
                          const isRecepCard =
                            member.perfil === 'recepcionista' ||
                            isRecepcionistaStaffMember(member);
                          return (
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                                isRecepCard
                                  ? 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                                  : member.perfil === 'caixa'
                                  ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                  : member.perfil === 'admin'
                                  ? 'border-accent/40 bg-accent/15 text-amber-800 dark:text-accent'
                                  : 'border-border bg-background/60 text-muted-foreground'
                              }`}
                            >
                              {isRecepCard
                                ? 'Acesso: Recepcionista'
                                : member.perfil === 'caixa'
                                ? 'Acesso: Caixa'
                                : member.perfil === 'admin'
                                ? 'Acesso: Administrador'
                                : 'Acesso: Funcionário'}
                            </span>
                          );
                        })()}
                        {isAdmin && member.mustChangePassword && (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-accent">
                            · Troca de senha pendente
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => toggleStaffStatus(member.id)}
                      className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                        isActive
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                          : 'border-border bg-background/60 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {isActive ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Coffee className="h-3.5 w-3.5" />
                      )}
                      <span>{member.status}</span>
                    </button>
                  ) : (
                    <span
                      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                        isActive
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-border bg-background/60 text-muted-foreground'
                      }`}
                    >
                      {isActive ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Coffee className="h-3.5 w-3.5" />
                      )}
                      <span>{member.status}</span>
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-1.5 text-sm text-foreground">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-kpi">
                      {formatPhoneDisplay(member.phone)}
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="space-y-0.5 text-xs text-muted-foreground">
                      <p>
                        Comissão:{' '}
                        <strong className="font-kpi text-foreground">
                          {member.defaultCommissionPercent > 0
                            ? `${member.defaultCommissionPercent}% por serviço`
                            : '0% (diária fixa)'}
                        </strong>
                      </p>
                      <p>
                        Combinado:{' '}
                        <strong className="text-foreground">
                          {member.paymentNote}
                        </strong>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Metrics row */}
              <div
                className={`grid gap-2 border-t border-border pt-3 text-center ${
                  isAdmin ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                <div>
                  <p className="font-kpi text-base font-bold text-foreground">
                    {activeCount}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    No pátio
                  </p>
                </div>
                <div>
                  <p className="font-kpi text-base font-bold text-foreground">
                    {completedCount}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Concluídos
                  </p>
                </div>
                {isAdmin && (
                  <div>
                    <p className="font-kpi text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrencyBRL(totalCommission)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Comissões
                    </p>
                  </div>
                )}
              </div>

              {/* Admin-only controls: Access toggle, Edit, Delete */}
              {isAdmin && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => toggleStaffAccess(member.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                      member.accessEnabled
                        ? 'border-primary/35 bg-primary/12 text-sky-800 hover:bg-primary/20 dark:text-primary'
                        : 'border-rose-500/35 bg-rose-500/12 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300'
                    }`}
                  >
                    {member.accessEnabled ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        <span>Acesso liberado</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>Acesso bloqueado</span>
                      </>
                    )}
                  </button>

                  {confirmDeleteId === member.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          deleteStaffMember(member.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[38px] rounded-xl bg-rose-600 px-3 text-xs font-bold text-white"
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[38px] rounded-xl border border-border px-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          openStaffWhatsappModal(member, {
                            activeCount,
                            completedCount,
                            totalCommission,
                          })
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditSheet(member)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-border bg-background/60 px-3 text-xs font-bold text-foreground hover:border-primary/40"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (state.staff.length <= 1) {
                            showToast(
                              'Mantenha pelo menos um funcionário na lista.',
                              'warning'
                            );
                            return;
                          }
                          setConfirmDeleteId(member.id);
                        }}
                        aria-label={`Excluir ${member.name}`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/12 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Add / Edit Staff BottomSheet (Admin Only) */}
      {isAdmin && (
        <BottomSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={editingMember ? 'Editar Funcionário' : 'Cadastrar Funcionário'}
          subtitle={
            editingMember
              ? `Atualize os dados e o acesso de ${editingMember.name}`
              : 'Defina dados da equipe, usuário de acesso e senha inicial'
          }
        >
          <form onSubmit={handleSaveStaff} className="space-y-4">
            {formError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:text-rose-200">
                {formError}
              </div>
            )}

            {!editingMember && isQuotaReached && accessEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/12 px-3.5 py-2.5 text-xs text-foreground">
                <span>
                  O plano <strong>{TIER_CATALOG[currentPlanTier].title}</strong> permite até{' '}
                  <strong className="font-kpi tabular-nums">{quotaLimit}</strong> usuários ativos. Faça upgrade para liberar mais vagas (ou desmarque &quot;Acesso liberado&quot;).
                </span>
                <button
                  type="button"
                  onClick={() =>
                    openPlansComparison(
                      currentPlanTier === 'basico' ? 'intermediario' : 'completo',
                      'Mais Usuários Ativos na Equipe'
                    )
                  }
                  className="min-h-[32px] rounded-lg bg-accent px-2.5 text-[11px] font-extrabold text-slate-950"
                >
                  Comparar planos
                </button>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Nome completo *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ex: Marcos Vinícius"
                className="luxury-input w-full min-h-[48px] rounded-xl px-4 text-base"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Função operacional
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    'Lavador',
                    'Polidor',
                    'Recepcionista',
                    'Atendimento / Caixa',
                  ] as StaffRole[]
                ).map((r) => {
                  const isLockedRole =
                    (r === 'Recepcionista' &&
                      !planCapabilities.allowRecepcionista &&
                      editingMember?.perfil !== 'recepcionista') ||
                    (r === 'Atendimento / Caixa' &&
                      !planCapabilities.allowCaixa &&
                      editingMember?.perfil !== 'caixa');
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        if (isLockedRole) {
                          const reqTier: PlanTierId =
                            r === 'Recepcionista' ? 'completo' : 'intermediario';
                          openPlansComparison(reqTier, `Perfil ${r}`);
                          return;
                        }
                        setRole(r);
                        if (!editingMember) {
                          if (r === 'Recepcionista') {
                            setPerfil('recepcionista');
                            setCommissionPct('0');
                          } else if (r === 'Atendimento / Caixa') {
                            setPerfil('caixa');
                            setCommissionPct('0');
                          } else {
                            setPerfil('funcionario');
                            if (commissionPct === '0') {
                              setCommissionPct('15');
                            }
                          }
                        }
                      }}
                      className={`flex min-h-[46px] flex-col items-center justify-center rounded-xl border px-2 py-1 text-xs font-bold transition-colors ${
                        role === r
                          ? 'border-primary bg-primary text-white dark:text-slate-950'
                          : isLockedRole
                          ? 'border-border bg-background/35 text-muted-foreground opacity-85 hover:border-accent/50'
                          : 'border-border bg-background/60 text-foreground hover:border-primary/40'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {isLockedRole && <Lock className="h-3 w-3 text-accent" />}
                        <span>{r}</span>
                      </span>
                      {isLockedRole && (
                        <span className="mt-0.5 text-[9px] font-extrabold text-amber-700 dark:text-accent">
                          {r === 'Recepcionista' ? 'Plano Completo' : 'Intermediário+'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Perfil de acesso no sistema *
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    {
                      id: 'funcionario' as const,
                      label: 'Funcionário',
                      hint: 'Pátio e lavagens',
                    },
                    {
                      id: 'recepcionista' as const,
                      label: 'Recepcionista',
                      hint: 'Receber, cadastrar e direcionar',
                    },
                    {
                      id: 'caixa' as const,
                      label: 'Caixa',
                      hint: 'Receber e resumo',
                    },
                    {
                      id: 'admin' as const,
                      label: 'Administrador',
                      hint: 'Acesso completo',
                    },
                  ]
                ).map((opt) => {
                  const isLockedPerfil =
                    (opt.id === 'recepcionista' &&
                      !planCapabilities.allowRecepcionista &&
                      editingMember?.perfil !== 'recepcionista') ||
                    (opt.id === 'caixa' &&
                      !planCapabilities.allowCaixa &&
                      editingMember?.perfil !== 'caixa');
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (isLockedPerfil) {
                          const reqTier: PlanTierId =
                            opt.id === 'recepcionista'
                              ? 'completo'
                              : 'intermediario';
                          openPlansComparison(reqTier, `Perfil ${opt.label}`);
                          return;
                        }
                        setPerfil(opt.id);
                      }}
                      className={`flex min-h-[58px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors ${
                        perfil === opt.id
                          ? 'border-emerald-500 bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : isLockedPerfil
                          ? 'border-border bg-background/35 text-muted-foreground opacity-85 hover:border-accent/50'
                          : 'border-border bg-background/60 text-foreground hover:border-primary/40'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 text-xs font-bold">
                        {isLockedPerfil && <Lock className="h-3 w-3 text-accent" />}
                        <span>{opt.label}</span>
                      </span>
                      <span
                        className={`mt-0.5 text-[10px] leading-tight ${
                          perfil === opt.id
                            ? 'text-emerald-100 dark:text-slate-900'
                            : isLockedPerfil
                            ? 'font-bold text-amber-700 dark:text-accent'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {isLockedPerfil
                          ? opt.id === 'recepcionista'
                            ? 'Plano Completo'
                            : 'Intermediário+'
                          : opt.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-foreground">
                  Telefone *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-0000"
                  className="luxury-input font-kpi w-full min-h-[46px] rounded-xl px-3.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-foreground">
                  Comissão (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={commissionPct}
                  onChange={(e) => setCommissionPct(e.target.value)}
                  placeholder="Ex: 30 ou 0"
                  className="luxury-input font-kpi w-full min-h-[46px] rounded-xl px-3.5 text-base font-bold"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Use 0% se for diária fixa.
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Observação de diária ou pagamento
              </label>
              <input
                type="text"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                placeholder="Ex: Diária R$ 90 + 15% por carro"
                className="luxury-input w-full min-h-[46px] rounded-xl px-4 text-sm"
              />
            </div>

            {/* System Access Credentials */}
            <div className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                  <KeyRound className="h-4 w-4 text-sky-700 dark:text-primary" />
                  <span>Acesso ao Sistema</span>
                </span>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-foreground">
                  <input
                    type="checkbox"
                    checked={accessEnabled}
                    onChange={(e) => setAccessEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span>Acesso liberado</span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                    Usuário de acesso *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingMember)}
                    value={username}
                    onChange={(e) =>
                      setUsername(normalizeUsername(e.target.value))
                    }
                    placeholder="Ex: marcos"
                    className="luxury-input font-kpi w-full min-h-[44px] rounded-xl px-3 text-sm font-semibold disabled:opacity-60"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {editingMember
                      ? 'Login vinculado à conta Firebase Auth.'
                      : 'Login simples (sem precisar digitar e-mail).'}
                  </p>
                </div>

                {!editingMember ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                      Senha inicial temporária *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="luxury-input font-kpi w-full min-h-[44px] rounded-xl px-3 text-sm font-semibold"
                    />
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-accent">
                      Troca obrigatória no 1º acesso do funcionário.
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center rounded-xl border border-border bg-surface px-3 py-2 text-[11px] text-muted-foreground">
                    {editingMember.mustChangePassword
                      ? 'Troca obrigatória pendente: este usuário precisará definir uma nova senha ao entrar.'
                      : 'Senha pessoal já definida pelo funcionário.'}
                  </div>
                )}
              </div>

              {editingMember && (
                <div className="space-y-2 rounded-xl border border-border bg-surface/80 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-foreground">
                      Redefinir Senha / Exigir Nova Senha
                    </span>
                    {editingMember.mustChangePassword && (
                      <span className="rounded-md border border-accent/40 bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-accent">
                        Troca obrigatória ativa
                      </span>
                    )}
                  </div>
                  {resetError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-300">
                      {resetError}
                    </p>
                  )}
                  {!firebaseConfigured ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        minLength={6}
                        value={resetTempPass}
                        onChange={(e) => setResetTempPass(e.target.value)}
                        placeholder="Nova senha provisória (mín. 6 caracteres)"
                        className="luxury-input font-kpi min-h-[42px] flex-1 rounded-xl px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={resetBusy}
                        onClick={() => {
                          void handleResetStaffPassword();
                        }}
                        className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/12 px-3.5 text-xs font-bold text-sky-800 transition-colors hover:bg-primary/20 disabled:opacity-60 dark:text-primary"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>
                          {resetBusy ? 'Redefinindo...' : 'Redefinir Senha'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Ativa a trava de troca obrigatória para que o funcionário defina uma nova senha pessoal no próximo acesso.
                      </p>
                      <button
                        type="button"
                        disabled={resetBusy}
                        onClick={() => {
                          void handleResetStaffPassword();
                        }}
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/12 px-3.5 text-xs font-bold whitespace-nowrap text-sky-800 transition-colors hover:bg-primary/20 disabled:opacity-60 dark:text-primary"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>
                          {resetBusy
                            ? 'Ativando...'
                            : 'Exigir Nova Senha no Próximo Login'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                  E-mail de contato (opcional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="funcionario@lavafacil.app"
                  className="luxury-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="btn-electric flex min-h-[52px] w-full items-center justify-center rounded-xl px-5 text-base disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving
                ? 'Criando acesso...'
                : editingMember
                ? 'Salvar Alterações'
                : 'Cadastrar Funcionário'}
            </button>
          </form>
        </BottomSheet>
      )}

      {/* Seletor de Mensagem WhatsApp para Funcionário (Admin Only) */}
      {isAdmin && (
        <BottomSheet
          open={Boolean(whatsappTarget)}
          onClose={() => setWhatsappTarget(null)}
          title="Enviar Mensagem para Funcionário"
          subtitle="Escolha o objetivo conforme o perfil do colaborador e edite antes de abrir o WhatsApp"
          maxWidthClass="sm:max-w-2xl"
        >
          {whatsappTarget && (
            <div className="space-y-4">
              {/* Cabeçalho limpo do colaborador */}
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                <div className="min-w-0">
                  <h3 className="font-display truncate text-base font-extrabold text-foreground">
                    {whatsappTarget.member.name}
                  </h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-sky-700 dark:text-primary">
                      {whatsappTarget.member.role}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-kpi text-foreground">
                      @{whatsappTarget.member.username}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-kpi text-foreground">
                      {formatPhoneDisplay(whatsappTarget.member.phone) ||
                        'Telefone não informado'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    <span>
                      {whatsappTargetCategory === 'recepcionista'
                        ? 'Recepção / Entrada'
                        : whatsappTargetCategory === 'caixa'
                        ? 'Frente de Caixa'
                        : 'Pátio / Operação'}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={`font-semibold ${
                        !whatsappTarget.member.accessEnabled ||
                        whatsappTarget.member.status !== 'Ativo'
                          ? 'text-rose-700 dark:text-rose-300'
                          : whatsappTarget.member.mustChangePassword
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {getStaffStatusSummary(whatsappTarget.member)}
                    </span>
                  </p>
                </div>
                <div className="text-right text-[11px] text-muted-foreground">
                  <span className="font-kpi font-bold text-foreground">
                    {whatsappTarget.metrics.activeCount}
                  </span>{' '}
                  no pátio ·{' '}
                  <span className="font-kpi font-bold text-foreground">
                    {whatsappTarget.metrics.completedCount}
                  </span>{' '}
                  concluído(s)
                </div>
              </div>

              {/* Grade compacta clicável (7 blocos para Recepcionista / Frente de Caixa | 6 para Pátio) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground">
                    {whatsappTargetCategory === 'recepcionista'
                      ? 'Blocos para Recepcionista'
                      : whatsappTargetCategory === 'caixa'
                      ? 'Blocos para Frente de Caixa'
                      : 'Blocos para Equipe de Pátio'}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Bloco recomendado marcado como Sugerido
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {whatsappTargetOptions.map((opt) => {
                    const isSelected = whatsappIntentId === opt.id;
                    const isSuggested =
                      whatsappTargetRecommendedIntent === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectStaffWhatsappIntent(opt.id)}
                        className={`flex min-h-[60px] flex-col items-start justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'border-emerald-500/70 bg-emerald-500/12 text-foreground'
                            : 'border-border bg-surface/60 text-foreground hover:border-primary/45 hover:bg-surface'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-1.5">
                          <span className="text-xs leading-snug font-bold">
                            {opt.title}
                          </span>
                          {isSuggested && (
                            <span className="shrink-0 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                              Sugerido
                            </span>
                          )}
                        </div>
                        <span className="mt-0.5 text-[11px] leading-tight text-muted-foreground">
                          {opt.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Prévia Editável */}
              <div className="space-y-1.5 border-t border-border pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="staff-whatsapp-draft"
                    className="text-xs font-bold text-foreground"
                  >
                    Prévia da Mensagem (editável)
                  </label>
                  {whatsappIntentId === 'acesso_login' && (
                    <span className="text-[11px] text-muted-foreground">
                      {sessionTempPasswords[
                        normalizeUsername(whatsappTarget.member.username)
                      ]
                        ? 'Senha provisória da sessão preenchida automaticamente.'
                        : 'Digite a senha provisória na prévia antes de enviar, se necessário.'}
                    </span>
                  )}
                </div>
                <textarea
                  id="staff-whatsapp-draft"
                  value={whatsappDraftText}
                  onChange={(e) => setWhatsappDraftText(e.target.value)}
                  rows={9}
                  className="luxury-input min-h-[190px] w-full resize-y rounded-xl p-3 font-sans text-xs leading-relaxed text-foreground"
                />
              </div>

              {whatsappLocalDigits.length < 10 && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>
                    Telefone/WhatsApp do funcionário ausente ou inválido. Utilize{' '}
                    <strong>Copiar Mensagem</strong> para enviar manualmente.
                  </span>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => setWhatsappTarget(null)}
                  className="min-h-[44px] rounded-xl border border-border px-4 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
                >
                  Fechar
                </button>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={!whatsappDraftText.trim()}
                    onClick={() => {
                      void handleCopyStaffWhatsappDraft();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-xs font-bold whitespace-nowrap text-foreground transition-colors hover:border-primary/45 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {copiedWhatsappDraft ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>
                      {copiedWhatsappDraft
                        ? 'Mensagem Copiada!'
                        : 'Copiar Mensagem'}
                    </span>
                  </button>

                  {whatsappSendUrl ? (
                    <a
                      href={whatsappSendUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600 px-5 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition-colors hover:bg-emerald-500"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Abrir no WhatsApp</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      title="Telefone inválido ou mensagem vazia"
                      className="inline-flex min-h-[44px] cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-border bg-surface px-5 text-xs font-bold whitespace-nowrap text-muted-foreground opacity-60"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Abrir no WhatsApp</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </BottomSheet>
      )}

      <PlansComparisonModal
        open={plansModalOpen}
        onClose={() => setPlansModalOpen(false)}
        initialTier={plansInitialTier}
        highlightFeature={plansHighlightFeature}
      />
    </div>
  );
}
