import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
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
  getDocs,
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
  InventoryItem,
  LavaFacilState,
  PaymentFeesConfig,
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
  cleanFirestorePayload,
  db,
  extractUsernameFromEmail,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  resolvedConfig,
  resolvedDatabaseId,
  usernameToFirebaseEmail,
} from '../lib/firebase';
import { createInitialSeedState } from '../data/seedData';
import { DEFAULT_PAYMENT_FEES } from '../data/fipeCatalog';

export const COL_EMPRESA_CONFIG = 'empresa_config';
export const DOC_EMPRESA_GERAL = 'geral';
export const COL_USUARIOS = 'usuarios';
export const COL_CLIENTES_VEICULOS = 'clientes_veiculos';
export const COL_ATENDIMENTOS = 'atendimentos';
export const COL_FINANCEIRO = 'financeiro_movimentacoes';
export const COL_ESTOQUE = 'estoque';
export const COL_MENSAGENS = 'mensagens_alertas';

export interface UsuarioPerfilDoc {
  id: string;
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

export function buildEmpresaConfigPayload(
  shopSettings: ShopSettings,
  serviceCatalog: ServiceCatalogItem[],
  paymentFees: PaymentFeesConfig
) {
  return cleanFirestorePayload({
    id: DOC_EMPRESA_GERAL,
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

export function adminToUsuarioDoc(admin: AdminProfile) {
  return cleanFirestorePayload({
    id: admin.id,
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

export function staffToUsuarioDoc(member: StaffMember) {
  return cleanFirestorePayload({
    id: member.id,
    nome: member.name,
    usuario: member.username,
    perfil: 'funcionario',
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
  const perfil: UserRole = rawPerfil === 'admin' ? 'admin' : 'funcionario';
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
    d.cargo || d.role || (perfil === 'admin' ? 'Administrador' : 'Lavador')
  );

  return {
    id: String(d.id || docId),
    nome: String(d.nome || d.name || (perfil === 'admin' ? 'Administrador' : 'Funcionário')),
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

export function vehicleCustomerToDoc(vehicle: Vehicle, customer?: Customer) {
  return cleanFirestorePayload({
    id: vehicle.id,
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

export function orderToAtendimentoDoc(order: WashOrder) {
  return cleanFirestorePayload({
    id: order.id,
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

export function transactionToFinanceiroDoc(trx: Transaction) {
  return cleanFirestorePayload({
    id: trx.id,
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

export function inventoryToEstoqueDoc(item: InventoryItem) {
  return cleanFirestorePayload({
    id: item.id,
    name: item.name,
    unit: item.unit,
    quantity: Math.max(0, Number(item.quantity) || 0),
    minQuantity: Math.max(0, Number(item.minQuantity) || 0),
    lastCost: item.lastCost,
    updatedAt: item.updatedAt,
  });
}

export function messageToAlertaDoc(msg: StaffMessage) {
  const isRead = Boolean(msg.lida || msg.readAt);
  return cleanFirestorePayload({
    id: msg.id,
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

function writeRemainingSeedToBatch(
  firestore: Firestore,
  mappedSeed: LavaFacilState
) {
  const batch = writeBatch(firestore);

  batch.set(
    doc(firestore, COL_EMPRESA_CONFIG, DOC_EMPRESA_GERAL),
    buildEmpresaConfigPayload(
      mappedSeed.shopSettings,
      mappedSeed.serviceCatalog,
      mappedSeed.paymentFees
    )
  );

  for (const member of mappedSeed.staff) {
    batch.set(
      doc(firestore, COL_USUARIOS, member.id),
      staffToUsuarioDoc(member)
    );
  }

  for (const vehicle of mappedSeed.vehicles) {
    const owner = mappedSeed.customers.find((c) => c.id === vehicle.customerId);
    batch.set(
      doc(firestore, COL_CLIENTES_VEICULOS, vehicle.id),
      vehicleCustomerToDoc(vehicle, owner)
    );
  }

  for (const order of mappedSeed.orders) {
    batch.set(
      doc(firestore, COL_ATENDIMENTOS, order.id),
      orderToAtendimentoDoc(order)
    );
  }

  for (const trx of mappedSeed.transactions) {
    batch.set(
      doc(firestore, COL_FINANCEIRO, trx.id),
      transactionToFinanceiroDoc(trx)
    );
  }

  for (const item of mappedSeed.inventory) {
    batch.set(doc(firestore, COL_ESTOQUE, item.id), inventoryToEstoqueDoc(item));
  }

  for (const msg of mappedSeed.staffMessages) {
    batch.set(doc(firestore, COL_MENSAGENS, msg.id), messageToAlertaDoc(msg));
  }

  return batch;
}

/**
 * Garante que os usuários padrão (`admin` e `joao` + equipe inicial) existam
 * no Firebase Auth e em `usuarios/{uid}`, e inicializa as coleções do Firestore
 * na primeira execução autenticada sem deslogar a sessão atual.
 */
export async function inicializarDadosPadrao(
  currentUser?: User | null
): Promise<boolean> {
  if (!db || !isFirebaseConfigured || !currentUser) return false;

  const seed = createInitialSeedState();
  const existingUserDoc = await fetchUsuarioDocByUid(currentUser.uid);

  let empresaExists = false;
  try {
    const empresaSnap = await getDoc(
      doc(db, COL_EMPRESA_CONFIG, DOC_EMPRESA_GERAL)
    );
    empresaExists = empresaSnap.exists();
  } catch {
    empresaExists = false;
  }

  if (existingUserDoc && empresaExists) {
    return false;
  }

  // Caso empresa já exista (ex.: migração), mas faltou o perfil usuarios/{uid} deste usuário
  if (empresaExists && !existingUserDoc) {
    const emailLower = (currentUser.email || '').toLowerCase();
    const cleanUser = extractUsernameFromEmail(emailLower) || 'usuario';
    const isSeedAdmin =
      emailLower === 'admin@lavafacil.app' || cleanUser === 'admin';
    if (isSeedAdmin) {
      await setDoc(
        doc(db, COL_USUARIOS, currentUser.uid),
        adminToUsuarioDoc({
          ...seed.adminProfile,
          id: currentUser.uid,
          email: emailLower || 'admin@lavafacil.app',
          username: cleanUser,
        })
      );
      return true;
    }
    const seedStaffMatch = seed.staff.find(
      (s) =>
        s.username === cleanUser ||
        usernameToFirebaseEmail(s.username) === emailLower
    );
    if (seedStaffMatch) {
      await setDoc(
        doc(db, COL_USUARIOS, currentUser.uid),
        staffToUsuarioDoc({
          ...seedStaffMatch,
          id: currentUser.uid,
          email: emailLower || seedStaffMatch.email,
          username: cleanUser,
        })
      );
      return true;
    }
    return false;
  }

  // Primeira inicialização completa do sistema no Firebase Auth + Firestore
  const secondaryName = `SeedAuth_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const secondaryApp = initializeApp(resolvedConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb = resolvedDatabaseId
    ? getFirestore(secondaryApp, resolvedDatabaseId)
    : getFirestore(secondaryApp);

  try {
    const uidMap: Record<string, string> = {};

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

    const mappedSeed = buildSeedStateWithMappedUids(seed, uidMap);

    let writerDb: Firestore = db;
    if (adminUid && currentUser.uid !== adminUid) {
      // Autentica como Admin na instância secundária para ter permissão de seed inicial
      await signInWithEmailAndPassword(secondaryAuth, adminEmail, '123456').catch(
        () => null
      );
      writerDb = secondaryDb;
    }

    // 1. Grava primeiro o documento do Admin para que isAdmin() passe nas regras
    await setDoc(
      doc(writerDb, COL_USUARIOS, mappedSeed.adminProfile.id),
      adminToUsuarioDoc(mappedSeed.adminProfile)
    );

    // 2. Grava demais usuários, veículos, atendimentos, financeiro, estoque e alertas
    const batch = writeRemainingSeedToBatch(writerDb, mappedSeed);
    await batch.commit();
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      handleFirestoreError(error, OperationType.WRITE, COL_USUARIOS);
    }
    throw error;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export async function resetFirestoreToDemoData(
  currentState: LavaFacilState,
  currentAdminUser: User | null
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
    const rafaelMatch = currentState.staff.find((s) => s.username === 'rafael');
    if (joaoMatch) uidMap['stf-1'] = joaoMatch.id;
    if (gabrielMatch) uidMap['stf-2'] = gabrielMatch.id;
    if (patriciaMatch) uidMap['stf-3'] = patriciaMatch.id;
    if (rafaelMatch) uidMap['stf-4'] = rafaelMatch.id;

    const mappedSeed = buildSeedStateWithMappedUids(seed, uidMap);
    const seedBatch = writeBatch(db);
    seedBatch.set(
      doc(db, COL_EMPRESA_CONFIG, DOC_EMPRESA_GERAL),
      buildEmpresaConfigPayload(
        mappedSeed.shopSettings,
        mappedSeed.serviceCatalog,
        mappedSeed.paymentFees
      )
    );
    for (const vehicle of mappedSeed.vehicles) {
      const owner = mappedSeed.customers.find(
        (c) => c.id === vehicle.customerId
      );
      seedBatch.set(
        doc(db, COL_CLIENTES_VEICULOS, vehicle.id),
        vehicleCustomerToDoc(vehicle, owner)
      );
    }
    for (const order of mappedSeed.orders) {
      seedBatch.set(
        doc(db, COL_ATENDIMENTOS, order.id),
        orderToAtendimentoDoc(order)
      );
    }
    for (const trx of mappedSeed.transactions) {
      seedBatch.set(
        doc(db, COL_FINANCEIRO, trx.id),
        transactionToFinanceiroDoc(trx)
      );
    }
    for (const item of mappedSeed.inventory) {
      seedBatch.set(
        doc(db, COL_ESTOQUE, item.id),
        inventoryToEstoqueDoc(item)
      );
    }
    for (const msg of mappedSeed.staffMessages) {
      seedBatch.set(
        doc(db, COL_MENSAGENS, msg.id),
        messageToAlertaDoc(msg)
      );
    }
    await seedBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COL_EMPRESA_CONFIG);
  }
}

export async function saveEmpresaConfigToFirestore(
  shopSettings: ShopSettings,
  serviceCatalog: ServiceCatalogItem[],
  paymentFees: PaymentFeesConfig
) {
  if (!db) return;
  try {
    await setDoc(
      doc(db, COL_EMPRESA_CONFIG, DOC_EMPRESA_GERAL),
      buildEmpresaConfigPayload(shopSettings, serviceCatalog, paymentFees)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_EMPRESA_CONFIG}/${DOC_EMPRESA_GERAL}`
    );
  }
}

export async function saveUsuarioToFirestore(
  payload: ReturnType<typeof adminToUsuarioDoc> | ReturnType<typeof staffToUsuarioDoc>,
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
  customer?: Customer
) {
  if (!db) return;
  try {
    await setDoc(
      doc(db, COL_CLIENTES_VEICULOS, vehicle.id),
      vehicleCustomerToDoc(vehicle, customer)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_CLIENTES_VEICULOS}/${vehicle.id}`
    );
  }
}

export async function saveAtendimentoToFirestore(order: WashOrder) {
  if (!db) return;
  try {
    await setDoc(
      doc(db, COL_ATENDIMENTOS, order.id),
      orderToAtendimentoDoc(order)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_ATENDIMENTOS}/${order.id}`
    );
  }
}

export async function saveTransactionToFirestore(trx: Transaction) {
  if (!db) return;
  try {
    await setDoc(
      doc(db, COL_FINANCEIRO, trx.id),
      transactionToFinanceiroDoc(trx)
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${COL_FINANCEIRO}/${trx.id}`
    );
  }
}

export async function saveInventoryItemToFirestore(item: InventoryItem) {
  if (!db) return;
  try {
    await setDoc(doc(db, COL_ESTOQUE, item.id), inventoryToEstoqueDoc(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COL_ESTOQUE}/${item.id}`);
  }
}

export async function saveMensagemToFirestore(msg: StaffMessage) {
  if (!db) return;
  try {
    await setDoc(doc(db, COL_MENSAGENS, msg.id), messageToAlertaDoc(msg));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COL_MENSAGENS}/${msg.id}`);
  }
}

export async function markMensagemReadInFirestore(msg: StaffMessage, readAt: string) {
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

export interface FirestoreSyncCallbacks {
  onPatchState: (updater: (prev: LavaFacilState) => LavaFacilState) => void;
  onInitialReady: () => void;
  onSyncStatus: (connected: boolean) => void;
}

export function subscribeToLavaFacilCollections(
  callbacks: FirestoreSyncCallbacks,
  options: { uid: string; isAdmin: boolean }
): () => void {
  if (!db) {
    callbacks.onSyncStatus(false);
    callbacks.onInitialReady();
    return () => {};
  }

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

  // 1. empresa_config/geral
  const unsubEmpresa = onSnapshot(
    doc(db, COL_EMPRESA_CONFIG, DOC_EMPRESA_GERAL),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        callbacks.onPatchState((prev) => ({
          ...prev,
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
    (err) => handleListenerError(err, `${COL_EMPRESA_CONFIG}/${DOC_EMPRESA_GERAL}`)
  );

  // 2. usuarios
  const unsubUsuarios = onSnapshot(
    query(collection(db, COL_USUARIOS), limit(100)),
    (snap) => {
      if (!snap.empty) {
        let nextAdmin: AdminProfile | null = null;
        const nextStaff: StaffMember[] = [];
        snap.forEach((docSnap) => {
          const parsed = parseUsuarioSnapshot(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          if (parsed.perfil === 'admin') {
            nextAdmin = {
              id: parsed.id,
              name: parsed.nome,
              username: parsed.usuario,
              email: parsed.email,
              phone: parsed.telefone,
              passwordHash: '',
              role: 'admin',
            };
          } else {
            nextStaff.push({
              id: parsed.id,
              name: parsed.nome,
              role: (['Lavador', 'Polidor', 'Atendimento / Caixa'].includes(
                parsed.cargo
              )
                ? parsed.cargo
                : 'Lavador') as StaffRole,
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
          adminProfile: nextAdmin || prev.adminProfile,
          staff: nextStaff,
        }));
      }
      markStreamReady(COL_USUARIOS);
    },
    (err) => handleListenerError(err, COL_USUARIOS)
  );

  // 3. clientes_veiculos
  const unsubVeiculos = onSnapshot(
    query(collection(db, COL_CLIENTES_VEICULOS), limit(300)),
    (snap) => {
      const vehiclesList: Vehicle[] = [];
      const customerMap = new Map<string, Customer>();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const vehicleId = d.id || docSnap.id;
        const customerId = d.customerId || `cli-${vehicleId}`;
        vehiclesList.push({
          id: vehicleId,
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

  // 4. atendimentos
  const unsubAtendimentos = onSnapshot(
    query(collection(db, COL_ATENDIMENTOS), limit(300)),
    (snap) => {
      const ordersList: WashOrder[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        ordersList.push({
          id: d.id || docSnap.id,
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

  // 5 & 6. financeiro_movimentacoes & estoque (apenas Administrador)
  let unsubFinanceiro = () => {};
  let unsubEstoque = () => {};

  if (options.isAdmin) {
    unsubFinanceiro = onSnapshot(
      query(collection(db, COL_FINANCEIRO), limit(400)),
      (snap) => {
        const trxList: Transaction[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          trxList.push({
            id: d.id || docSnap.id,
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

    unsubEstoque = onSnapshot(
      query(collection(db, COL_ESTOQUE), limit(150)),
      (snap) => {
        const invList: InventoryItem[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          invList.push({
            id: d.id || docSnap.id,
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
    markStreamReady(COL_FINANCEIRO);
    markStreamReady(COL_ESTOQUE);
  }

  // 7. mensagens_alertas (admin vê todas; funcionário vê apenas as destinadas ao seu uid)
  const mensagensQuery = options.isAdmin
    ? query(collection(db, COL_MENSAGENS), limit(100))
    : query(
        collection(db, COL_MENSAGENS),
        where('recipientId', '==', options.uid),
        limit(100)
      );

  const unsubMensagens = onSnapshot(
    mensagensQuery,
    (snap) => {
      const msgList: StaffMessage[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        msgList.push({
          id: d.id || docSnap.id,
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
