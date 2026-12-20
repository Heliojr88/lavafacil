import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getFirestore,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AdminProfile,
  Customer,
  EmpresaPaymentRecord,
  EmpresaRecord,
  EmpresaStatus,
  InventoryItem,
  LavaFacilState,
  PaymentFeesConfig,
  PlatformAnnouncement,
  ServiceCatalogItem,
  ShopSettings,
  StaffMember,
  StaffMessage,
  SuperAdminCompanyProfile,
  Transaction,
  UserRole,
  Vehicle,
  WashOrder,
  WhatsAppLeadRecord,
  WhatsAppLeadStatus,
} from '../types/lavafacil';
import {
  resolveStaffRoleLabel,
  resolveStaffUiPerfil,
  toFirestoreUsuarioPerfil,
} from '../utils/roles';
import {
  buildNormalizedOrderServiceAndNotes,
  isValidFirestoreId,
  sanitizeFirestoreId,
} from '../utils/orders';
import {
  auth,
  cleanFirestorePayload,
  db,
  extractUsernameFromEmail,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  resolvedConfig,
  resolvedDatabaseId,
  translateFirebaseAuthError,
  usernameToFirebaseEmail,
} from '../lib/firebase';
import {
  createBasicoSeedState,
  createEmptyTenantState,
  createInitialEmpresasSeed,
  createInitialSeedState,
  createSeedAdminBasicoProfile,
  createSeedAdminBProfile,
  createSuperAdminCompanySeed,
  createSuperAdminSeed,
  isSuperAdminEmail,
  LEGACY_SUPER_ADMIN_EMAIL,
  PRIMARY_SUPER_ADMIN_EMAIL,
  SEED_EMPRESA_A_ID,
  SEED_EMPRESA_B_ID,
  SEED_EMPRESA_C_ID,
  SEED_PLATFORM_EMPRESA_ID,
} from '../data/seedData';
import { DEFAULT_PAYMENT_FEES } from '../data/fipeCatalog';
import { computeDueAtIsoFromYmd, normalizeEmpresaPlan } from '../utils/plans';
import { IS_DEMO_MODE_ENABLED } from '../utils/appConfig';

export const COL_EMPRESAS = 'empresas';
export const COL_EMPRESA_CONFIG = 'empresa_config';
export const COL_USUARIOS = 'usuarios';
export const COL_CLIENTES_VEICULOS = 'clientes_veiculos';
export const COL_ATENDIMENTOS = 'atendimentos';
export const COL_FINANCEIRO = 'financeiro_movimentacoes';
export const COL_ESTOQUE = 'estoque';
export const COL_MENSAGENS = 'mensagens_alertas';
export const COL_PLATAFORMA_CONFIG = 'plataforma_config';
export const COL_LEADS_WHATSAPP = 'leads_whatsapp';
export const DOC_AVISO_GLOBAL = 'aviso_global';
export const DOC_PERFIL_OPERADORA = 'perfil_operadora';

export interface UsuarioPerfilDoc {
  id: string;
  empresaId: string;
  nome: string;
  usuario: string;
  perfil: UserRole;
  comissao: number;
  telefone: string;
  ativo: boolean;
  email: string;
  cargo: string;
  escala: 'Ativo' | 'Folga';
  paymentNote: string;
  cpf?: string;
  mustChangePassword?: boolean;
}

export function resolveEmpresaDueAtTimestamp(
  empresa: Pick<
    EmpresaRecord,
    'assinaturaStatusPagamento' | 'assinaturaProximoVencimento' | 'dueDate' | 'dueAt'
  >
): Timestamp | null {
  if (empresa.assinaturaStatusPagamento === 'isento') {
    return null;
  }
  const effectiveYmd = (
    empresa.assinaturaProximoVencimento ||
    empresa.dueDate ||
    ''
  ).trim();
  const ymdIso = computeDueAtIsoFromYmd(effectiveYmd);
  if (ymdIso) {
    return Timestamp.fromDate(new Date(ymdIso));
  }
  if (empresa.dueAt) {
    const parsed = new Date(empresa.dueAt);
    if (!Number.isNaN(parsed.getTime())) {
      return Timestamp.fromDate(parsed);
    }
  }
  return null;
}

export function empresaToDoc(
  empresa: EmpresaRecord,
  options?: { includeDueAt?: boolean }
) {
  const history = Array.isArray(empresa.paymentHistory)
    ? empresa.paymentHistory.slice(0, 50).map((item) =>
        cleanFirestorePayload({
          id: item.id,
          paidAt: item.paidAt,
          plan: normalizeEmpresaPlan(item.plan),
          amount: Number(item.amount) || 0,
          daysAdded: Number(item.daysAdded) || 30,
          newDueDate: item.newDueDate,
          note: item.note || undefined,
        })
      )
    : undefined;

  const assinaturaHistorico = Array.isArray(empresa.historicoAssinatura)
    ? empresa.historicoAssinatura.slice(0, 50).map((item) =>
        cleanFirestorePayload({
          id: item.id,
          dataPagamento: item.dataPagamento,
          valor: Number(item.valor) || 0,
          metodo: item.metodo || 'manual',
          idExterno: item.idExterno ? String(item.idExterno).slice(0, 120) : undefined,
          plano: normalizeEmpresaPlan(item.plano),
          observacao: item.observacao ? String(item.observacao).slice(0, 240) : undefined,
          registradoPor: item.registradoPor ? String(item.registradoPor).slice(0, 120) : undefined,
        })
      )
    : [];

  const statusPagamento =
    empresa.assinaturaStatusPagamento === 'pago' ||
    empresa.assinaturaStatusPagamento === 'atrasado' ||
    empresa.assinaturaStatusPagamento === 'isento'
      ? empresa.assinaturaStatusPagamento
      : 'pendente';

  const metodo =
    empresa.assinaturaMetodo === 'pix' ||
    empresa.assinaturaMetodo === 'cartao_credito' ||
    empresa.assinaturaMetodo === 'boleto' ||
    empresa.assinaturaMetodo === 'manual' ||
    empresa.assinaturaMetodo === ''
      ? empresa.assinaturaMetodo
      : 'manual';

  const gateway =
    empresa.assinaturaGateway === 'asaas' ||
    empresa.assinaturaGateway === 'mercadopago' ||
    empresa.assinaturaGateway === 'stripe'
      ? empresa.assinaturaGateway
      : 'manual';

  const includeDueAt = options?.includeDueAt !== false;
  const dueAtValue = includeDueAt ? resolveEmpresaDueAtTimestamp(empresa) : null;

  return cleanFirestorePayload({
    id: empresa.id,
    nomeFantasia: empresa.nomeFantasia || 'Lava-Jato',
    cnpj: empresa.cnpj || '',
    nomeDono: empresa.nomeDono || 'Proprietário',
    email: empresa.email || '',
    telefone: empresa.telefone || '',
    cidade: empresa.cidade ? String(empresa.cidade).trim().slice(0, 100) : undefined,
    uf: empresa.uf ? String(empresa.uf).trim().slice(0, 8) : undefined,
    plano: normalizeEmpresaPlan(empresa.plano),
    status: empresa.status,
    ativo: Boolean(empresa.ativo && empresa.status === 'ativo'),
    ownerUid: empresa.ownerUid,
    createdAt: empresa.createdAt || new Date().toISOString(),
    approvedAt: empresa.approvedAt || undefined,
    dueDate: empresa.dueDate || undefined,
    dueAt: dueAtValue,
    internalNotes: empresa.internalNotes || undefined,
    paymentHistory: history,
    assinaturaStatusPagamento: statusPagamento,
    assinaturaMetodo: metodo,
    assinaturaGateway: gateway,
    assinaturaIdExterno:
      typeof empresa.assinaturaIdExterno === 'string'
        ? empresa.assinaturaIdExterno.slice(0, 120)
        : '',
    assinaturaUltimoPagamentoEm: empresa.assinaturaUltimoPagamentoEm || undefined,
    assinaturaProximoVencimento:
      empresa.assinaturaProximoVencimento || empresa.dueDate || undefined,
    historicoAssinatura: assinaturaHistorico,
  });
}

export function parseEmpresaSnapshot(
  docId: string,
  d: Record<string, unknown>
): EmpresaRecord {
  const rawStatus = String(d.status || 'aguardando_aprovacao');
  const status: EmpresaStatus =
    rawStatus === 'ativo' || rawStatus === 'bloqueado'
      ? rawStatus
      : 'aguardando_aprovacao';
  const ativo = typeof d.ativo === 'boolean' ? d.ativo : status === 'ativo';
  const rawHistory = Array.isArray(d.paymentHistory) ? d.paymentHistory : [];
  const paymentHistory: EmpresaPaymentRecord[] = rawHistory
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry, idx) => ({
      id: String(entry.id || `pay-${idx}`),
      paidAt: String(entry.paidAt || new Date().toISOString()),
      plan: normalizeEmpresaPlan(entry.plan ? String(entry.plan) : undefined),
      amount: Number(entry.amount) || 0,
      daysAdded: Number(entry.daysAdded) || 30,
      newDueDate: String(entry.newDueDate || ''),
      note: entry.note ? String(entry.note) : undefined,
    }));

  const rawAssinaturaHist = Array.isArray(d.historicoAssinatura) ? d.historicoAssinatura : [];
  const historicoAssinatura = rawAssinaturaHist
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry, idx) => ({
      id: String(entry.id || `subpay-${idx}`),
      dataPagamento: String(entry.dataPagamento || new Date().toISOString()),
      valor: Number(entry.valor) || 0,
      metodo: (['pix', 'cartao_credito', 'boleto', 'manual', ''].includes(String(entry.metodo))
        ? String(entry.metodo)
        : 'manual') as EmpresaRecord['assinaturaMetodo'] & string,
      idExterno: entry.idExterno ? String(entry.idExterno) : undefined,
      plano: normalizeEmpresaPlan(entry.plano ? String(entry.plano) : undefined),
      observacao: entry.observacao ? String(entry.observacao) : undefined,
      registradoPor: entry.registradoPor ? String(entry.registradoPor) : undefined,
    }));

  const rawSubStatus = String(d.assinaturaStatusPagamento || 'pendente');
  const assinaturaStatusPagamento =
    rawSubStatus === 'pago' || rawSubStatus === 'atrasado' || rawSubStatus === 'isento'
      ? rawSubStatus
      : 'pendente';

  const rawMetodo = typeof d.assinaturaMetodo === 'string' ? d.assinaturaMetodo : 'manual';
  const assinaturaMetodo = ['pix', 'cartao_credito', 'boleto', 'manual', ''].includes(rawMetodo)
    ? (rawMetodo as EmpresaRecord['assinaturaMetodo'])
    : 'manual';

  const rawGateway = typeof d.assinaturaGateway === 'string' ? d.assinaturaGateway : 'manual';
  const assinaturaGateway = ['manual', 'asaas', 'mercadopago', 'stripe'].includes(rawGateway)
    ? (rawGateway as EmpresaRecord['assinaturaGateway'])
    : 'manual';

  let parsedDueAt: string | null | undefined = undefined;
  if ('dueAt' in d) {
    if (d.dueAt == null) {
      parsedDueAt = null;
    } else if (typeof (d.dueAt as { toDate?: () => Date }).toDate === 'function') {
      parsedDueAt = (d.dueAt as Timestamp).toDate().toISOString();
    } else if (typeof (d.dueAt as { seconds?: number }).seconds === 'number') {
      parsedDueAt = new Date(
        (d.dueAt as { seconds: number }).seconds * 1000
      ).toISOString();
    } else if (typeof d.dueAt === 'string') {
      parsedDueAt = d.dueAt;
    }
  }

  return {
    id: String(d.id || docId),
    nomeFantasia: String(d.nomeFantasia || 'Lava-Jato'),
    cnpj: String(d.cnpj || ''),
    nomeDono: String(d.nomeDono || 'Proprietário'),
    email: String(d.email || ''),
    telefone: String(d.telefone || ''),
    cidade: d.cidade ? String(d.cidade) : undefined,
    uf: d.uf ? String(d.uf) : undefined,
    plano: normalizeEmpresaPlan(d.plano ? String(d.plano) : undefined),
    status,
    ativo,
    ownerUid: String(d.ownerUid || ''),
    createdAt: String(d.createdAt || new Date().toISOString()),
    approvedAt: d.approvedAt ? String(d.approvedAt) : undefined,
    dueDate: d.dueDate ? String(d.dueDate) : undefined,
    dueAt: parsedDueAt,
    internalNotes: d.internalNotes ? String(d.internalNotes) : undefined,
    paymentHistory: paymentHistory.length > 0 ? paymentHistory : undefined,
    assinaturaStatusPagamento,
    assinaturaMetodo,
    assinaturaGateway,
    assinaturaIdExterno: typeof d.assinaturaIdExterno === 'string' ? d.assinaturaIdExterno : '',
    assinaturaUltimoPagamentoEm: d.assinaturaUltimoPagamentoEm
      ? String(d.assinaturaUltimoPagamentoEm)
      : undefined,
    assinaturaProximoVencimento: d.assinaturaProximoVencimento
      ? String(d.assinaturaProximoVencimento)
      : d.dueDate
      ? String(d.dueDate)
      : undefined,
    historicoAssinatura: historicoAssinatura.length > 0 ? historicoAssinatura : undefined,
  };
}

