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
  setDoc,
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
  StaffRole,
  Transaction,
  UserRole,
  Vehicle,
  WashOrder,
} from '../types/lavafacil';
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
  createSuperAdminSeed,
  SEED_EMPRESA_A_ID,
  SEED_EMPRESA_B_ID,
  SEED_EMPRESA_C_ID,
  SEED_PLATFORM_EMPRESA_ID,
} from '../data/seedData';
import { DEFAULT_PAYMENT_FEES } from '../data/fipeCatalog';
import { normalizeEmpresaPlan } from '../utils/plans';

export const COL_EMPRESAS = 'empresas';
export const COL_EMPRESA_CONFIG = 'empresa_config';
export const COL_USUARIOS = 'usuarios';
export const COL_CLIENTES_VEICULOS = 'clientes_veiculos';
export const COL_ATENDIMENTOS = 'atendimentos';
export const COL_FINANCEIRO = 'financeiro_movimentacoes';
export const COL_ESTOQUE = 'estoque';
export const COL_MENSAGENS = 'mensagens_alertas';
export const COL_PLATAFORMA_CONFIG = 'plataforma_config';
export const DOC_AVISO_GLOBAL = 'aviso_global';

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
}

export function empresaToDoc(empresa: EmpresaRecord) {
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

  return cleanFirestorePayload({
    id: empresa.id,
    nomeFantasia: empresa.nomeFantasia || 'Lava-Jato',
    cnpj: empresa.cnpj || '',
    nomeDono: empresa.nomeDono || 'Proprietário',
    email: empresa.email || '',
    telefone: empresa.telefone || '',
    plano: normalizeEmpresaPlan(empresa.plano),
    status: empresa.status,
    ativo: Boolean(empresa.ativo && empresa.status === 'ativo'),
    ownerUid: empresa.ownerUid,
    createdAt: empresa.createdAt || new Date().toISOString(),
    approvedAt: empresa.approvedAt || undefined,
    dueDate: empresa.dueDate || undefined,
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

  return {
    id: String(d.id || docId),
    nomeFantasia: String(d.nomeFantasia || 'Lava-Jato'),
    cnpj: String(d.cnpj || ''),
    nomeDono: String(d.nomeDono || 'Proprietário'),
    email: String(d.email || ''),
    telefone: String(d.telefone || ''),
    plano: normalizeEmpresaPlan(d.plano ? String(d.plano) : undefined),
    status,
    ativo,
    ownerUid: String(d.ownerUid || ''),
    createdAt: String(d.createdAt || new Date().toISOString()),
    approvedAt: d.approvedAt ? String(d.approvedAt) : undefined,
    dueDate: d.dueDate ? String(d.dueDate) : undefined,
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

export function superAdminToUsuarioDoc(uid: string, email?: string | null) {
  const seedSuper = createSuperAdminSeed();
  return cleanFirestorePayload({
    id: uid,
    empresaId: SEED_PLATFORM_EMPRESA_ID,
    nome: seedSuper.nome,
    usuario: seedSuper.usuario,
    perfil: 'super_admin',
    comissao: 0,
    telefone: seedSuper.telefone,
    ativo: true,
    email: email || seedSuper.email,
    cargo: seedSuper.cargo,
    escala: 'Ativo',
    paymentNote: '',
  });
}

export function adminToUsuarioDoc(admin: AdminProfile, empresaId?: string) {
  return cleanFirestorePayload({
    id: admin.id,
    empresaId: empresaId || admin.empresaId || SEED_EMPRESA_A_ID,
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
  });
}

export function staffToUsuarioDoc(member: StaffMember, empresaId?: string) {
  return cleanFirestorePayload({
    id: member.id,
    empresaId: empresaId || member.empresaId || SEED_EMPRESA_A_ID,
    nome: member.name,
    usuario: member.username,
    perfil: member.perfil || 'funcionario',
    comissao: Number(member.defaultCommissionPercent) || 0,
    telefone: member.phone || '',
    ativo: Boolean(member.accessEnabled),
    email: member.email || usernameToFirebaseEmail(member.username),
    cargo: member.role,
    escala: member.status === 'Folga' ? 'Folga' : 'Ativo',
    paymentNote: member.paymentNote || '',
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
      (perfil === 'super_admin' ? SEED_PLATFORM_EMPRESA_ID : SEED_EMPRESA_A_ID)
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
  return cleanFirestorePayload({
    id: vehicle.id,
    empresaId: vehicle.empresaId || empresaId,
    plate: vehicle.plate,
    model: vehicle.model,
    color: vehicle.color || '',
    fipeValue: Number(vehicle.fipeValue) || 0,
    fipeCode: vehicle.fipeCode,
    fipeReference: vehicle.fipeReference,
    customerId: vehicle.customerId,
    customerName: customer?.name || 'Cliente',
    customerPhone: customer?.phone || '',
    customerCpf: customer?.cpf || '',
    customerEmail: customer?.email || '',
    customerCreatedAt: customer?.createdAt || new Date().toISOString(),
  });
}

export function orderToAtendimentoDoc(order: WashOrder, empresaId: string) {
  return cleanFirestorePayload({
    id: order.id,
    empresaId: order.empresaId || empresaId,
    plate: order.plate,
    vehicleId: order.vehicleId,
    customerId: order.customerId,
    serviceType: order.serviceType,
    price: Number(order.price) || 0,
    status: order.status,
    staffId: order.staffId && order.staffId.trim() ? order.staffId.trim() : undefined,
    commissionPercent: Number(order.commissionPercent) || 0,
    commissionPaid: Boolean(order.commissionPaid),
    commissionSettled:
      order.commissionSettled !== undefined
        ? Boolean(order.commissionSettled)
        : undefined,
    paymentMethod: order.paymentMethod || undefined,
    grossAmount: order.grossAmount,
    cardFeePercent: order.cardFeePercent,
    cardFeeAmount: order.cardFeeAmount,
    netAmount: order.netAmount,
    installments: order.installments,
    notes: order.notes || undefined,
    createdAt: order.createdAt,
    statusChangedAt: order.statusChangedAt || order.createdAt,
    completedAt: order.completedAt || undefined,
    createdByName: order.createdByName || undefined,
    completedByName: order.completedByName || undefined,
  });
}

export function transactionToFinanceiroDoc(trx: Transaction, empresaId: string) {
  return cleanFirestorePayload({
    id: trx.id,
    empresaId: trx.empresaId || empresaId,
    type: trx.type,
    category: trx.category,
    description: trx.description,
    amount: Number(trx.amount) || 0,
    grossAmount: trx.grossAmount,
    feePercent: trx.feePercent,
    feeAmount: trx.feeAmount,
    netAmount: trx.netAmount,
    installments: trx.installments,
    paymentMethod: trx.paymentMethod,
    date: trx.date,
    orderId: trx.orderId && trx.orderId.trim() ? trx.orderId.trim() : undefined,
    createdByName: trx.createdByName || undefined,
    createdAtRef: trx.createdAtRef || undefined,
    completedByName: trx.completedByName || undefined,
  });
}

export function inventoryToEstoqueDoc(item: InventoryItem, empresaId: string) {
  return cleanFirestorePayload({
    id: item.id,
    empresaId: item.empresaId || empresaId,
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
    empresaId: msg.empresaId || empresaId,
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
 * - superadmin (`superadmin@lavafacil.app`)
 * - Empresa Modelo A (Ativa) com `admin` e equipe (`joao`, etc.)
 * - Empresa Modelo B (Aguardando Aprovação) com `adminb`
 */
export async function inicializarDadosPadrao(
  currentUser?: User | null
): Promise<boolean> {
  if (!db || !isFirebaseConfigured || !currentUser) return false;

  const existingUserDoc = await fetchUsuarioDocByUid(currentUser.uid);
  const emailLower = (currentUser.email || '').toLowerCase();
  const isSeedAccount = [
    'superadmin@lavafacil.app',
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
  const hasRawEmpresaId = Boolean(
    rawUserSnap && rawUserSnap.exists() && rawUserSnap.data()?.empresaId
  );

  if (existingUserDoc && isSeedAccount && hasRawEmpresaId) {
    if (existingUserDoc.perfil === 'super_admin') {
      const [empA, empC] = await Promise.all([
        fetchEmpresaDocById(SEED_EMPRESA_A_ID),
        fetchEmpresaDocById(SEED_EMPRESA_C_ID),
      ]);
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

    const superEmail = usernameToFirebaseEmail(superAdminSeed.usuario);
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
      superAdminToUsuarioDoc(superUid, superEmail)
    );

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
      const rawPlano = String(empASnap.data()?.plano || '');
      if (rawPlano !== 'patio_organizado' && rawPlano !== 'gestao_total') {
        const parsedA = parseEmpresaSnapshot(
          empASnap.id,
          empASnap.data() as Record<string, unknown>
        );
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
      const rawPlano = String(empBSnap.data()?.plano || '');
      if (rawPlano !== 'patio_organizado' && rawPlano !== 'gestao_total') {
        const parsedB = parseEmpresaSnapshot(
          empBSnap.id,
          empBSnap.data() as Record<string, unknown>
        );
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
    await setDoc(doc(db, COL_EMPRESAS, empresa.id), empresaToDoc(empresa));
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

export async function updateEmpresaInFirestore(empresa: EmpresaRecord) {
  if (!db) return;
  try {
    await setDoc(doc(db, COL_EMPRESAS, empresa.id), empresaToDoc(empresa));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COL_EMPRESAS}/${empresa.id}`);
  }
}

export async function resetFirestoreToDemoData(
  currentState: LavaFacilState,
  currentAdminUser: User | null,
  empresaId: string
): Promise<void> {
  if (!db || !currentAdminUser) return;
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
  readAt: string
) {
  if (!db) return;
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
        callbacks.onPatchState((prev) => ({
          ...prev,
          empresaId,
          shopSettings: data.shopSettings
            ? { ...prev.shopSettings, ...data.shopSettings }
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
        let nextAdmin: AdminProfile | null = null;
        const nextStaff: StaffMember[] = [];
        snap.forEach((docSnap) => {
          const parsed = parseUsuarioSnapshot(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          if (parsed.perfil === 'admin' && parsed.cargo === 'Administrador') {
            nextAdmin = {
              id: parsed.id,
              empresaId: parsed.empresaId,
              name: parsed.nome,
              username: parsed.usuario,
              email: parsed.email,
              phone: parsed.telefone,
              passwordHash: '',
              role: 'admin',
            };
          } else if (
            parsed.perfil === 'funcionario' ||
            parsed.perfil === 'caixa' ||
            parsed.perfil === 'admin'
          ) {
            nextStaff.push({
              id: parsed.id,
              empresaId: parsed.empresaId,
              name: parsed.nome,
              role: (['Lavador', 'Polidor', 'Atendimento / Caixa'].includes(
                parsed.cargo
              )
                ? parsed.cargo
                : parsed.perfil === 'caixa'
                ? 'Atendimento / Caixa'
                : 'Lavador') as StaffRole,
              perfil: parsed.perfil,
              phone: parsed.telefone,
              email: parsed.email,
              username: parsed.usuario,
              passwordHash: '',
              accessEnabled: parsed.ativo,
              status: parsed.escala,
              paymentNote: parsed.paymentNote,
              defaultCommissionPercent: parsed.comissao,
            });
          }
        });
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
      limit(300)
    ),
    (snap) => {
      const vehiclesList: Vehicle[] = [];
      const customerMap = new Map<string, Customer>();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const vehicleId = d.id || docSnap.id;
        const customerId = d.customerId || `cli-${vehicleId}`;
        vehiclesList.push({
          id: vehicleId,
          empresaId: d.empresaId || empresaId,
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
            empresaId: d.empresaId || empresaId,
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
      limit(300)
    ),
    (snap) => {
      const ordersList: WashOrder[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        ordersList.push({
          id: d.id || docSnap.id,
          empresaId: d.empresaId || empresaId,
          plate: d.plate || '',
          vehicleId: d.vehicleId || '',
          customerId: d.customerId || '',
          serviceType: d.serviceType || '',
          price: Number(d.price) || 0,
          status: d.status || 'Aguardando',
          staffId: d.staffId,
          commissionPercent: Number(d.commissionPercent) || 0,
          commissionPaid: Boolean(d.commissionPaid),
          commissionSettled: d.commissionSettled,
          paymentMethod: d.paymentMethod,
          grossAmount: d.grossAmount,
          cardFeePercent: d.cardFeePercent,
          cardFeeAmount: d.cardFeeAmount,
          netAmount: d.netAmount,
          installments: d.installments,
          notes: d.notes,
          createdAt: d.createdAt || new Date().toISOString(),
          statusChangedAt: d.statusChangedAt || d.createdAt,
          completedAt: d.completedAt,
          createdByName: d.createdByName,
          completedByName: d.completedByName,
        });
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
          trxList.push({
            id: d.id || docSnap.id,
            empresaId: d.empresaId || empresaId,
            type: d.type || 'entrada',
            category: d.category || 'Lavagem',
            description: d.description || '',
            amount: Number(d.amount) || 0,
            grossAmount: d.grossAmount,
            feePercent: d.feePercent,
            feeAmount: d.feeAmount,
            netAmount: d.netAmount,
            installments: d.installments,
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
          invList.push({
            id: d.id || docSnap.id,
            empresaId: d.empresaId || empresaId,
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
          msgList.push({
            id: d.id || docSnap.id,
            empresaId: d.empresaId || empresaId,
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
