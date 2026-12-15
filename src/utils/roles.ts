import {
  AuthenticatedUser,
  StaffMember,
  StaffRole,
  UserRole,
  WashOrder,
} from '../types/lavafacil';

export type EffectiveRoleProfile =
  | 'super_admin'
  | 'admin'
  | 'recepcionista'
  | 'caixa'
  | 'funcionario'
  | 'guest';

export interface RoleCapabilities {
  profile: EffectiveRoleProfile;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isCaixa: boolean;
  isRecepcionista: boolean;
  isFuncionarioOperacional: boolean;
  canOpenOrders: boolean;
  canEditCustomerVehicle: boolean;
  canAssignWasher: boolean;
  canAddOrderServices: boolean;
  canCancelOpenOrder: boolean;
  canAdvanceAnyOrder: boolean;
  canAdvanceOwnOrderOnly: boolean;
  canReceivePayment: boolean;
  canRefundOrder: boolean;
  canManageTeam: boolean;
  canManageInventory: boolean;
  canViewShopFinancials: boolean;
  canViewSimpleFinance: boolean;
  canSendWasherWhatsApp: boolean;
  canSendCustomerReadyWhatsApp: boolean;
}

function normalizeRoleText(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function isRecepcionistaCargo(cargo?: string | null): boolean {
  const norm = normalizeRoleText(cargo);
  if (!norm) return false;
  return /recepcionista|recepcao/.test(norm);
}

export function getRoleCapabilities(
  user: AuthenticatedUser | null | undefined
): RoleCapabilities {
  if (!user) {
    return {
      profile: 'guest',
      isSuperAdmin: false,
      isAdmin: false,
      isCaixa: false,
      isRecepcionista: false,
      isFuncionarioOperacional: false,
      canOpenOrders: false,
      canEditCustomerVehicle: false,
      canAssignWasher: false,
      canAddOrderServices: false,
      canCancelOpenOrder: false,
      canAdvanceAnyOrder: false,
      canAdvanceOwnOrderOnly: false,
      canReceivePayment: false,
      canRefundOrder: false,
      canManageTeam: false,
      canManageInventory: false,
      canViewShopFinancials: false,
      canViewSimpleFinance: false,
      canSendWasherWhatsApp: false,
      canSendCustomerReadyWhatsApp: false,
    };
  }

  const isSuperAdmin = user.role === 'super_admin';
  const isAdmin = user.role === 'admin';
  const isCaixa = user.role === 'caixa';
  const isRecepcionista =
    user.role === 'funcionario' && isRecepcionistaCargo(user.staffRoleLabel);
  const isFuncionarioOperacional =
    user.role === 'funcionario' && !isRecepcionista;

  const profile: EffectiveRoleProfile = isSuperAdmin
    ? 'super_admin'
    : isAdmin
      ? 'admin'
      : isCaixa
        ? 'caixa'
        : isRecepcionista
          ? 'recepcionista'
          : 'funcionario';

  return {
    profile,
    isSuperAdmin,
    isAdmin,
    isCaixa,
    isRecepcionista,
    isFuncionarioOperacional,
    canOpenOrders: isAdmin || isRecepcionista,
    canEditCustomerVehicle: isAdmin || isRecepcionista,
    canAssignWasher: isAdmin || isRecepcionista,
    canAddOrderServices: isAdmin || isRecepcionista,
    canCancelOpenOrder: isAdmin || isRecepcionista,
    canAdvanceAnyOrder: isAdmin || isRecepcionista,
    canAdvanceOwnOrderOnly: isFuncionarioOperacional,
    canReceivePayment: isAdmin || isCaixa,
    canRefundOrder: isAdmin,
    canManageTeam: isAdmin,
    canManageInventory: isAdmin,
    canViewShopFinancials: isAdmin,
    canViewSimpleFinance: isAdmin || isCaixa,
    canSendWasherWhatsApp: isAdmin || isRecepcionista,
    canSendCustomerReadyWhatsApp: isAdmin || isCaixa,
  };
}

export function isRecepcionistaStaffMember(
  member: Pick<StaffMember, 'perfil' | 'role'>
): boolean {
  return member.perfil === 'recepcionista' || isRecepcionistaCargo(member.role);
}

export function isFrenteDeCaixaStaffMember(
  member: Pick<StaffMember, 'perfil' | 'role'>
): boolean {
  if (isRecepcionistaStaffMember(member)) return false;
  if (member.perfil === 'caixa') return true;
  const norm = normalizeRoleText(member.role);
  return /caixa|frente de caixa|atendimento|financeiro/.test(norm);
}

export function isOperationalWasherMember(
  member: Pick<StaffMember, 'perfil' | 'role'>
): boolean {
  if (
    member.perfil === 'admin' ||
    member.perfil === 'caixa' ||
    member.perfil === 'recepcionista'
  ) {
    return false;
  }
  if (isRecepcionistaStaffMember(member) || isFrenteDeCaixaStaffMember(member)) {
    return false;
  }
  return true;
}

export function toFirestoreUsuarioPerfil(
  perfil?: StaffMember['perfil']
): 'funcionario' | 'caixa' | 'admin' {
  if (perfil === 'caixa') return 'caixa';
  if (perfil === 'admin') return 'admin';
  return 'funcionario';
}

export function resolveStaffUiPerfil(
  firestorePerfil: UserRole,
  cargo?: string | null
): 'funcionario' | 'recepcionista' | 'caixa' | 'admin' {
  if (firestorePerfil === 'caixa') return 'caixa';
  if (firestorePerfil === 'admin') return 'admin';
  if (firestorePerfil === 'funcionario' && isRecepcionistaCargo(cargo)) {
    return 'recepcionista';
  }
  return 'funcionario';
}

export function resolveStaffRoleLabel(
  cargo?: string | null,
  firestorePerfil?: UserRole
): StaffRole {
  if (
    cargo === 'Lavador' ||
    cargo === 'Polidor' ||
    cargo === 'Recepcionista' ||
    cargo === 'Atendimento / Caixa'
  ) {
    return cargo;
  }
  if (isRecepcionistaCargo(cargo)) {
    return 'Recepcionista';
  }
  if (firestorePerfil === 'caixa') {
    return 'Atendimento / Caixa';
  }
  return 'Lavador';
}

export function getActiveYardCountByStaff(
  orders: WashOrder[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const order of orders) {
    if (!order.staffId) continue;
    if (order.status === 'Aguardando' || order.status === 'Lavando') {
      counts[order.staffId] = (counts[order.staffId] || 0) + 1;
    }
  }
  return counts;
}

export function getOrderedWasherStaff(
  staff: StaffMember[],
  activeCounts: Record<string, number>
): StaffMember[] {
  return [...staff].sort((a, b) => {
    const aWasher = isOperationalWasherMember(a) ? 0 : 1;
    const bWasher = isOperationalWasherMember(b) ? 0 : 1;
    if (aWasher !== bWasher) return aWasher - bWasher;

    const aFolga = a.status === 'Ativo' ? 0 : 1;
    const bFolga = b.status === 'Ativo' ? 0 : 1;
    if (aFolga !== bFolga) return aFolga - bFolga;

    const aCount = activeCounts[a.id] || 0;
    const bCount = activeCounts[b.id] || 0;
    if (aCount !== bCount) return aCount - bCount;

    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

export function getPreferredDefaultWasherId(
  staff: StaffMember[],
  activeCounts: Record<string, number>
): string {
  const ordered = getOrderedWasherStaff(staff, activeCounts);
  const firstActiveWasher = ordered.find(
    (m) => m.status === 'Ativo' && isOperationalWasherMember(m)
  );
  if (firstActiveWasher) return firstActiveWasher.id;
  const firstActive = ordered.find((m) => m.status === 'Ativo');
  return firstActive?.id || '';
}

export function normalizeWhatsappLocalDigits(phone?: string): string {
  const rawDigits = (phone || '').replace(/\D/g, '');
  if (!rawDigits) return '';
  return rawDigits.startsWith('55') && rawDigits.length >= 12
    ? rawDigits.slice(2)
    : rawDigits;
}

export function buildWhatsAppSendUrl(
  phone: string | undefined,
  message: string
): string | null {
  const localDigits = normalizeWhatsappLocalDigits(phone);
  if (localDigits.length < 10 || !message.trim()) return null;
  return `https://api.whatsapp.com/send?phone=55${localDigits}&text=${encodeURIComponent(
    message
  )}`;
}

export function buildCustomerReadyWhatsAppMessage(params: {
  customerName: string;
  vehicleModel: string;
  plateDisplay: string;
  serviceType: string;
  priceFormatted: string;
  shopName?: string;
  isPaid?: boolean;
  paymentMethod?: string;
}): string {
  const firstName = params.customerName.trim().split(' ')[0] || 'Cliente';
  const cleanShop = (params.shopName || '').trim() || 'LavaFácil';
  const vehicleLabel = params.vehicleModel.trim() || 'seu veículo';

  if (params.isPaid) {
    const paymentNote = params.paymentMethod ? ` (${params.paymentMethod})` : '';
    return [
      `Olá, *${firstName}*! Aqui é do *${cleanShop}*. \u{1F44B}`,
      ``,
      `\u{1F697} Seu *${vehicleLabel}* (placa *${params.plateDisplay}*) já está prontinho para retirada! \u{2728}`,
      `\u{1F9FC} *Serviço:* ${params.serviceType}`,
      `\u{2705} *Pagamento confirmado:* ${params.priceFormatted}${paymentNote}`,
      ``,
      `Pode vir buscar quando quiser!`,
    ].join('\n');
  }

  return [
    `Olá, *${firstName}*! Aqui é do caixa do *${cleanShop}*. \u{1F44B}`,
    ``,
    `\u{1F697} Seu *${vehicleLabel}* (placa *${params.plateDisplay}*) já está *pronto* para retirada! \u{2728}`,
    `\u{1F9FC} *Serviço:* ${params.serviceType}`,
    `\u{1F4B3} *Total:* ${params.priceFormatted}`,
    ``,
    `Quando chegar, é só passar no caixa para acertar e retirar o veículo!`,
  ].join('\n');
}