export function buildEmpresaConfigPayload(
  empresaId: string,
  shopSettings: ShopSettings,
  serviceCatalog: ServiceCatalogItem[],
  paymentFees: PaymentFeesConfig
) {
  return cleanFirestorePayload({
    id: empresaId,
    empresaId,
    shopSettings: cleanFirestorePayload({
      name: shopSettings.name || 'LavaFácil',
      cnpj: shopSettings.cnpj || '',
      phone: shopSettings.phone || '',
      email: shopSettings.email || '',
      cep: shopSettings.cep || '',
      street: shopSettings.street || '',
      number: shopSettings.number || '',
      complement: shopSettings.complement || '',
      neighborhood: shopSettings.neighborhood || '',
      city: shopSettings.city || '',
      state: shopSettings.state || '',
      logoDataUrl:
        typeof shopSettings.logoDataUrl === 'string' &&
        shopSettings.logoDataUrl.trim()
          ? shopSettings.logoDataUrl.trim()
          : undefined,
      planTier: shopSettings.planTier,
      billingCycle: shopSettings.billingCycle,
      isTrial: typeof shopSettings.isTrial === 'boolean' ? shopSettings.isTrial : undefined,
      trialEndsAt: shopSettings.trialEndsAt || undefined,
    }),
    serviceCatalog: serviceCatalog.slice(0, 100).map((s) =>
      cleanFirestorePayload({
        id: s.id,
        name: s.name,
        defaultPrice: Number(s.defaultPrice) || 0,
        active: Boolean(s.active),
        estimatedMinutes: s.estimatedMinutes,
        shortDesc: s.shortDesc,
      })
    ),
    paymentFees: {
      cashEnabled: Boolean(paymentFees.cashEnabled),
      pixEnabled: Boolean(paymentFees.pixEnabled),
      pixFeePercent: Number(paymentFees.pixFeePercent) || 0,
      debitEnabled: Boolean(paymentFees.debitEnabled),
      debitFeePercent: Number(paymentFees.debitFeePercent) || 0,
      creditEnabled: Boolean(paymentFees.creditEnabled),
      creditInstallmentFees: paymentFees.creditInstallmentFees || {},
    },
    updatedAt: new Date().toISOString(),
  });
}

export function superAdminToUsuarioDoc(
  uid: string,
  options?: { mustChangePassword?: boolean }
) {
  const seedSuper = createSuperAdminSeed();
  return cleanFirestorePayload({
    id: uid,
    empresaId: SEED_PLATFORM_EMPRESA_ID,
    nome: seedSuper.nome,
    cpf: seedSuper.cpf,
    usuario: seedSuper.usuario,
    perfil: 'super_admin',
    comissao: 0,
    telefone: seedSuper.telefone,
    ativo: true,
    email: seedSuper.email,
    cargo: seedSuper.cargo,
    escala: 'Ativo',
    paymentNote: '',
    mustChangePassword: options?.mustChangePassword ?? true,
  });
}

export function superAdminCompanyToDoc(profile: SuperAdminCompanyProfile) {
  return cleanFirestorePayload({
    id: DOC_PERFIL_OPERADORA,
    cnpj: String(profile.cnpj || '').slice(0, 32),
    tipoEstabelecimento: String(profile.tipoEstabelecimento || 'Matriz').slice(0, 40),
    razaoSocial: String(profile.razaoSocial || '').slice(0, 200),
    nomeFantasia: String(profile.nomeFantasia || '').slice(0, 160),
    dataAbertura: String(profile.dataAbertura || '').slice(0, 32),
    porte: String(profile.porte || '').slice(0, 32),
    naturezaJuridica: String(profile.naturezaJuridica || '').slice(0, 140),
    situacaoCadastral: String(profile.situacaoCadastral || '').slice(0, 40),
    situacaoDesde: String(profile.situacaoDesde || '').slice(0, 32),
    cnaePrincipal: String(profile.cnaePrincipal || '').slice(0, 200),
    cnaesSecundarios: Array.isArray(profile.cnaesSecundarios)
      ? profile.cnaesSecundarios.map((s) => String(s).trim()).filter(Boolean).slice(0, 30)
      : [],
    enderecoLogradouro: String(profile.enderecoLogradouro || '').slice(0, 200),
    enderecoBairro: String(profile.enderecoBairro || '').slice(0, 100),
    enderecoMunicipio: String(profile.enderecoMunicipio || '').slice(0, 100),
    enderecoUf: String(profile.enderecoUf || '').slice(0, 16),
    enderecoCep: String(profile.enderecoCep || '').slice(0, 24),
    empresaEmail: String(profile.empresaEmail || '').slice(0, 160),
    empresaTelefone: String(profile.empresaTelefone || '').slice(0, 40),
    responsavelNome: String(profile.responsavelNome || '').slice(0, 140),
    responsavelCpf: String(profile.responsavelCpf || '').slice(0, 32),
    responsavelEmail: String(profile.responsavelEmail || '').slice(0, 160),
    responsavelTelefone: String(profile.responsavelTelefone || '').slice(0, 40),
    updatedAt: profile.updatedAt || new Date().toISOString(),
    updatedBy: profile.updatedBy ? String(profile.updatedBy).slice(0, 120) : undefined,
  });
}

export function parseSuperAdminCompanySnapshot(
  d: Record<string, unknown>
): SuperAdminCompanyProfile {
  const seed = createSuperAdminCompanySeed();
  return {
    id: DOC_PERFIL_OPERADORA,
    cnpj: String(d.cnpj || seed.cnpj),
    tipoEstabelecimento: String(d.tipoEstabelecimento || seed.tipoEstabelecimento),
    razaoSocial: String(d.razaoSocial || seed.razaoSocial),
    nomeFantasia: String(d.nomeFantasia || seed.nomeFantasia),
    dataAbertura: String(d.dataAbertura || seed.dataAbertura),
    porte: String(d.porte || seed.porte),
    naturezaJuridica: String(d.naturezaJuridica || seed.naturezaJuridica),
    situacaoCadastral: String(d.situacaoCadastral || seed.situacaoCadastral),
    situacaoDesde: String(d.situacaoDesde || seed.situacaoDesde),
    cnaePrincipal: String(d.cnaePrincipal || seed.cnaePrincipal),
    cnaesSecundarios: Array.isArray(d.cnaesSecundarios)
      ? d.cnaesSecundarios.map((s) => String(s))
      : seed.cnaesSecundarios,
    enderecoLogradouro: String(d.enderecoLogradouro || seed.enderecoLogradouro),
    enderecoBairro: String(d.enderecoBairro || seed.enderecoBairro),
    enderecoMunicipio: String(d.enderecoMunicipio || seed.enderecoMunicipio),
    enderecoUf: String(d.enderecoUf || seed.enderecoUf),
    enderecoCep: String(d.enderecoCep || seed.enderecoCep),
    empresaEmail: String(d.empresaEmail || seed.empresaEmail),
    empresaTelefone: String(d.empresaTelefone || seed.empresaTelefone),
    responsavelNome: String(d.responsavelNome || seed.responsavelNome),
    responsavelCpf: String(d.responsavelCpf || seed.responsavelCpf),
    responsavelEmail: String(d.responsavelEmail || seed.responsavelEmail),
    responsavelTelefone: String(d.responsavelTelefone || seed.responsavelTelefone),
    updatedAt: String(d.updatedAt || seed.updatedAt),
    updatedBy: d.updatedBy ? String(d.updatedBy) : seed.updatedBy,
  };
}

export function adminToUsuarioDoc(admin: AdminProfile, empresaId: string) {
  const targetEmpresaId = empresaId || admin.empresaId;
  return cleanFirestorePayload({
    id: admin.id,
    empresaId: targetEmpresaId,
    nome: admin.name,
    usuario: admin.username,
    perfil: 'admin',
    comissao: 0,
    telefone: admin.phone || '',
    ativo: true,
    email: admin.email || usernameToFirebaseEmail(admin.username),
    cargo: 'Administrador',
    escala: 'Ativo',
    paymentNote: '',
    ...(typeof admin.mustChangePassword === 'boolean'
      ? { mustChangePassword: admin.mustChangePassword }
      : {}),
  });
}

export function staffToUsuarioDoc(member: StaffMember, empresaId: string) {
  const targetEmpresaId = empresaId || member.empresaId;
  return cleanFirestorePayload({
    id: member.id,
    empresaId: targetEmpresaId,
    nome: member.name,
    usuario: member.username,
    perfil: toFirestoreUsuarioPerfil(member.perfil),
    comissao: Number(member.defaultCommissionPercent) || 0,
    telefone: member.phone || '',
    ativo: Boolean(member.accessEnabled),
    email: member.email || usernameToFirebaseEmail(member.username),
    cargo: member.role,
    escala: member.status === 'Folga' ? 'Folga' : 'Ativo',
    paymentNote: member.paymentNote || '',
    mustChangePassword: Boolean(member.mustChangePassword),
  });
}

export function parseUsuarioSnapshot(
  docId: string,
  d: Record<string, unknown>
): UsuarioPerfilDoc {
  const rawPerfil = d.perfil || d.userType || d.role;
  const perfil: UserRole =
    rawPerfil === 'super_admin'
      ? 'super_admin'
      : rawPerfil === 'admin'
      ? 'admin'
      : rawPerfil === 'caixa'
      ? 'caixa'
      : 'funcionario';
  const rawUsuario = String(d.usuario || d.username || '');
  const rawEmail = String(
    d.email || (rawUsuario ? usernameToFirebaseEmail(rawUsuario) : '')
  );
  const ativo =
    typeof d.ativo === 'boolean'
      ? d.ativo
      : typeof d.accessEnabled === 'boolean'
      ? d.accessEnabled
      : true;
  const rawEscala = d.escala || d.status;
  const escala: 'Ativo' | 'Folga' = rawEscala === 'Folga' ? 'Folga' : 'Ativo';
  const rawCargo = String(
    d.cargo ||
      d.role ||
      (perfil === 'super_admin'
        ? 'Dono da Plataforma'
        : perfil === 'admin'
        ? 'Administrador'
        : perfil === 'caixa'
        ? 'Atendimento / Caixa'
        : 'Lavador')
  );
  const empresaId = String(
    d.empresaId ||
      (perfil === 'super_admin' ? SEED_PLATFORM_EMPRESA_ID : '')
  );

  return {
    id: String(d.id || docId),
    empresaId,
    nome: String(
      d.nome ||
        d.name ||
        (perfil === 'super_admin'
          ? 'Super Administrador'
          : perfil === 'admin'
          ? 'Administrador'
          : perfil === 'caixa'
          ? 'Caixa'
          : 'Funcionário')
    ),
    usuario: rawUsuario || extractUsernameFromEmail(rawEmail),
    perfil,
    comissao: Number(d.comissao ?? d.defaultCommissionPercent ?? 0) || 0,
    telefone: String(d.telefone ?? d.phone ?? ''),
    ativo,
    email: rawEmail,
    cargo: rawCargo,
    escala,
    paymentNote: String(d.paymentNote || ''),
    cpf: d.cpf ? String(d.cpf) : undefined,
    mustChangePassword: Boolean(d.mustChangePassword ?? d.must_change_password ?? false),
  };
}

export async function fetchUsuarioDocByUid(
  uid: string
): Promise<UsuarioPerfilDoc | null> {
  if (!db || !uid) return null;
  try {
    const snap = await getDoc(doc(db, COL_USUARIOS, uid));
    if (!snap.exists()) return null;
    return parseUsuarioSnapshot(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      return null;
    }
    throw error;
  }
}

export async function fetchEmpresaDocById(
  empresaId: string
): Promise<EmpresaRecord | null> {
  if (!db || !empresaId) return null;
  try {
    const snap = await getDoc(doc(db, COL_EMPRESAS, empresaId));
    if (!snap.exists()) return null;
    return parseEmpresaSnapshot(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      return null;
    }
    throw error;
  }
}

export function vehicleCustomerToDoc(
  vehicle: Vehicle,
  customer: Customer | undefined,
  empresaId: string
) {
  const cleanPlate =
    (vehicle.plate || '').trim().toUpperCase().slice(0, 16) || 'SEMPLACA';
  const cleanModel =
    (vehicle.model || '').trim().slice(0, 120) || 'Veículo';
  const cleanColor = (vehicle.color || '').trim().slice(0, 60);
  const cleanCustomerName =
    (customer?.name || '').trim().slice(0, 120) || 'Cliente';

  return cleanFirestorePayload({
    id: vehicle.id,
    empresaId,
    plate: cleanPlate,
    model: cleanModel,
    color: cleanColor,
    fipeValue: Math.max(0, Number(vehicle.fipeValue) || 0),
    fipeCode: vehicle.fipeCode
      ? String(vehicle.fipeCode).trim().slice(0, 32)
      : undefined,
    fipeReference: vehicle.fipeReference
      ? String(vehicle.fipeReference).trim().slice(0, 64)
      : undefined,
    customerId: vehicle.customerId,
    customerName: cleanCustomerName,
    customerPhone: (customer?.phone || '').trim().slice(0, 40),
    customerCpf: (customer?.cpf || '').trim().slice(0, 32),
    customerEmail: (customer?.email || '').trim().slice(0, 140),
    customerCreatedAt: (
      customer?.createdAt || new Date().toISOString()
    ).slice(0, 64),
  });
}

export function orderToAtendimentoDoc(
  order: WashOrder,
  empresaId: string,
  rawExisting?: Record<string, unknown>
) {
  const cleanPlate =
    (order.plate || '').trim().toUpperCase().slice(0, 16) || 'SEMPLACA';
  const normalizedService = buildNormalizedOrderServiceAndNotes({
    rawServiceType: order.serviceType,
    existingNotes: order.notes,
  });
  const rawPrice = Number(order.price);
  const safePrice = Number.isFinite(rawPrice)
    ? Math.max(0, Math.round(rawPrice * 100) / 100)
    : 0;
  const rawCommission = Number(order.commissionPercent) || 0;
  const safeCommission = Math.min(100, Math.max(0, rawCommission));
  const safeStaffId = sanitizeFirestoreId(order.staffId);
  const safeInstallments =
    typeof order.installments === 'number' &&
    order.installments >= 1 &&
    order.installments <= 12
      ? Math.round(order.installments)
      : undefined;

  const optStr = (value: string | undefined, maxLen: number) => {
    if (!value) return undefined;
    const trimmed = value.trim().slice(0, maxLen);
    return trimmed || undefined;
  };

  const optNonNegNum = (value: number | undefined) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, value)
      : undefined;

  const preservedCreatedAt =
    rawExisting &&
    typeof rawExisting.createdAt === 'string' &&
    rawExisting.createdAt.length >= 1 &&
    rawExisting.createdAt.length <= 64
      ? rawExisting.createdAt
      : (order.createdAt || new Date().toISOString()).slice(0, 64);

  const preservedPrice =
    rawExisting &&
    typeof rawExisting.price === 'number' &&
    Number.isFinite(rawExisting.price) &&
    rawExisting.price >= 0 &&
    Math.abs(safePrice - rawExisting.price) < 0.0001
      ? rawExisting.price
      : safePrice;

  const normalizePlateKey = (val: unknown) =>
    String(val || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  const preservedPlate =
    rawExisting &&
    typeof rawExisting.plate === 'string' &&
    rawExisting.plate.length >= 1 &&
    rawExisting.plate.length <= 16 &&
    normalizePlateKey(rawExisting.plate) === normalizePlateKey(cleanPlate)
      ? rawExisting.plate
      : cleanPlate;

  const preservedServiceType =
    rawExisting &&
    typeof rawExisting.serviceType === 'string' &&
    rawExisting.serviceType.length >= 1 &&
    rawExisting.serviceType.length <= 200 &&
    rawExisting.serviceType.trim() === normalizedService.serviceType.trim()
      ? rawExisting.serviceType
      : normalizedService.serviceType;

  const preservedCommission =
    rawExisting &&
    typeof rawExisting.commissionPercent === 'number' &&
    Number.isFinite(rawExisting.commissionPercent) &&
    rawExisting.commissionPercent >= 0 &&
    rawExisting.commissionPercent <= 100 &&
    Math.abs(safeCommission - rawExisting.commissionPercent) < 0.0001
      ? rawExisting.commissionPercent
      : safeCommission;

  const rawExistingVersion =
    rawExisting &&
    typeof rawExisting.version === 'number' &&
    Number.isFinite(rawExisting.version) &&
    rawExisting.version >= 1
      ? rawExisting.version
      : 0;
  const candidateVersion =
    typeof order.version === 'number' &&
    Number.isFinite(order.version) &&
    order.version >= 1
      ? order.version
      : 1;
  const safeVersion = Math.max(candidateVersion, rawExistingVersion);

  return cleanFirestorePayload({
    id: order.id,
    empresaId,
    plate: preservedPlate,
    vehicleId: order.vehicleId,
    customerId: order.customerId,
    serviceType: preservedServiceType,
    price: preservedPrice,
    status: order.status,
    staffId: safeStaffId,
    commissionPercent: preservedCommission,
    commissionPaid: Boolean(order.commissionPaid),
    commissionSettled:
      order.commissionSettled !== undefined
        ? Boolean(order.commissionSettled)
        : undefined,
    paymentMethod: optStr(order.paymentMethod, 80),
    grossAmount: optNonNegNum(order.grossAmount),
    cardFeePercent: optNonNegNum(order.cardFeePercent),
    cardFeeAmount: optNonNegNum(order.cardFeeAmount),
    netAmount: optNonNegNum(order.netAmount),
    installments: safeInstallments,
    discountAmount: optNonNegNum(order.discountAmount),
    discountAuthorizedBy: optStr(order.discountAuthorizedBy, 120),
    version: safeVersion,
    updatedAt: (order.updatedAt || order.statusChangedAt || preservedCreatedAt).slice(
      0,
      64
    ),
    updatedByName: optStr(order.updatedByName, 120),
    refundedAt: optStr(order.refundedAt, 64),
    refundedByName: optStr(order.refundedByName, 120),
    refundReason: optStr(order.refundReason, 240),
    canceledAt: optStr(order.canceledAt, 64),
    canceledByName: optStr(order.canceledByName, 120),
    cancelReason: optStr(order.cancelReason, 240),
    notes: normalizedService.notes,
    createdAt: preservedCreatedAt,
    statusChangedAt: optStr(order.statusChangedAt || preservedCreatedAt, 64),
    completedAt: optStr(order.completedAt, 64),
    createdByName: optStr(order.createdByName, 120),
    completedByName: optStr(order.completedByName, 120),
  });
}

export function parseAtendimentoSnap(
  docId: string,
  d: Record<string, unknown>,
  fallbackEmpresaId: string
): WashOrder {
  const rawStatus = String(d.status || 'Aguardando');
  const status: WashOrder['status'] =
    rawStatus === 'Lavando' ||
    rawStatus === 'Pronto' ||
    rawStatus === 'Concluído' ||
    rawStatus === 'Cancelado' ||
    rawStatus === 'Estornado'
      ? rawStatus
      : 'Aguardando';

  return {
    id: String(d.id || docId),
    empresaId: String(d.empresaId || fallbackEmpresaId),
    plate: String(d.plate || ''),
    vehicleId: String(d.vehicleId || ''),
    customerId: String(d.customerId || ''),
    serviceType: String(d.serviceType || ''),
    price: Number(d.price) || 0,
    status,
    staffId: d.staffId ? String(d.staffId) : undefined,
    commissionPercent: Number(d.commissionPercent) || 0,
    commissionPaid: Boolean(d.commissionPaid),
    commissionSettled:
      typeof d.commissionSettled === 'boolean' ? d.commissionSettled : undefined,
    paymentMethod: d.paymentMethod ? String(d.paymentMethod) : undefined,
    grossAmount: typeof d.grossAmount === 'number' ? d.grossAmount : undefined,
    cardFeePercent:
      typeof d.cardFeePercent === 'number' ? d.cardFeePercent : undefined,
    cardFeeAmount:
      typeof d.cardFeeAmount === 'number' ? d.cardFeeAmount : undefined,
    netAmount: typeof d.netAmount === 'number' ? d.netAmount : undefined,
    installments: typeof d.installments === 'number' ? d.installments : undefined,
    discountAmount:
      typeof d.discountAmount === 'number' ? d.discountAmount : undefined,
    discountAuthorizedBy: d.discountAuthorizedBy
      ? String(d.discountAuthorizedBy)
      : undefined,
    version:
      typeof d.version === 'number' && d.version >= 1 ? d.version : 1,
    updatedAt: d.updatedAt ? String(d.updatedAt) : undefined,
    updatedByName: d.updatedByName ? String(d.updatedByName) : undefined,
    refundedAt: d.refundedAt ? String(d.refundedAt) : undefined,
    refundedByName: d.refundedByName ? String(d.refundedByName) : undefined,
    refundReason: d.refundReason ? String(d.refundReason) : undefined,
    canceledAt: d.canceledAt ? String(d.canceledAt) : undefined,
    canceledByName: d.canceledByName ? String(d.canceledByName) : undefined,
    cancelReason: d.cancelReason ? String(d.cancelReason) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    createdAt: String(d.createdAt || new Date().toISOString()),
    statusChangedAt: String(
      d.statusChangedAt || d.createdAt || new Date().toISOString()
    ),
    completedAt: d.completedAt ? String(d.completedAt) : undefined,
    createdByName: d.createdByName ? String(d.createdByName) : undefined,
    completedByName: d.completedByName ? String(d.completedByName) : undefined,
  };
}

export function transactionToFinanceiroDoc(trx: Transaction, empresaId: string) {
  const optStr = (value: string | undefined, maxLen: number) => {
    if (!value) return undefined;
    const trimmed = String(value).trim().slice(0, maxLen);
    return trimmed || undefined;
  };
  const optNonNegNum = (value: number | undefined) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, value)
      : undefined;
  const rawAmount = Number(trx.amount);
  const safeAmount = Number.isFinite(rawAmount) ? Math.max(0, rawAmount) : 0;
  const safeInstallments =
    typeof trx.installments === 'number' &&
    Number.isFinite(trx.installments) &&
    trx.installments >= 1 &&
    trx.installments <= 12
      ? Math.round(trx.installments)
      : undefined;

  return cleanFirestorePayload({
    id: trx.id,
    empresaId,
    type: trx.type,
    category: trx.category,
    description: (String(trx.description || '').trim().slice(0, 240)) || 'Movimentação',
    amount: safeAmount,
    grossAmount: optNonNegNum(trx.grossAmount),
    feePercent: optNonNegNum(trx.feePercent),
    feeAmount: optNonNegNum(trx.feeAmount),
    netAmount: optNonNegNum(trx.netAmount),
    installments: safeInstallments,
    discountAmount: optNonNegNum(trx.discountAmount),
    discountAuthorizedBy: optStr(trx.discountAuthorizedBy, 120),
    refundReason: optStr(trx.refundReason, 240),
    refundedByName: optStr(trx.refundedByName, 120),
    paymentMethod: (String(trx.paymentMethod || '').trim().slice(0, 80)) || 'Dinheiro',
    date: (String(trx.date || '').trim().slice(0, 64)) || new Date().toISOString(),
    orderId: sanitizeFirestoreId(trx.orderId),
    createdByName: optStr(trx.createdByName, 120),
    createdAtRef: optStr(trx.createdAtRef, 64),
    completedByName: optStr(trx.completedByName, 120),
  });
}

export function inventoryToEstoqueDoc(item: InventoryItem, empresaId: string) {
  return cleanFirestorePayload({
    id: item.id,
    empresaId,
    name: item.name,
    unit: item.unit,
    quantity: Math.max(0, Number(item.quantity) || 0),
    minQuantity: Math.max(0, Number(item.minQuantity) || 0),
    lastCost: item.lastCost,
    updatedAt: item.updatedAt,
  });
}

export function messageToAlertaDoc(msg: StaffMessage, empresaId: string) {
  const isRead = Boolean(msg.lida || msg.readAt);
  return cleanFirestorePayload({
    id: msg.id,
    empresaId,
    recipientId: msg.recipientId,
    senderName: msg.senderName,
    text: msg.text,
    createdAt: msg.createdAt,
    readAt: msg.readAt || undefined,
    lida: isRead,
  });
}

async function resolveOrCreateAuthUid(
  secondaryAuth: ReturnType<typeof getAuth>,
  email: string,
  defaultPassword: string,
  currentUser?: User | null
): Promise<string | null> {
  if (currentUser && currentUser.email?.toLowerCase() === email.toLowerCase()) {
    return currentUser.uid;
  }
  try {
    const signInCred = await signInWithEmailAndPassword(
      secondaryAuth,
      email,
      defaultPassword
    );
    return signInCred.user.uid;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code || '')
        : '';
    if (
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/invalid-login-credentials'
    ) {
      try {
        const createCred = await createUserWithEmailAndPassword(
          secondaryAuth,
          email,
          defaultPassword
        );
        return createCred.user.uid;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildSeedStateWithMappedUids(
  seed: LavaFacilState,
  uidMap: Record<string, string>
): LavaFacilState {
  const mapId = (id?: string) => (id && uidMap[id] ? uidMap[id] : id);
  return {
    ...seed,
    adminProfile: {
      ...seed.adminProfile,
      id: mapId(seed.adminProfile.id) || seed.adminProfile.id,
    },
    staff: seed.staff.map((m) => ({
      ...m,
      id: mapId(m.id) || m.id,
    })),
    orders: seed.orders.map((o) => ({
      ...o,
      staffId: o.staffId ? mapId(o.staffId) : undefined,
    })),
    staffMessages: seed.staffMessages.map((msg) => ({
      ...msg,
      recipientId: mapId(msg.recipientId) || msg.recipientId,
    })),
  };
}

function writeTenantSeedOperationalBatch(
  firestore: Firestore,
  mappedSeed: LavaFacilState,
  empresaId: string
) {
  const batch = writeBatch(firestore);

  batch.set(
    doc(firestore, COL_EMPRESA_CONFIG, empresaId),
    buildEmpresaConfigPayload(
      empresaId,
      mappedSeed.shopSettings,
      mappedSeed.serviceCatalog,
      mappedSeed.paymentFees
    )
  );

  for (const vehicle of mappedSeed.vehicles) {
    const owner = mappedSeed.customers.find((c) => c.id === vehicle.customerId);
    batch.set(
      doc(firestore, COL_CLIENTES_VEICULOS, vehicle.id),
      vehicleCustomerToDoc(vehicle, owner, empresaId)
    );
  }

  for (const order of mappedSeed.orders) {
    batch.set(
      doc(firestore, COL_ATENDIMENTOS, order.id),
      orderToAtendimentoDoc(order, empresaId)
    );
  }

  for (const trx of mappedSeed.transactions) {
    batch.set(
      doc(firestore, COL_FINANCEIRO, trx.id),
      transactionToFinanceiroDoc(trx, empresaId)
    );
  }

  for (const item of mappedSeed.inventory) {
    batch.set(
      doc(firestore, COL_ESTOQUE, item.id),
      inventoryToEstoqueDoc(item, empresaId)
    );
  }

  for (const msg of mappedSeed.staffMessages) {
    batch.set(
      doc(firestore, COL_MENSAGENS, msg.id),
      messageToAlertaDoc(msg, empresaId)
    );
  }

  return batch;
}

/**
 * Inicializa os dados SaaS padrão no Firebase Auth + Firestore:
 * - Super Admin (`hjdf1988@gmail.com` com troca obrigatória de senha no 1º acesso, mantendo compatibilidade com `superadmin@lavafacil.app`)
 * - Em modo demonstração explícito (`IS_DEMO_MODE_ENABLED === true`), provisiona também empresas modelo
 */
export async function inicializarDadosPadrao(
  currentUser?: User | null,
  options?: { mustChangePassword?: boolean }
): Promise<boolean> {
  if (!db || !isFirebaseConfigured || !currentUser) return false;

  const existingUserDoc = await fetchUsuarioDocByUid(currentUser.uid);
  const emailLower = (currentUser.email || '').trim().toLowerCase();
  const isSuperEmail = isSuperAdminEmail(emailLower);
  const isSeedAccount =
    isSuperEmail ||
    [
      'admin@lavafacil.app',
      'joao@lavafacil.app',
      'gabriel@lavafacil.app',
      'patricia@lavafacil.app',
      'caixa@lavafacil.app',
      'rafael@lavafacil.app',
      'adminb@lavafacil.app',
      'basico@lavafacil.app',
    ].includes(emailLower);

  // Usuários de auto-cadastro ou funcionários comuns já possuem perfil e empresa
  if (existingUserDoc && !isSeedAccount) {
    return false;
  }

  const rawUserSnap = await getDoc(doc(db, COL_USUARIOS, currentUser.uid)).catch(
    () => null
  );
  const rawExists = Boolean(rawUserSnap && rawUserSnap.exists());
  const rawData = rawExists ? rawUserSnap?.data() : undefined;
  const hasRawEmpresaId = Boolean(rawData?.empresaId);
  const hasExplicitMustChange = Boolean(
    rawData && typeof rawData.mustChangePassword === 'boolean'
  );
  const resolvedMustChange = hasExplicitMustChange
    ? Boolean(rawData?.mustChangePassword)
    : options?.mustChangePassword ?? false;

  if (!IS_DEMO_MODE_ENABLED) {
    if (isSuperEmail) {
      // Criação inicial do doc de Super Admin só é permitida nas regras quando o e-mail está verificado
      if (!rawExists) {
        if (emailLower !== PRIMARY_SUPER_ADMIN_EMAIL || !currentUser.emailVerified) {
          return false;
        }
        await setDoc(
          doc(db, COL_USUARIOS, currentUser.uid),
          superAdminToUsuarioDoc(currentUser.uid, {
            mustChangePassword: resolvedMustChange,
          })
        );
      } else if (existingUserDoc?.perfil === 'super_admin') {
        const needsMetadataSync =
          !hasRawEmpresaId ||
          existingUserDoc.nome === 'Super Administrador LavaFácil' ||
          existingUserDoc.nome === 'Super Administrador' ||
          existingUserDoc.email === LEGACY_SUPER_ADMIN_EMAIL ||
          !existingUserDoc.cpf;

        if (needsMetadataSync && !resolvedMustChange) {
          const seedSuper = createSuperAdminSeed();
          await updateDoc(
            doc(db, COL_USUARIOS, currentUser.uid),
            cleanFirestorePayload({
              nome: seedSuper.nome,
              cpf: seedSuper.cpf,
              email: seedSuper.email,
              telefone: seedSuper.telefone,
              cargo: seedSuper.cargo,
            })
          ).catch(() => {});
        }
      }

      if (!resolvedMustChange) {
        await ensureSuperAdminCompanyInFirestore().catch(() => {});
      }
    }
    return false;
  }

  if (isSuperEmail && !rawExists) {
    if (emailLower !== PRIMARY_SUPER_ADMIN_EMAIL || !currentUser.emailVerified) {
      return false;
    }
    await setDoc(
      doc(db, COL_USUARIOS, currentUser.uid),
      superAdminToUsuarioDoc(currentUser.uid, {
        mustChangePassword: resolvedMustChange,
      })
    ).catch(() => {});
    if (resolvedMustChange) {
      return false;
    }
  }

  if (isSuperEmail && resolvedMustChange) {
    return false;
  }

  if (existingUserDoc && isSeedAccount && hasRawEmpresaId) {
    if (existingUserDoc.perfil === 'super_admin') {
      const [empA, empC, operadoraSnap] = await Promise.all([
        fetchEmpresaDocById(SEED_EMPRESA_A_ID),
        fetchEmpresaDocById(SEED_EMPRESA_C_ID),
        getDoc(doc(db, COL_PLATAFORMA_CONFIG, DOC_PERFIL_OPERADORA)).catch(() => null),
      ]);
      if (
        (existingUserDoc.nome === 'Super Administrador LavaFácil' ||
          existingUserDoc.nome === 'Super Administrador' ||
          existingUserDoc.email === LEGACY_SUPER_ADMIN_EMAIL ||
          !existingUserDoc.cpf) &&
        !resolvedMustChange
      ) {
        const seedSuper = createSuperAdminSeed();
        await updateDoc(
          doc(db, COL_USUARIOS, currentUser.uid),
          cleanFirestorePayload({
            nome: seedSuper.nome,
            cpf: seedSuper.cpf,
            email: seedSuper.email,
            telefone: seedSuper.telefone,
            cargo: seedSuper.cargo,
          })
        ).catch(() => {});
      }
      if (!operadoraSnap || !operadoraSnap.exists()) {
        await setDoc(
          doc(db, COL_PLATAFORMA_CONFIG, DOC_PERFIL_OPERADORA),
          superAdminCompanyToDoc(createSuperAdminCompanySeed())
        ).catch(() => {});
      }
      if (empA && empC) return false;
    } else {
      const emp = await fetchEmpresaDocById(existingUserDoc.empresaId);
      if (emp) return false;
    }
  }

  const seed = createInitialSeedState();
  const basicoSeed = createBasicoSeedState();
  const empresasSeed = createInitialEmpresasSeed();
  const seedAdminB = createSeedAdminBProfile();
  const seedAdminBasico = createSeedAdminBasicoProfile();
  const superAdminSeed = createSuperAdminSeed();

  const secondaryName = `SeedSaaS_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const secondaryApp = initializeApp(resolvedConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb = resolvedDatabaseId
    ? getFirestore(secondaryApp, resolvedDatabaseId)
    : getFirestore(secondaryApp);

  try {
    const uidMap: Record<string, string> = {};

    const superEmail = isSuperEmail
      ? emailLower
      : LEGACY_SUPER_ADMIN_EMAIL;
    const superUid = await resolveOrCreateAuthUid(
      secondaryAuth,
      superEmail,
      '123456',
      currentUser
    );

    const adminEmail = usernameToFirebaseEmail(seed.adminProfile.username);
    const adminUid = await resolveOrCreateAuthUid(
      secondaryAuth,
      adminEmail,
      '123456',
      currentUser
    );
    if (adminUid) {
      uidMap[seed.adminProfile.id] = adminUid;
    }

    for (const member of seed.staff) {
      const memberEmail = usernameToFirebaseEmail(member.username);
      const memberUid = await resolveOrCreateAuthUid(
        secondaryAuth,
        memberEmail,
        '123456',
        currentUser
      );
      if (memberUid) {
        uidMap[member.id] = memberUid;
      }
    }

    const adminBEmail = usernameToFirebaseEmail(seedAdminB.username);
    const adminBUid = await resolveOrCreateAuthUid(
      secondaryAuth,
      adminBEmail,
      '123456',
      currentUser
    );

    const basicoEmail = usernameToFirebaseEmail(seedAdminBasico.username);
    const basicoUid = await resolveOrCreateAuthUid(
      secondaryAuth,
      basicoEmail,
      '123456',
      currentUser
    );

    const mappedSeed = buildSeedStateWithMappedUids(seed, uidMap);
    const mappedBasicoSeed = buildSeedStateWithMappedUids(
      basicoSeed,
      basicoUid ? { [seedAdminBasico.id]: basicoUid } : {}
    );

    // 1. Autentica como Super Admin para criar perfil mestre, empresas e usuários
    if (!superUid) {
      return false;
    }

    let superDb: Firestore = db;
    if (currentUser.uid !== superUid) {
      const superCred = await signInWithEmailAndPassword(
        secondaryAuth,
        superEmail,
        '123456'
      );
      await superCred.user.getIdToken(true);
      superDb = secondaryDb;
    }

    await setDoc(
      doc(superDb, COL_USUARIOS, superUid),
      superAdminToUsuarioDoc(superUid, {
        mustChangePassword: superEmail === PRIMARY_SUPER_ADMIN_EMAIL,
      })
    );

    const operadoraSnap = await getDoc(
      doc(superDb, COL_PLATAFORMA_CONFIG, DOC_PERFIL_OPERADORA)
    ).catch(() => null);
    if (!operadoraSnap || !operadoraSnap.exists()) {
      await setDoc(
        doc(superDb, COL_PLATAFORMA_CONFIG, DOC_PERFIL_OPERADORA),
        superAdminCompanyToDoc(createSuperAdminCompanySeed())
      ).catch(() => {});
    }

    const empAModel = empresasSeed.find((e) => e.id === SEED_EMPRESA_A_ID)!;
    const empBModel = empresasSeed.find((e) => e.id === SEED_EMPRESA_B_ID)!;
    const empCModel = empresasSeed.find((e) => e.id === SEED_EMPRESA_C_ID)!;

    const empARecord: EmpresaRecord = {
      ...empAModel,
      ownerUid: mappedSeed.adminProfile.id,
    };
    const empBRecord: EmpresaRecord = {
      ...empBModel,
      ownerUid: adminBUid || seedAdminB.id,
    };
    const empCRecord: EmpresaRecord = {
      ...empCModel,
      ownerUid: basicoUid || seedAdminBasico.id,
    };

    const empASnap = await getDoc(doc(superDb, COL_EMPRESAS, empARecord.id)).catch(
      () => null
    );
    if (!empASnap || !empASnap.exists()) {
      await setDoc(
        doc(superDb, COL_EMPRESAS, empARecord.id),
        empresaToDoc(empARecord)
      );
    } else {
      const dataA = empASnap.data() as Record<string, unknown>;
      const rawPlano = String(dataA?.plano || '');
      if (
        (rawPlano !== 'patio_organizado' && rawPlano !== 'gestao_total') ||
        !('dueAt' in dataA)
      ) {
        const parsedA = parseEmpresaSnapshot(empASnap.id, dataA);
        await setDoc(doc(superDb, COL_EMPRESAS, empARecord.id), empresaToDoc(parsedA));
      }
    }

    const empBSnap = await getDoc(doc(superDb, COL_EMPRESAS, empBRecord.id)).catch(
      () => null
    );
    if (!empBSnap || !empBSnap.exists()) {
      await setDoc(
        doc(superDb, COL_EMPRESAS, empBRecord.id),
        empresaToDoc(empBRecord)
      );
    } else {
      const dataB = empBSnap.data() as Record<string, unknown>;
      const rawPlano = String(dataB?.plano || '');
      if (
        (rawPlano !== 'patio_organizado' && rawPlano !== 'gestao_total') ||
        !('dueAt' in dataB)
      ) {
        const parsedB = parseEmpresaSnapshot(empBSnap.id, dataB);
        await setDoc(doc(superDb, COL_EMPRESAS, empBRecord.id), empresaToDoc(parsedB));
      }
    }

    const empCSnap = await getDoc(doc(superDb, COL_EMPRESAS, empCRecord.id)).catch(
      () => null
    );
    if (!empCSnap || !empCSnap.exists()) {
      await setDoc(
        doc(superDb, COL_EMPRESAS, empCRecord.id),
        empresaToDoc(empCRecord)
      );
    } else {
      const dataC = empCSnap.data() as Record<string, unknown>;
      if (!('dueAt' in dataC)) {
        const parsedC = parseEmpresaSnapshot(empCSnap.id, dataC);
        await setDoc(doc(superDb, COL_EMPRESAS, empCRecord.id), empresaToDoc(parsedC));
      }
    }

    // Usuários da Empresa A (admin + equipe), Empresa B (adminb) e Empresa C (basico)
    await setDoc(
      doc(superDb, COL_USUARIOS, mappedSeed.adminProfile.id),
      adminToUsuarioDoc(mappedSeed.adminProfile, SEED_EMPRESA_A_ID)
    );
    for (const member of mappedSeed.staff) {
      await setDoc(
        doc(superDb, COL_USUARIOS, member.id),
        staffToUsuarioDoc(member, SEED_EMPRESA_A_ID)
      );
    }
    if (adminBUid) {
      await setDoc(
        doc(superDb, COL_USUARIOS, adminBUid),
        adminToUsuarioDoc(
          { ...seedAdminB, id: adminBUid },
          SEED_EMPRESA_B_ID
        )
      );
    }
    if (basicoUid) {
      await setDoc(
        doc(superDb, COL_USUARIOS, basicoUid),
        adminToUsuarioDoc(
          { ...seedAdminBasico, id: basicoUid },
          SEED_EMPRESA_C_ID
        )
      );
    }

    // 2. Autentica como Admin da Empresa A para popular dados operacionais isolados
    let adminADb: Firestore = db;
    if (adminUid && currentUser.uid !== adminUid) {
      const adminACred = await signInWithEmailAndPassword(
        secondaryAuth,
        adminEmail,
        '123456'
      ).catch(() => null);
      if (adminACred) {
        await adminACred.user.getIdToken(true);
      }
      adminADb = secondaryDb;
    }

    const configASnap = await getDoc(
      doc(adminADb, COL_EMPRESA_CONFIG, SEED_EMPRESA_A_ID)
    ).catch(() => null);
    if (!configASnap || !configASnap.exists()) {
      const batchA = writeTenantSeedOperationalBatch(
        adminADb,
        mappedSeed,
        SEED_EMPRESA_A_ID
      );
      await batchA.commit();
    }

    // 3. Configuração inicial da Empresa B (ainda aguardando aprovação)
    if (adminBUid) {
      let adminBDb: Firestore = db;
      if (currentUser.uid !== adminBUid) {
        const adminBCred = await signInWithEmailAndPassword(
          secondaryAuth,
          adminBEmail,
          '123456'
        ).catch(() => null);
        if (adminBCred) {
          await adminBCred.user.getIdToken(true);
        }
        adminBDb = secondaryDb;
      }
      const emptyB = createEmptyTenantState(empBRecord, {
        ...seedAdminB,
        id: adminBUid,
      });
      await setDoc(
        doc(adminBDb, COL_EMPRESA_CONFIG, SEED_EMPRESA_B_ID),
        buildEmpresaConfigPayload(
          SEED_EMPRESA_B_ID,
          emptyB.shopSettings,
          emptyB.serviceCatalog,
          emptyB.paymentFees
        )
      ).catch(() => {});
    }

    // 4. Dados operacionais iniciais da Empresa C (Pátio Express - ativa no plano básico)
    if (basicoUid) {
      let basicoDb: Firestore = db;
      if (currentUser.uid !== basicoUid) {
        const basicoCred = await signInWithEmailAndPassword(
          secondaryAuth,
          basicoEmail,
          '123456'
        ).catch(() => null);
        if (basicoCred) {
          await basicoCred.user.getIdToken(true);
        }
        basicoDb = secondaryDb;
      }
      const configCSnap = await getDoc(
        doc(basicoDb, COL_EMPRESA_CONFIG, SEED_EMPRESA_C_ID)
      ).catch(() => null);
      if (!configCSnap || !configCSnap.exists()) {
        const batchC = writeTenantSeedOperationalBatch(
          basicoDb,
          mappedBasicoSeed,
          SEED_EMPRESA_C_ID
        );
        await batchC.commit().catch(() => {});
      }
    }

    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      handleFirestoreError(error, OperationType.WRITE, COL_EMPRESAS);
    }
    throw error;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export async function registerEmpresaAndOwnerInFirestore(params: {
  empresa: EmpresaRecord;
  adminProfile: AdminProfile;
}): Promise<void> {
  if (!db) return;
  const { empresa, adminProfile } = params;
  try {
    await setDoc(
      doc(db, COL_EMPRESAS, empresa.id),
      empresaToDoc(empresa, { includeDueAt: false })
    );
    await setDoc(
      doc(db, COL_USUARIOS, adminProfile.id),
      adminToUsuarioDoc(adminProfile, empresa.id)
    );
    const emptyTenant = createEmptyTenantState(empresa, adminProfile);
    await setDoc(
      doc(db, COL_EMPRESA_CONFIG, empresa.id),
      buildEmpresaConfigPayload(
        empresa.id,
        emptyTenant.shopSettings,
        emptyTenant.serviceCatalog,
        emptyTenant.paymentFees
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COL_EMPRESAS}/${empresa.id}`);
  }
}

export async function createEmpresaBySuperAdminInFirestore(params: {
  empresa: EmpresaRecord;
  adminProfile: AdminProfile;
  logoDataUrl?: string;
}): Promise<void> {
  if (!db) return;
  const { empresa, adminProfile, logoDataUrl } = params;
  try {
    const batch = writeBatch(db);
    const shouldIncludeDueAt =
      empresa.status === 'ativo' &&
      empresa.assinaturaStatusPagamento !== 'isento';

    batch.set(
      doc(db, COL_EMPRESAS, empresa.id),
      empresaToDoc(empresa, { includeDueAt: shouldIncludeDueAt })
    );
    batch.set(
      doc(db, COL_USUARIOS, adminProfile.id),
      adminToUsuarioDoc(adminProfile, empresa.id)
    );
    const emptyTenant = createEmptyTenantState(empresa, adminProfile, {
      logoDataUrl,
    });
    batch.set(
      doc(db, COL_EMPRESA_CONFIG, empresa.id),
      buildEmpresaConfigPayload(
        empresa.id,
        emptyTenant.shopSettings,
        emptyTenant.serviceCatalog,
        emptyTenant.paymentFees
      )
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_EMPRESAS}/${empresa.id}`
    );
  }
}

export async function updateEmpresaInFirestore(empresa: EmpresaRecord) {
  if (!db) return;
  try {
    await setDoc(doc(db, COL_EMPRESAS, empresa.id), empresaToDoc(empresa));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COL_EMPRESAS}/${empresa.id}`);
  }
}

export async function syncEmpresaDueAtInFirestore(
  empresa: EmpresaRecord
): Promise<void> {
  if (!db || !empresa.id) return;
  try {
    await updateDoc(doc(db, COL_EMPRESAS, empresa.id), {
      dueAt: resolveEmpresaDueAtTimestamp(empresa),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${COL_EMPRESAS}/${empresa.id}`
      );
    }
  }
}

export async function resetFirestoreToDemoData(
  currentState: LavaFacilState,
  currentAdminUser: User | null,
  empresaId: string
): Promise<void> {
  if (!db || !currentAdminUser || empresaId !== SEED_EMPRESA_A_ID) return;
  try {
    const deleteBatch = writeBatch(db);
    for (const v of currentState.vehicles) {
      deleteBatch.delete(doc(db, COL_CLIENTES_VEICULOS, v.id));
    }
    for (const o of currentState.orders) {
      deleteBatch.delete(doc(db, COL_ATENDIMENTOS, o.id));
    }
    for (const t of currentState.transactions) {
      deleteBatch.delete(doc(db, COL_FINANCEIRO, t.id));
    }
    for (const i of currentState.inventory) {
      deleteBatch.delete(doc(db, COL_ESTOQUE, i.id));
    }
    for (const m of currentState.staffMessages) {
      deleteBatch.delete(doc(db, COL_MENSAGENS, m.id));
    }
    await deleteBatch.commit();

    const seed = createInitialSeedState();
    const uidMap: Record<string, string> = {
      [seed.adminProfile.id]: currentAdminUser.uid,
    };
    const joaoMatch = currentState.staff.find((s) => s.username === 'joao');
    const gabrielMatch = currentState.staff.find((s) => s.username === 'gabriel');
    const patriciaMatch = currentState.staff.find((s) => s.username === 'patricia');
    const caixaMatch = currentState.staff.find((s) => s.username === 'caixa');
    const rafaelMatch = currentState.staff.find((s) => s.username === 'rafael');
    if (joaoMatch) uidMap['stf-1'] = joaoMatch.id;
    if (gabrielMatch) uidMap['stf-2'] = gabrielMatch.id;
    if (patriciaMatch) uidMap['stf-3'] = patriciaMatch.id;
    if (caixaMatch) uidMap['stf-caixa-1'] = caixaMatch.id;
    if (rafaelMatch) uidMap['stf-4'] = rafaelMatch.id;

    const mappedSeed = buildSeedStateWithMappedUids(seed, uidMap);
    const seedBatch = writeTenantSeedOperationalBatch(db, mappedSeed, empresaId);
    await seedBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COL_EMPRESA_CONFIG}/${empresaId}`);
  }
}

export async function saveEmpresaConfigToFirestore(
  empresaId: string,
  shopSettings: ShopSettings,
  serviceCatalog: ServiceCatalogItem[],
  paymentFees: PaymentFeesConfig
) {
  if (!db || !empresaId) return;
  try {
    await setDoc(
      doc(db, COL_EMPRESA_CONFIG, empresaId),
      buildEmpresaConfigPayload(empresaId, shopSettings, serviceCatalog, paymentFees)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_EMPRESA_CONFIG}/${empresaId}`
    );
  }
}

export async function saveUsuarioToFirestore(
  payload:
    | ReturnType<typeof adminToUsuarioDoc>
    | ReturnType<typeof staffToUsuarioDoc>,
  id: string
) {
  if (!db) return;
  try {
    await setDoc(doc(db, COL_USUARIOS, id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COL_USUARIOS}/${id}`);
  }
}

export async function deleteUsuarioFromFirestore(id: string) {
  if (!db) return;
  try {
    await deleteDoc(doc(db, COL_USUARIOS, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${COL_USUARIOS}/${id}`);
  }
}

export async function completeUsuarioMandatoryPasswordChangeInFirestore(
  uid: string
) {
  if (!db || !uid) return;
  try {
    await updateDoc(doc(db, COL_USUARIOS, uid), {
      mustChangePassword: false,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COL_USUARIOS}/${uid}`);
  }
}

export async function setStaffMustChangePasswordInFirestore(uid: string) {
  if (!db || !uid) return;
  try {
    await updateDoc(doc(db, COL_USUARIOS, uid), {
      mustChangePassword: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COL_USUARIOS}/${uid}`);
  }
}

export async function saveSuperAdminUsuarioProfileToFirestore(
  uid: string,
  params: {
    nome: string;
    cpf: string;
    email: string;
    telefone: string;
  }
) {
  if (!db || !uid) return;
  try {
    await updateDoc(
      doc(db, COL_USUARIOS, uid),
      cleanFirestorePayload({
        nome: params.nome.trim().slice(0, 120),
        cpf: params.cpf.trim().slice(0, 24),
        email: params.email.trim().slice(0, 140),
        telefone: params.telefone.trim().slice(0, 40),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COL_USUARIOS}/${uid}`);
  }
}

export async function saveClienteVeiculoToFirestore(
  vehicle: Vehicle,
  customer: Customer | undefined,
  empresaId: string
) {
  if (!db || !empresaId) return;
  try {
    await setDoc(
      doc(db, COL_CLIENTES_VEICULOS, vehicle.id),
      vehicleCustomerToDoc(vehicle, customer, empresaId)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_CLIENTES_VEICULOS}/${vehicle.id}`
    );
  }
}

export async function saveAtendimentoToFirestore(
  order: WashOrder,
  empresaId: string
) {
  if (!db || !empresaId) return;
  try {
    await setDoc(
      doc(db, COL_ATENDIMENTOS, order.id),
      orderToAtendimentoDoc(order, empresaId)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_ATENDIMENTOS}/${order.id}`
    );
  }
}

export async function saveTransactionToFirestore(
  trx: Transaction,
  empresaId: string
) {
  if (!db || !empresaId) return;
  try {
    await setDoc(
      doc(db, COL_FINANCEIRO, trx.id),
      transactionToFinanceiroDoc(trx, empresaId)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_FINANCEIRO}/${trx.id}`
    );
  }
}

export interface OrderTransactionResult {
  ok: boolean;
  conflict?: boolean;
  error?: string;
  latestOrder?: WashOrder;
}

export async function updateAtendimentoTransactional(params: {
  orderId: string;
  empresaId: string;
  expectedVersion: number;
  requireNonTerminal?: boolean;
  updater: (current: WashOrder) => WashOrder;
}): Promise<OrderTransactionResult> {
  if (!db || !params.empresaId) return { ok: true };
  let activeOpType: OperationType = OperationType.GET;
  let debugMeta: Record<string, unknown> | null = null;
  try {
    const orderRef = doc(db, COL_ATENDIMENTOS, params.orderId);
    return await runTransaction(db, async (tx) => {
      activeOpType = OperationType.GET;
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        return {
          ok: false,
          conflict: true,
          error: 'Atendimento não encontrado na nuvem.',
        };
      }
      const rawData = snap.data() as Record<string, unknown>;
      if (String(rawData.empresaId || '') !== params.empresaId) {
        return {
          ok: false,
          conflict: true,
          error: 'Atendimento não pertence à empresa ativa.',
        };
      }
      const serverOrder = parseAtendimentoSnap(
        snap.id,
        rawData,
        params.empresaId
      );
      if (
        serverOrder.status === 'Estornado' ||
        serverOrder.status === 'Cancelado' ||
        (params.requireNonTerminal && serverOrder.status === 'Concluído')
      ) {
        return {
          ok: false,
          conflict: true,
          error:
            serverOrder.status === 'Estornado'
              ? 'Este atendimento foi estornado e não pode ser alterado.'
              : serverOrder.status === 'Cancelado'
              ? 'Este atendimento foi cancelado e não pode ser alterado.'
              : 'Este atendimento já foi concluído por outro aparelho.',
          latestOrder: serverOrder,
        };
      }
      const serverVersion = serverOrder.version ?? 1;
      if (serverVersion !== params.expectedVersion) {
        return {
          ok: false,
          conflict: true,
          error:
            'Este atendimento acabou de ser atualizado por outro aparelho.',
          latestOrder: serverOrder,
        };
      }
      if (
        !isValidFirestoreId(serverOrder.id) ||
        !isValidFirestoreId(serverOrder.vehicleId) ||
        !isValidFirestoreId(serverOrder.customerId) ||
        typeof rawData.createdAt !== 'string' ||
        rawData.createdAt.length < 1 ||
        rawData.createdAt.length > 64
      ) {
        return {
          ok: false,
          conflict: true,
          error:
            'Os dados base deste atendimento estão inconsistentes na nuvem. Recarregue a página ou revise o registro no banco.',
          latestOrder: serverOrder,
        };
      }
      const updated = params.updater(serverOrder);
      if (updated === serverOrder) {
        return { ok: true, latestOrder: serverOrder };
      }
      const rawVersion =
        typeof rawData.version === 'number' &&
        Number.isFinite(rawData.version) &&
        rawData.version >= 1
          ? rawData.version
          : 1;
      const nextOrder: WashOrder = {
        ...updated,
        id: serverOrder.id,
        empresaId: params.empresaId,
        createdAt: serverOrder.createdAt,
        version: Math.max(serverVersion + 1, rawVersion + 1),
        updatedAt: new Date().toISOString(),
      };
      const payload = orderToAtendimentoDoc(
        nextOrder,
        params.empresaId,
        rawData
      );
      debugMeta = {
        orderId: params.orderId,
        existingStatus: rawData.status,
        incomingStatus: payload.status,
        existingVersion: rawData.version ?? null,
        incomingVersion: payload.version ?? null,
        idEqual: payload.id === rawData.id,
        empresaEqual: payload.empresaId === rawData.empresaId,
        createdAtEqual: payload.createdAt === rawData.createdAt,
        plateEqual: payload.plate === rawData.plate,
        vehicleEqual: payload.vehicleId === rawData.vehicleId,
        customerEqual: payload.customerId === rawData.customerId,
        serviceTypeEqual: payload.serviceType === rawData.serviceType,
        priceExisting: typeof rawData.price === 'number' ? rawData.price : null,
        priceIncoming: typeof payload.price === 'number' ? payload.price : null,
        hasStaffId: 'staffId' in payload,
        serviceTypeLen:
          typeof payload.serviceType === 'string'
            ? payload.serviceType.length
            : 0,
        notesLen: typeof payload.notes === 'string' ? payload.notes.length : 0,
      };
      activeOpType = OperationType.UPDATE;
      tx.set(orderRef, payload);
      return { ok: true, latestOrder: nextOrder };
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (
      debugMeta &&
      (msg.includes('permission') || msg.includes('insufficient'))
    ) {
      console.warn('Order update rule diagnostic:', JSON.stringify(debugMeta));
    }
    handleFirestoreError(
      error,
      activeOpType,
      `${COL_ATENDIMENTOS}/${params.orderId}`
    );
  }
}

export async function completeAtendimentoTransactional(params: {
  order: WashOrder;
  transactions: Transaction[];
  empresaId: string;
  expectedVersion: number;
}): Promise<OrderTransactionResult> {
  if (!db || !params.empresaId) return { ok: true, latestOrder: params.order };
  const firestore = db;
  let activeWritePath = `${COL_ATENDIMENTOS}/${params.order.id}`;
  try {
    const orderRef = doc(firestore, COL_ATENDIMENTOS, params.order.id);
    return await runTransaction(firestore, async (tx) => {
      activeWritePath = `${COL_ATENDIMENTOS}/${params.order.id}`;
      const snap = await tx.get(orderRef);
      if (!snap.exists()) {
        return {
          ok: false,
          conflict: true,
          error: 'Atendimento não encontrado na nuvem.',
        };
      }
      const rawData = snap.data() as Record<string, unknown>;
      if (String(rawData.empresaId || '') !== params.empresaId) {
        return {
          ok: false,
          conflict: true,
          error: 'Atendimento não pertence à empresa ativa.',
        };
      }
      const serverOrder = parseAtendimentoSnap(
        snap.id,
        rawData,
        params.empresaId
      );
      if (
        serverOrder.status === 'Concluído' ||
        serverOrder.status === 'Estornado' ||
        serverOrder.status === 'Cancelado'
      ) {
        return {
          ok: false,
          conflict: true,
          error:
            serverOrder.status === 'Estornado'
              ? 'Este atendimento foi estornado por um administrador.'
              : serverOrder.status === 'Cancelado'
              ? 'Este atendimento foi cancelado porque o cliente desistiu.'
              : 'Este atendimento já foi concluído e pago em outro aparelho.',
          latestOrder: serverOrder,
        };
      }
      const serverVersion = serverOrder.version ?? 1;
      if (serverVersion !== params.expectedVersion) {
        return {
          ok: false,
          conflict: true,
          error:
            'Este atendimento foi atualizado em outro aparelho antes do recebimento.',
          latestOrder: serverOrder,
        };
      }
      const finalOrder: WashOrder = {
        ...serverOrder,
        price: params.order.price,
        grossAmount: params.order.grossAmount,
        cardFeePercent: params.order.cardFeePercent,
        cardFeeAmount: params.order.cardFeeAmount,
        netAmount: params.order.netAmount,
        installments: params.order.installments,
        discountAmount: params.order.discountAmount,
        discountAuthorizedBy: params.order.discountAuthorizedBy,
        status: 'Concluído',
        paymentMethod: params.order.paymentMethod,
        staffId: params.order.staffId,
        commissionPercent: params.order.commissionPercent,
        commissionPaid: params.order.commissionPaid,
        commissionSettled: params.order.commissionSettled,
        notes: params.order.notes,
        statusChangedAt: params.order.statusChangedAt,
        completedAt: params.order.completedAt,
        updatedAt: params.order.completedAt || new Date().toISOString(),
        updatedByName: params.order.updatedByName,
        completedByName: params.order.completedByName,
        id: serverOrder.id,
        empresaId: params.empresaId,
        createdAt: serverOrder.createdAt,
        version: Math.max(
          serverVersion + 1,
          (typeof rawData.version === 'number' &&
          Number.isFinite(rawData.version) &&
          rawData.version >= 1
            ? rawData.version
            : 1) + 1
        ),
      };
      activeWritePath = `${COL_ATENDIMENTOS}/${params.order.id}`;
      tx.set(
        orderRef,
        orderToAtendimentoDoc(finalOrder, params.empresaId, rawData)
      );
      for (const trx of params.transactions) {
        activeWritePath = `${COL_FINANCEIRO}/${trx.id}`;
        tx.set(
          doc(firestore, COL_FINANCEIRO, trx.id),
          transactionToFinanceiroDoc(trx, params.empresaId)
        );
      }
      return { ok: true, latestOrder: finalOrder };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, activeWritePath);
  }
}

export async function refundAtendimentoTransactional(params: {
  orderId: string;
  empresaId: string;
  expectedVersion: number;
  reason: string;
  refundedByName: string;
  refundedAt: string;
  refundTransaction: Transaction;
  commissionTrxIdsToDelete: string[];
}): Promise<OrderTransactionResult> {
  if (!db || !params.empresaId) return { ok: true };
  const firestore = db;
  let activeWritePath = `${COL_ATENDIMENTOS}/${params.orderId}`;
  try {
    const orderRef = doc(firestore, COL_ATENDIMENTOS, params.orderId);
    const uniqueComIds = Array.from(
      new Set([`trx-com-${params.orderId}`, ...params.commissionTrxIdsToDelete])
    ).filter(Boolean);
    const comRefs = uniqueComIds.map((id) => doc(firestore, COL_FINANCEIRO, id));

    return await runTransaction(firestore, async (tx) => {
      activeWritePath = `${COL_ATENDIMENTOS}/${params.orderId}`;
      const orderSnap = await tx.get(orderRef);
      const comSnaps = await Promise.all(comRefs.map((ref) => tx.get(ref)));

      if (!orderSnap.exists()) {
        return {
          ok: false,
          conflict: true,
          error: 'Atendimento não encontrado na nuvem.',
        };
      }

      const rawOrderData = orderSnap.data() as Record<string, unknown>;
      if (String(rawOrderData.empresaId || '') !== params.empresaId) {
        return {
          ok: false,
          conflict: true,
          error: 'Atendimento não pertence à empresa ativa.',
        };
      }

      const serverOrder = parseAtendimentoSnap(
        orderSnap.id,
        rawOrderData,
        params.empresaId
      );

      if (serverOrder.status === 'Estornado') {
        return {
          ok: false,
          conflict: true,
          error: 'Este atendimento já foi estornado anteriormente.',
          latestOrder: serverOrder,
        };
      }
      if (serverOrder.status !== 'Concluído') {
        return {
          ok: false,
          conflict: true,
          error: 'Somente lavagens já concluídas e pagas podem ser estornadas.',
          latestOrder: serverOrder,
        };
      }

      const serverVersion = serverOrder.version ?? 1;
      if (serverVersion !== params.expectedVersion) {
        return {
          ok: false,
          conflict: true,
          error:
            'Este atendimento foi atualizado em outro aparelho. Tente novamente.',
          latestOrder: serverOrder,
        };
      }

      const refundedOrder: WashOrder = {
        ...serverOrder,
        id: serverOrder.id,
        empresaId: params.empresaId,
        createdAt: serverOrder.createdAt,
        status: 'Estornado',
        commissionPaid: false,
        commissionSettled: false,
        refundedAt: params.refundedAt,
        refundedByName: params.refundedByName,
        refundReason: params.reason,
        statusChangedAt: params.refundedAt,
        updatedAt: params.refundedAt,
        updatedByName: params.refundedByName,
        version: serverVersion + 1,
      };

      activeWritePath = `${COL_ATENDIMENTOS}/${params.orderId}`;
      tx.set(
        orderRef,
        orderToAtendimentoDoc(refundedOrder, params.empresaId, rawOrderData)
      );
      activeWritePath = `${COL_FINANCEIRO}/${params.refundTransaction.id}`;
      tx.set(
        doc(firestore, COL_FINANCEIRO, params.refundTransaction.id),
        transactionToFinanceiroDoc(params.refundTransaction, params.empresaId)
      );

      for (const comSnap of comSnaps) {
        if (
          comSnap.exists() &&
          comSnap.data()?.empresaId === params.empresaId &&
          comSnap.data()?.category === 'Comissão / Equipe'
        ) {
          activeWritePath = `${COL_FINANCEIRO}/${comSnap.id}`;
          tx.delete(comSnap.ref);
        }
      }

      return { ok: true, latestOrder: refundedOrder };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, activeWritePath);
  }
}

export async function saveConclusaoAtendimentoToFirestore(
  order: WashOrder,
  transactions: Transaction[],
  empresaId: string
) {
  if (!db || !empresaId) return;
  try {
    await setDoc(
      doc(db, COL_ATENDIMENTOS, order.id),
      orderToAtendimentoDoc(order, empresaId)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_ATENDIMENTOS}/${order.id}`
    );
    return;
  }

  if (transactions.length === 0) return;

  try {
    const batch = writeBatch(db);
    for (const trx of transactions) {
      batch.set(
        doc(db, COL_FINANCEIRO, trx.id),
        transactionToFinanceiroDoc(trx, empresaId)
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_FINANCEIRO}/${transactions.map((t) => t.id).join(',')}`
    );
  }
}

export async function saveInventoryItemToFirestore(
  item: InventoryItem,
  empresaId: string
) {
  if (!db || !empresaId) return;
  try {
    await setDoc(
      doc(db, COL_ESTOQUE, item.id),
      inventoryToEstoqueDoc(item, empresaId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COL_ESTOQUE}/${item.id}`);
  }
}

export async function saveMensagemToFirestore(
  msg: StaffMessage,
  empresaId: string
) {
  if (!db || !empresaId) return;
  try {
    await setDoc(
      doc(db, COL_MENSAGENS, msg.id),
      messageToAlertaDoc(msg, empresaId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COL_MENSAGENS}/${msg.id}`);
  }
}

export async function markMensagemReadInFirestore(
  msg: StaffMessage,
  readAt: string,
  empresaId: string
) {
  if (!db || !empresaId) return;
  if (msg.empresaId && msg.empresaId !== empresaId) return;
  try {
    await updateDoc(doc(db, COL_MENSAGENS, msg.id), {
      readAt,
      lida: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COL_MENSAGENS}/${msg.id}`);
  }
}

export function subscribeToAllEmpresas(callbacks: {
  onEmpresas: (list: EmpresaRecord[]) => void;
  onInitialReady: () => void;
  onSyncStatus: (connected: boolean) => void;
}): () => void {
  if (!db) {
    callbacks.onSyncStatus(false);
    callbacks.onInitialReady();
    return () => {};
  }

  let initialDone = false;
  return onSnapshot(
    query(collection(db, COL_EMPRESAS), limit(200)),
    (snap) => {
      const list: EmpresaRecord[] = [];
      snap.forEach((docSnap) => {
        list.push(
          parseEmpresaSnapshot(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          )
        );
      });
      list.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      callbacks.onEmpresas(list);
      callbacks.onSyncStatus(true);
      if (!initialDone) {
        initialDone = true;
        callbacks.onInitialReady();
      }
    },
    (error) => {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('insufficient')) {
        handleFirestoreError(error, OperationType.LIST, COL_EMPRESAS);
      }
      callbacks.onSyncStatus(false);
      if (!initialDone) {
        initialDone = true;
        callbacks.onInitialReady();
      }
    }
  );
}

export function subscribeToSingleEmpresa(
  empresaId: string,
  callbacks: {
    onEmpresa: (empresa: EmpresaRecord | null) => void;
    onSyncStatus: (connected: boolean) => void;
  }
): () => void {
  if (!db || !empresaId) return () => {};
  return onSnapshot(
    doc(db, COL_EMPRESAS, empresaId),
    (snap) => {
      if (snap.exists()) {
        callbacks.onEmpresa(
          parseEmpresaSnapshot(snap.id, snap.data() as Record<string, unknown>)
        );
      } else {
        callbacks.onEmpresa(null);
      }
      callbacks.onSyncStatus(true);
    },
    (error) => {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('insufficient')) {
        handleFirestoreError(error, OperationType.GET, `${COL_EMPRESAS}/${empresaId}`);
      }
      callbacks.onSyncStatus(false);
    }
  );
}

export function subscribeToAllUsuariosForSuperAdmin(callbacks: {
  onUsuarios: (list: UsuarioPerfilDoc[]) => void;
  onSyncStatus?: (connected: boolean) => void;
}): () => void {
  if (!db) return () => {};
  return onSnapshot(
    query(collection(db, COL_USUARIOS), limit(500)),
    (snap) => {
      const list: UsuarioPerfilDoc[] = [];
      snap.forEach((docSnap) => {
        list.push(
          parseUsuarioSnapshot(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          )
        );
      });
      callbacks.onUsuarios(list);
      callbacks.onSyncStatus?.(true);
    },
    (error) => {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('insufficient')) {
        handleFirestoreError(error, OperationType.LIST, COL_USUARIOS);
      }
      callbacks.onSyncStatus?.(false);
    }
  );
}

export function subscribeToPlatformAnnouncement(callbacks: {
  onAnnouncement: (announcement: PlatformAnnouncement | null) => void;
}): () => void {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, COL_PLATAFORMA_CONFIG, DOC_AVISO_GLOBAL),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onAnnouncement(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      callbacks.onAnnouncement({
        id: String(d.id || DOC_AVISO_GLOBAL),
        ativo: Boolean(d.ativo),
        mensagem: String(d.mensagem || ''),
        tipo: d.tipo === 'warning' ? 'warning' : 'info',
        updatedAt: String(d.updatedAt || new Date().toISOString()),
        updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
      });
    },
    () => {
      // Ignora silenciosamente se o usuário atual não tiver permissão (ex: empresa pendente/bloqueada)
    }
  );
}

export async function savePlatformAnnouncementToFirestore(
  announcement: PlatformAnnouncement
) {
  if (!db) return;
  try {
    await setDoc(
      doc(db, COL_PLATAFORMA_CONFIG, DOC_AVISO_GLOBAL),
      cleanFirestorePayload({
        id: DOC_AVISO_GLOBAL,
        ativo: Boolean(announcement.ativo),
        mensagem: announcement.mensagem.slice(0, 400),
        tipo: announcement.tipo === 'warning' ? 'warning' : 'info',
        updatedAt: announcement.updatedAt,
        updatedBy: announcement.updatedBy || undefined,
      })
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_PLATAFORMA_CONFIG}/${DOC_AVISO_GLOBAL}`
    );
  }
}

export function subscribeToSuperAdminCompany(callbacks: {
  onCompany: (company: SuperAdminCompanyProfile | null) => void;
}): () => void {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, COL_PLATAFORMA_CONFIG, DOC_PERFIL_OPERADORA),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onCompany(null);
        return;
      }
      callbacks.onCompany(
        parseSuperAdminCompanySnapshot(snap.data() as Record<string, unknown>)
      );
    },
    (error) => {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('insufficient')) {
        handleFirestoreError(
          error,
          OperationType.GET,
          `${COL_PLATAFORMA_CONFIG}/${DOC_PERFIL_OPERADORA}`
        );
      }
    }
  );
}

export async function saveSuperAdminCompanyToFirestore(
  profile: SuperAdminCompanyProfile
) {
  if (!db) return;
  try {
    await setDoc(
      doc(db, COL_PLATAFORMA_CONFIG, DOC_PERFIL_OPERADORA),
      superAdminCompanyToDoc(profile)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_PLATAFORMA_CONFIG}/${DOC_PERFIL_OPERADORA}`
    );
  }
}

export async function ensureSuperAdminCompanyInFirestore() {
  if (!db) return;
  try {
    const snap = await getDoc(
      doc(db, COL_PLATAFORMA_CONFIG, DOC_PERFIL_OPERADORA)
    ).catch(() => null);
    if (!snap || !snap.exists()) {
      await setDoc(
        doc(db, COL_PLATAFORMA_CONFIG, DOC_PERFIL_OPERADORA),
        superAdminCompanyToDoc(createSuperAdminCompanySeed())
      );
    }
  } catch {
    // Ignorado caso o Super Admin ainda esteja em mustChangePassword ou offline
  }
}

export interface PlatformBackupSnapshot {
  generatedAt: string;
  environment: {
    projectId: string;
    firestoreDatabaseId: string;
    mode: 'cloud' | 'local';
  };
  preservedOperatorProfile: SuperAdminCompanyProfile;
  platformAnnouncement: PlatformAnnouncement | null;
  empresas: EmpresaRecord[];
  usuarios: UsuarioPerfilDoc[];
}

export function buildPlatformBackupSnapshot(params: {
  mode: 'cloud' | 'local';
  superAdminCompany: SuperAdminCompanyProfile;
  platformAnnouncement: PlatformAnnouncement | null;
  empresas: EmpresaRecord[];
  usuarios: UsuarioPerfilDoc[];
}): PlatformBackupSnapshot {
  return {
    generatedAt: new Date().toISOString(),
    environment: {
      projectId: resolvedConfig.projectId || 'local',
      firestoreDatabaseId: resolvedDatabaseId || 'local',
      mode: params.mode,
    },
    preservedOperatorProfile: params.superAdminCompany,
    platformAnnouncement: params.platformAnnouncement,
    empresas: params.empresas,
    usuarios: params.usuarios,
  };
}

export interface ProductionCleanupResult {
  deletedEmpresas: string[];
  deletedConfigs: string[];
  deletedUsuarios: string[];
  deletedAvisoGlobal: boolean;
  skippedProtected: string[];
  errors: string[];
}

/**
 * Executa a limpeza segura de empresas e usuários de teste no Cloud Firestore
 * respeitando integralmente as regras de segurança vigentes (`firestore.rules`):
 * - Preserva obrigatoriamente qualquer documento `super_admin` e `plataforma_config/perfil_operadora`
 * - Remove apenas documentos das empresas selecionadas em `usuarios`, `empresa_config`, `empresas`
 *   e opcionalmente `plataforma_config/aviso_global`
 */
export async function cleanupTestEmpresasAndUsersInFirestore(params: {
  empresaIdsToDelete: string[];
  usuarios: UsuarioPerfilDoc[];
  deleteAvisoGlobal: boolean;
  currentSuperAdminUid?: string | null;
}): Promise<ProductionCleanupResult> {
  const result: ProductionCleanupResult = {
    deletedEmpresas: [],
    deletedConfigs: [],
    deletedUsuarios: [],
    deletedAvisoGlobal: false,
    skippedProtected: [],
    errors: [],
  };

  if (!db) {
    return result;
  }

  const targetEmpresaSet = new Set(
    params.empresaIdsToDelete.filter(
      (id) => id && id !== SEED_PLATFORM_EMPRESA_ID
    )
  );

  // 1. Remover usuários vinculados às empresas de teste (protegendo sempre Super Admin)
  for (const userDoc of params.usuarios) {
    const isProtectedSuperAdmin =
      userDoc.perfil === 'super_admin' ||
      userDoc.empresaId === SEED_PLATFORM_EMPRESA_ID ||
      isSuperAdminEmail(userDoc.email) ||
      (params.currentSuperAdminUid && userDoc.id === params.currentSuperAdminUid);

    if (isProtectedSuperAdmin) {
      if (targetEmpresaSet.has(userDoc.empresaId)) {
        result.skippedProtected.push(`usuarios/${userDoc.id}`);
      }
      continue;
    }

    if (!targetEmpresaSet.has(userDoc.empresaId)) {
      continue;
    }

    try {
      await deleteDoc(doc(db, COL_USUARIOS, userDoc.id));
      result.deletedUsuarios.push(userDoc.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      result.errors.push(`usuarios/${userDoc.id}: ${msg}`);
    }
  }

  // 2. Remover empresa_config/{empresaId} e empresas/{empresaId}
  for (const empId of targetEmpresaSet) {
    try {
      await deleteDoc(doc(db, COL_EMPRESA_CONFIG, empId));
      result.deletedConfigs.push(empId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      result.errors.push(`empresa_config/${empId}: ${msg}`);
    }

    try {
      await deleteDoc(doc(db, COL_EMPRESAS, empId));
      result.deletedEmpresas.push(empId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      result.errors.push(`empresas/${empId}: ${msg}`);
    }
  }

  // 3. Remover aviso_global de teste (se solicitado)
  if (params.deleteAvisoGlobal) {
    try {
      await deleteDoc(doc(db, COL_PLATAFORMA_CONFIG, DOC_AVISO_GLOBAL));
      result.deletedAvisoGlobal = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      result.errors.push(
        `${COL_PLATAFORMA_CONFIG}/${DOC_AVISO_GLOBAL}: ${msg}`
      );
    }
  }

  return result;
}

export function leadWhatsappToDoc(lead: WhatsAppLeadRecord) {
  const cleanCnpj = lead.cnpj ? lead.cnpj.trim().slice(0, 32) : '';
  return cleanFirestorePayload({
    id: lead.id,
    nomeLavaJato: lead.nomeLavaJato.trim().slice(0, 140),
    cnpj: cleanCnpj ? cleanCnpj : null,
    whatsapp: lead.whatsapp.trim().slice(0, 40),
    email: lead.email.trim().slice(0, 140),
    plano: normalizeEmpresaPlan(lead.plano),
    aceitouTermosPrivacidade: true,
    dataAceite: lead.dataAceite,
    origem: 'whatsapp_landing',
    statusLead: lead.statusLead,
    criadoEm: lead.criadoEm,
  });
}

export function parseLeadWhatsappSnapshot(
  docId: string,
  d: Record<string, unknown>
): WhatsAppLeadRecord {
  const rawStatus = String(d.statusLead || 'aguardando');
  const statusLead: WhatsAppLeadStatus =
    rawStatus === 'em_andamento' || rawStatus === 'convertido'
      ? rawStatus
      : 'aguardando';

  return {
    id: String(d.id || docId),
    nomeLavaJato: String(d.nomeLavaJato || ''),
    cnpj: typeof d.cnpj === 'string' && d.cnpj.trim() ? d.cnpj.trim() : null,
    whatsapp: String(d.whatsapp || ''),
    email: String(d.email || ''),
    plano: normalizeEmpresaPlan(typeof d.plano === 'string' ? d.plano : undefined),
    aceitouTermosPrivacidade: Boolean(d.aceitouTermosPrivacidade),
    dataAceite: String(d.dataAceite || d.criadoEm || new Date().toISOString()),
    origem: 'whatsapp_landing',
    statusLead,
    criadoEm: String(d.criadoEm || new Date().toISOString()),
    atualizadoEm: d.atualizadoEm ? String(d.atualizadoEm) : undefined,
    empresaConvertidaId: d.empresaConvertidaId
      ? String(d.empresaConvertidaId)
      : undefined,
  };
}

export async function createWhatsAppLeadInFirestore(
  lead: WhatsAppLeadRecord
): Promise<void> {
  if (!db) return;
  try {
    await setDoc(doc(db, COL_LEADS_WHATSAPP, lead.id), leadWhatsappToDoc(lead));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${COL_LEADS_WHATSAPP}/${lead.id}`
    );
  }
}

export function subscribeToWhatsAppLeadsForSuperAdmin(callbacks: {
  onLeads: (list: WhatsAppLeadRecord[]) => void;
  onSyncStatus?: (connected: boolean) => void;
}): () => void {
  if (!db) return () => {};
  return onSnapshot(
    query(collection(db, COL_LEADS_WHATSAPP), limit(100)),
    (snap) => {
      const list: WhatsAppLeadRecord[] = [];
      snap.forEach((docSnap) => {
        list.push(
          parseLeadWhatsappSnapshot(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          )
        );
      });
      list.sort(
        (a, b) =>
          new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime()
      );
      callbacks.onLeads(list);
      callbacks.onSyncStatus?.(true);
    },
    (error) => {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('insufficient')) {
        handleFirestoreError(error, OperationType.LIST, COL_LEADS_WHATSAPP);
      }
      callbacks.onSyncStatus?.(false);
    }
  );
}

export async function updateWhatsAppLeadStatusInFirestore(
  leadId: string,
  params: {
    statusLead: WhatsAppLeadStatus;
    atualizadoEm: string;
    empresaConvertidaId?: string;
  }
): Promise<void> {
  if (!db || !leadId) return;
  try {
    await updateDoc(
      doc(db, COL_LEADS_WHATSAPP, leadId),
      cleanFirestorePayload({
        statusLead: params.statusLead,
        atualizadoEm: params.atualizadoEm,
        empresaConvertidaId: params.empresaConvertidaId || undefined,
      })
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${COL_LEADS_WHATSAPP}/${leadId}`
    );
  }
}

export async function deleteWhatsAppLeadFromFirestore(
  leadId: string
): Promise<void> {
  if (!db || !leadId) return;
  try {
    await deleteDoc(doc(db, COL_LEADS_WHATSAPP, leadId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${COL_LEADS_WHATSAPP}/${leadId}`
    );
  }
}

export async function sendOwnerPasswordResetEmail(
  usernameOrEmail: string
): Promise<string> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase Authentication não está configurado.');
  }
  const targetEmail = usernameToFirebaseEmail(usernameOrEmail);
  if (!targetEmail) {
    throw new Error('E-mail ou usuário de login inválido.');
  }
  await sendPasswordResetEmail(auth, targetEmail);
  return targetEmail;
}

export async function verifyEmpresaAdminCredentials(params: {
  usernameOrEmail: string;
  password: string;
  expectedEmpresaId: string;
}): Promise<{
  ok: boolean;
  error?: string;
  adminName?: string;
  adminUid?: string;
}> {
  if (!isFirebaseConfigured) {
    return { ok: false, error: 'Firebase não configurado.' };
  }
  const authEmail = usernameToFirebaseEmail(params.usernameOrEmail);
  if (!authEmail || !params.password) {
    return {
      ok: false,
      error: 'Informe o usuário (ou e-mail) e a senha do Administrador.',
    };
  }

  const secondaryName = `AdminVerify_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const secondaryApp = initializeApp(resolvedConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb = resolvedDatabaseId
    ? getFirestore(secondaryApp, resolvedDatabaseId)
    : getFirestore(secondaryApp);

  try {
    const cred = await signInWithEmailAndPassword(
      secondaryAuth,
      authEmail,
      params.password
    );
    const snap = await getDoc(doc(secondaryDb, COL_USUARIOS, cred.user.uid));
    if (!snap.exists()) {
      return {
        ok: false,
        error: 'Usuário administrador não encontrado no banco.',
      };
    }
    const parsed = parseUsuarioSnapshot(
      snap.id,
      snap.data() as Record<string, unknown>
    );
    if (!parsed.ativo) {
      return {
        ok: false,
        error: 'Este usuário administrador está bloqueado.',
      };
    }
    if (parsed.perfil !== 'admin') {
      return {
        ok: false,
        error:
          'Apenas um usuário Administrador pode autorizar descontos.',
      };
    }
    if (parsed.empresaId !== params.expectedEmpresaId) {
      return {
        ok: false,
        error: 'Este administrador pertence a outro lava-jato.',
      };
    }
    return {
      ok: true,
      adminName: parsed.nome,
      adminUid: parsed.id,
    };
  } catch (err) {
    return {
      ok: false,
      error: translateFirebaseAuthError(err),
    };
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export interface FirestoreSyncCallbacks {
  onPatchState: (updater: (prev: LavaFacilState) => LavaFacilState) => void;
  onInitialReady: () => void;
  onSyncStatus: (connected: boolean) => void;
  onOwnAccessRevoked?: () => void;
  onOwnUsuarioUpdate?: (perfilDoc: UsuarioPerfilDoc) => void;
}

export function subscribeToLavaFacilCollections(
  callbacks: FirestoreSyncCallbacks,
  options: { uid: string; userRole: UserRole; empresaId: string }
): () => void {
  if (!db || !options.empresaId) {
    callbacks.onSyncStatus(false);
    callbacks.onInitialReady();
    return () => {};
  }

  const isAdmin = options.userRole === 'admin';
  const isCaixa = options.userRole === 'caixa';
  const empresaId = options.empresaId;
  const readySet = new Set<string>();
  const totalStreams = 7;
  let initialNotified = false;

  const markStreamReady = (key: string) => {
    readySet.add(key);
    callbacks.onSyncStatus(true);
    if (!initialNotified && readySet.size >= totalStreams) {
      initialNotified = true;
      callbacks.onInitialReady();
    }
  };

  const handleListenerError = (error: unknown, path: string) => {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    callbacks.onSyncStatus(false);
    if (!initialNotified) {
      initialNotified = true;
      callbacks.onInitialReady();
    }
  };

  // 1. empresa_config/{empresaId}
  const unsubEmpresa = onSnapshot(
    doc(db, COL_EMPRESA_CONFIG, empresaId),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.empresaId && String(data.empresaId) !== empresaId) {
          markStreamReady(COL_EMPRESA_CONFIG);
          return;
        }
        callbacks.onPatchState((prev) => ({
          ...prev,
          empresaId,
          shopSettings: data.shopSettings
            ? {
                ...prev.shopSettings,
                ...data.shopSettings,
                logoDataUrl:
                  typeof data.shopSettings.logoDataUrl === 'string' &&
                  data.shopSettings.logoDataUrl.trim()
                    ? data.shopSettings.logoDataUrl.trim()
                    : undefined,
              }
            : prev.shopSettings,
          serviceCatalog: Array.isArray(data.serviceCatalog)
            ? (data.serviceCatalog as ServiceCatalogItem[])
            : prev.serviceCatalog,
          paymentFees: data.paymentFees
            ? {
                ...DEFAULT_PAYMENT_FEES,
                ...data.paymentFees,
                creditInstallmentFees: {
                  ...DEFAULT_PAYMENT_FEES.creditInstallmentFees,
                  ...(data.paymentFees.creditInstallmentFees || {}),
                },
              }
            : prev.paymentFees,
        }));
      }
      markStreamReady(COL_EMPRESA_CONFIG);
    },
    (err) => handleListenerError(err, `${COL_EMPRESA_CONFIG}/${empresaId}`)
  );

  // 2. usuarios (admin e funcionário listam equipe da empresa; caixa lê apenas o próprio documento)
  let unsubUsuarios = () => {};
  if (isCaixa) {
    unsubUsuarios = onSnapshot(
      doc(db, COL_USUARIOS, options.uid),
      (snap) => {
        if (snap.exists()) {
          const parsed = parseUsuarioSnapshot(
            snap.id,
            snap.data() as Record<string, unknown>
          );
          callbacks.onOwnUsuarioUpdate?.(parsed);
          if (!parsed.ativo) {
            callbacks.onOwnAccessRevoked?.();
          }
        }
        markStreamReady(COL_USUARIOS);
      },
      (err) => handleListenerError(err, `${COL_USUARIOS}/${options.uid}`)
    );
  } else {
    unsubUsuarios = onSnapshot(
      query(
        collection(db, COL_USUARIOS),
        where('empresaId', '==', empresaId),
        limit(100)
      ),
      (snap) => {
        const parsedUsuarios: UsuarioPerfilDoc[] = [];
        snap.forEach((docSnap) => {
          const parsed = parseUsuarioSnapshot(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          if (parsed.empresaId !== empresaId) return;
          if (parsed.id === options.uid) {
            callbacks.onOwnUsuarioUpdate?.(parsed);
          }
          parsedUsuarios.push(parsed);
        });

        const adminCandidates = parsedUsuarios.filter(
          (u) => u.perfil === 'admin'
        );
        const primaryAdminDoc =
          adminCandidates.find((u) => u.cargo === 'Administrador') ||
          adminCandidates[0] ||
          null;

        const nextAdmin: AdminProfile | null = primaryAdminDoc
          ? {
              id: primaryAdminDoc.id,
              empresaId: primaryAdminDoc.empresaId,
              name: primaryAdminDoc.nome,
              username: primaryAdminDoc.usuario,
              email: primaryAdminDoc.email,
              phone: primaryAdminDoc.telefone,
              passwordHash: '',
              role: 'admin',
            }
          : null;

        const nextStaff: StaffMember[] = [];
        for (const parsed of parsedUsuarios) {
          if (primaryAdminDoc && parsed.id === primaryAdminDoc.id) continue;
          if (
            parsed.perfil === 'funcionario' ||
            parsed.perfil === 'caixa' ||
            parsed.perfil === 'admin'
          ) {
            nextStaff.push({
              id: parsed.id,
              empresaId: parsed.empresaId,
              name: parsed.nome,
              role: resolveStaffRoleLabel(parsed.cargo, parsed.perfil),
              perfil: resolveStaffUiPerfil(parsed.perfil, parsed.cargo),
              phone: parsed.telefone,
              email: parsed.email,
              username: parsed.usuario,
              passwordHash: '',
              mustChangePassword: Boolean(parsed.mustChangePassword),
              accessEnabled: parsed.ativo,
              status: parsed.escala,
              paymentNote: parsed.paymentNote,
              defaultCommissionPercent: parsed.comissao,
            });
          }
        }
        nextStaff.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        callbacks.onPatchState((prev) => ({
          ...prev,
          empresaId,
          adminProfile: nextAdmin || prev.adminProfile,
          staff: nextStaff,
        }));
        markStreamReady(COL_USUARIOS);
      },
      (err) => handleListenerError(err, COL_USUARIOS)
    );
  }

  // 3. clientes_veiculos (filtrados por empresaId)
  const unsubVeiculos = onSnapshot(
    query(
      collection(db, COL_CLIENTES_VEICULOS),
      where('empresaId', '==', empresaId),
      limit(500)
    ),
    (snap) => {
      const vehiclesList: Vehicle[] = [];
      const customerMap = new Map<string, Customer>();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.empresaId && String(d.empresaId) !== empresaId) return;
        const vehicleId = d.id || docSnap.id;
        const customerId = d.customerId || `cli-${vehicleId}`;
        vehiclesList.push({
          id: vehicleId,
          empresaId,
          plate: d.plate || '',
          customerId,
          model: d.model || '',
          color: d.color || '',
          fipeValue: Number(d.fipeValue) || 0,
          fipeCode: d.fipeCode,
          fipeReference: d.fipeReference,
        });
        if (!customerMap.has(customerId)) {
          customerMap.set(customerId, {
            id: customerId,
            empresaId,
            name: d.customerName || 'Cliente',
            phone: d.customerPhone || '',
            cpf: d.customerCpf || '',
            email: d.customerEmail || '',
            createdAt: d.customerCreatedAt || new Date().toISOString(),
          });
        }
      });
      callbacks.onPatchState((prev) => ({
        ...prev,
        vehicles: vehiclesList,
        customers: Array.from(customerMap.values()),
      }));
      markStreamReady(COL_CLIENTES_VEICULOS);
    },
    (err) => handleListenerError(err, COL_CLIENTES_VEICULOS)
  );

  // 4. atendimentos (filtrados por empresaId)
  const unsubAtendimentos = onSnapshot(
    query(
      collection(db, COL_ATENDIMENTOS),
      where('empresaId', '==', empresaId),
      limit(500)
    ),
    (snap) => {
      const ordersList: WashOrder[] = [];
      snap.forEach((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        if (raw.empresaId && String(raw.empresaId) !== empresaId) return;
        ordersList.push(parseAtendimentoSnap(docSnap.id, raw, empresaId));
      });
      ordersList.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      callbacks.onPatchState((prev) => ({
        ...prev,
        orders: ordersList,
      }));
      markStreamReady(COL_ATENDIMENTOS);
    },
    (err) => handleListenerError(err, COL_ATENDIMENTOS)
  );

  // 5. financeiro_movimentacoes (Administrador e Caixa da empresa)
  let unsubFinanceiro = () => {};
  if (isAdmin || isCaixa) {
    unsubFinanceiro = onSnapshot(
      query(
        collection(db, COL_FINANCEIRO),
        where('empresaId', '==', empresaId),
        limit(400)
      ),
      (snap) => {
        const trxList: Transaction[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.empresaId && String(d.empresaId) !== empresaId) return;
          trxList.push({
            id: d.id || docSnap.id,
            empresaId,
            type: d.type || 'entrada',
            category: d.category || 'Lavagem',
            description: d.description || '',
            amount: Number(d.amount) || 0,
            grossAmount: d.grossAmount,
            feePercent: d.feePercent,
            feeAmount: d.feeAmount,
            netAmount: d.netAmount,
            installments: d.installments,
            discountAmount:
              typeof d.discountAmount === 'number'
                ? d.discountAmount
                : undefined,
            discountAuthorizedBy: d.discountAuthorizedBy
              ? String(d.discountAuthorizedBy)
              : undefined,
            refundReason: d.refundReason ? String(d.refundReason) : undefined,
            refundedByName: d.refundedByName
              ? String(d.refundedByName)
              : undefined,
            paymentMethod: d.paymentMethod || 'Pix',
            date: d.date || new Date().toISOString(),
            orderId: d.orderId,
            createdByName: d.createdByName,
            createdAtRef: d.createdAtRef,
            completedByName: d.completedByName,
          });
        });
        trxList.sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        callbacks.onPatchState((prev) => ({
          ...prev,
          transactions: trxList,
        }));
        markStreamReady(COL_FINANCEIRO);
      },
      (err) => handleListenerError(err, COL_FINANCEIRO)
    );
  } else {
    markStreamReady(COL_FINANCEIRO);
  }

  // 6. estoque (apenas Administrador da empresa)
  let unsubEstoque = () => {};
  if (isAdmin) {
    unsubEstoque = onSnapshot(
      query(
        collection(db, COL_ESTOQUE),
        where('empresaId', '==', empresaId),
        limit(150)
      ),
      (snap) => {
        const invList: InventoryItem[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.empresaId && String(d.empresaId) !== empresaId) return;
          invList.push({
            id: d.id || docSnap.id,
            empresaId,
            name: d.name || '',
            unit: d.unit || 'unidades',
            quantity: Number(d.quantity) || 0,
            minQuantity: Number(d.minQuantity) || 0,
            lastCost: d.lastCost,
            updatedAt: d.updatedAt || new Date().toISOString(),
          });
        });
        invList.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        callbacks.onPatchState((prev) => ({
          ...prev,
          inventory: invList,
        }));
        markStreamReady(COL_ESTOQUE);
      },
      (err) => handleListenerError(err, COL_ESTOQUE)
    );
  } else {
    markStreamReady(COL_ESTOQUE);
  }

  // 7. mensagens_alertas (admin vê todas da empresa; funcionário vê apenas as destinadas ao seu uid; caixa não acessa)
  let unsubMensagens = () => {};
  if (isCaixa) {
    markStreamReady(COL_MENSAGENS);
  } else {
    const mensagensQuery = isAdmin
      ? query(
          collection(db, COL_MENSAGENS),
          where('empresaId', '==', empresaId),
          limit(100)
        )
      : query(
          collection(db, COL_MENSAGENS),
          where('empresaId', '==', empresaId),
          where('recipientId', '==', options.uid),
          limit(100)
        );

    unsubMensagens = onSnapshot(
      mensagensQuery,
      (snap) => {
        const msgList: StaffMessage[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.empresaId && String(d.empresaId) !== empresaId) return;
          if (!isAdmin && String(d.recipientId || '') !== options.uid) return;
          msgList.push({
            id: d.id || docSnap.id,
            empresaId,
            recipientId: d.recipientId || '',
            senderName: d.senderName || 'Administrador',
            text: d.text || '',
            createdAt: d.createdAt || new Date().toISOString(),
            readAt: d.readAt,
            lida: Boolean(d.lida || d.readAt),
          });
        });
        msgList.sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        callbacks.onPatchState((prev) => ({
          ...prev,
          staffMessages: msgList,
        }));
        markStreamReady(COL_MENSAGENS);
      },
      (err) => handleListenerError(err, COL_MENSAGENS)
    );
  }

  return () => {
    unsubEmpresa();
    unsubUsuarios();
    unsubVeiculos();
    unsubAtendimentos();
    unsubFinanceiro();
    unsubEstoque();
    unsubMensagens();
  };
}
