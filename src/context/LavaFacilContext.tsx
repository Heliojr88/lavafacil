import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  User,
} from 'firebase/auth';
import {
  AdminProfile,
  AppTab,
  AssinaturaGateway,
  AssinaturaHistoricoItem,
  AssinaturaMetodo,
  AssinaturaStatusPagamento,
  AuthSession,
  AuthenticatedUser,
  BillingCycle,
  Customer,
  EmpresaPaymentRecord,
  EmpresaPlan,
  EmpresaRecord,
  InventoryItem,
  InventoryUnit,
  LavaFacilState,
  PaymentFeesConfig,
  PaymentMethod,
  PlanTierId,
  PlatformAnnouncement,
  ServiceType,
  ShopSettings,
  StaffMember,
  StaffMessage,
  StaffRole,
  SuperAdminCompanyProfile,
  Transaction,
  TransactionCategory,
  Vehicle,
  WashOrder,
  WashStatus,
  WhatsAppLeadRecord,
  WhatsAppLeadStatus,
} from '../types/lavafacil';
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
import {
  DEFAULT_PAYMENT_FEES,
  formatPlateDisplay,
  normalizePlate,
} from '../data/fipeCatalog';
import {
  hashPasswordSecure,
  normalizeUsername,
  verifyPasswordAsync,
} from '../utils/auth';
import {
  getRoleCapabilities,
  isFrenteDeCaixaStaffMember,
  isRecepcionistaCargo,
  isRecepcionistaStaffMember,
  resolveStaffRoleLabel,
  RoleCapabilities,
  toFirestoreUsuarioPerfil,
} from '../utils/roles';
import {
  buildNormalizedOrderServiceAndNotes,
  findActiveOrderByPlate,
  formatOrderDateTimeBR,
  isOrderTerminal,
  sanitizeFirestoreId,
  translateOrderWriteError,
} from '../utils/orders';
import {
  buildNotesWithPlanMetadata,
  computeDueAtIsoFromYmd,
  computeRenewedDueDateYmd,
  getPlanCapabilities,
  getTierNumericPrice,
  isEmpresaExpired,
  normalizeBillingCycle,
  normalizeEmpresaPlan,
  normalizePlanTier,
  PlanCapabilities,
  resolveEmpresaBillingCycle,
  resolveEmpresaPlanTier,
  resolveEmpresaTrialInfo,
  TIER_CATALOG,
  tierToBaseEmpresaPlan,
  TRIAL_DAYS_DURATION,
} from '../utils/plans';
import { isValidLogoDataUrl } from '../utils/logoProcessor';
import { IS_DEMO_MODE_ENABLED } from '../utils/appConfig';
import {
  auth,
  createAuthUserOnSecondaryApp,
  isFirebaseConfigured,
  testConnection,
  translateFirebaseAuthError,
  usernameToFirebaseEmail,
  withSecondaryAuthCreatedUser,
} from '../lib/firebase';
import {
  EMPRESAS_STORAGE_KEY,
  isDemoAdminProfile,
  isDemoEmpresaId,
  LOCAL_ADMINS_STORAGE_KEY,
  LOCAL_SUPER_ADMIN_AUTH_KEY,
  PLATFORM_ANNOUNCEMENT_KEY,
  purgeCloudTenantStorage,
  purgeResidualDemoLocalStorage,
  SESSION_KEY,
  STORAGE_KEY_PREFIX,
  SUPER_ADMIN_COMPANY_STORAGE_KEY,
  THEME_KEY,
  WHATSAPP_LEADS_STORAGE_KEY,
} from '../utils/storageCleanup';
import {
  adminToUsuarioDoc,
  cleanupTestEmpresasAndUsersInFirestore,
  completeAtendimentoTransactional,
  completeUsuarioMandatoryPasswordChangeInFirestore,
  createEmpresaBySuperAdminInFirestore,
  createWhatsAppLeadInFirestore,
  deleteUsuarioFromFirestore,
  deleteWhatsAppLeadFromFirestore,
  ensureSuperAdminCompanyInFirestore,
  fetchEmpresaDocById,
  fetchUsuarioDocByUid,
  inicializarDadosPadrao,
  markMensagemReadInFirestore,
  ProductionCleanupResult,
  refundAtendimentoTransactional,
  registerEmpresaAndOwnerInFirestore,
  resetFirestoreToDemoData,
  saveAtendimentoToFirestore,
  saveClienteVeiculoToFirestore,
  saveEmpresaConfigToFirestore,
  saveInventoryItemToFirestore,
  saveMensagemToFirestore,
  savePlatformAnnouncementToFirestore,
  saveSuperAdminCompanyToFirestore,
  saveSuperAdminUsuarioProfileToFirestore,
  saveTransactionToFirestore,
  saveUsuarioToFirestore,
  sendOwnerPasswordResetEmail,
  setStaffMustChangePasswordInFirestore,
  staffToUsuarioDoc,
  subscribeToAllEmpresas,
  subscribeToAllUsuariosForSuperAdmin,
  subscribeToLavaFacilCollections,
  subscribeToPlatformAnnouncement,
  subscribeToSingleEmpresa,
  subscribeToSuperAdminCompany,
  subscribeToWhatsAppLeadsForSuperAdmin,
  syncEmpresaDueAtInFirestore,
  updateAtendimentoTransactional,
  updateEmpresaInFirestore,
  updateWhatsAppLeadStatusInFirestore,
  UsuarioPerfilDoc,
  verifyEmpresaAdminCredentials,
} from '../services/firestoreSync';

export type CloudConnectionStatus = 'connecting' | 'connected' | 'offline';

interface LocalSuperAdminAuthRecord {
  email: string;
  passwordHash: string;
  mustChangePassword: boolean;
  updatedAt: string;
}

function loadLocalSuperAdminAuthFromStorage(): LocalSuperAdminAuthRecord | null {
  try {
    const raw = localStorage.getItem(LOCAL_SUPER_ADMIN_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalSuperAdminAuthRecord>;
    if (parsed && typeof parsed.passwordHash === 'string' && parsed.passwordHash) {
      return {
        email: parsed.email || PRIMARY_SUPER_ADMIN_EMAIL,
        passwordHash: parsed.passwordHash,
        mustChangePassword:
          typeof parsed.mustChangePassword === 'boolean'
            ? parsed.mustChangePassword
            : true,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

export type ThemeMode = 'light' | 'dark';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning';
}

interface RegisterEmpresaPayload {
  nomeFantasia: string;
  cnpj?: string;
  nomeDono: string;
  email: string;
  telefone: string;
  username: string;
  password: string;
  plano: string;
  assinaturaMetodo?: AssinaturaMetodo;
}

export type InitialBillingStatus = 'pago' | 'pendente' | 'isento';

export interface CreateEmpresaBySuperAdminPayload {
  nomeFantasia: string;
  cnpj?: string;
  telefone: string;
  cidade?: string;
  uf?: string;
  plano: EmpresaPlan;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
  isTrial?: boolean;
  logoDataUrl?: string;
  statusInicial: 'ativo' | 'aguardando_aprovacao';
  dueDate?: string;
  cobrancaInicial: InitialBillingStatus;
  nomeDono: string;
  usuarioOuEmail: string;
  senhaProvisoria: string;
  mustChangePassword: boolean;
}

export interface CreateEmpresaBySuperAdminResult {
  ok: boolean;
  error?: string;
  empresa?: EmpresaRecord;
  loginIdentifier?: string;
  authEmail?: string;
}

export interface CreateWhatsAppLeadPayload {
  nomeLavaJato: string;
  cnpj?: string | null;
  whatsapp: string;
  email: string;
  plano: EmpresaPlan;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
  wantsFreeTrial?: boolean;
}

interface RegisterAndWashPayload {
  customer: {
    name: string;
    phone: string;
    cpf: string;
    email: string;
  };
  vehicle: {
    plate: string;
    model: string;
    color: string;
    fipeValue: number;
    fipeCode?: string;
    fipeReference?: string;
  };
  service: {
    serviceType: ServiceType;
    price: number;
    staffId?: string;
    commissionPercent: number;
    notes?: string;
  };
  allowDuplicateOrder?: boolean;
}

interface CompleteOrderPayload {
  orderId: string;
  paymentMethod: PaymentMethod;
  serviceSubtotal?: number;
  receivedAmount?: number;
  feePercent?: number;
  feeAmount?: number;
  netAmount?: number;
  installments?: number;
  staffId?: string;
  discountAmount?: number;
  discountAuthorizedBy?: string;
}

interface LavaFacilContextValue {
  state: LavaFacilState;
  empresas: EmpresaRecord[];
  whatsappLeads: WhatsAppLeadRecord[];
  platformUsuarios: UsuarioPerfilDoc[];
  platformAnnouncement: PlatformAnnouncement | null;
  superAdminCompany: SuperAdminCompanyProfile;
  activeEmpresa: EmpresaRecord | null;
  currentPlan: EmpresaPlan;
  currentPlanTier: PlanTierId;
  currentBillingCycle: BillingCycle;
  planCapabilities: PlanCapabilities;
  trialInfo: {
    isTrial: boolean;
    trialEndsAt?: string;
    daysRemaining: number | null;
  };
  activeUsersCount: number;
  isPro: boolean;
  justRegisteredEmpresa: boolean;
  mustChangePassword: boolean;
  hasSessionInitialPassword: boolean;
  hasPasswordAuthProvider: boolean;
  cloudStatus: CloudConnectionStatus;
  isInitialLoading: boolean;
  firebaseConfigured: boolean;
  session: AuthSession | null;
  currentUser: AuthenticatedUser | null;
  isAdmin: boolean;
  isCaixa: boolean;
  isRecepcionista: boolean;
  isFuncionarioOperacional: boolean;
  isSuperAdmin: boolean;
  roleCapabilities: RoleCapabilities;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
  login: (
    identifier: string,
    password: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    needsEmailVerification?: boolean;
    verificationEmail?: string;
  }>;
  loginWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  verifyPendingSuperAdminEmail: () => Promise<{
    ok: boolean;
    error?: string;
    stillUnverified?: boolean;
  }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  requestPasswordReset: (identifier: string) => Promise<{
    ok: boolean;
    error?: string;
    sentTo?: string;
    isInternalUsername?: boolean;
  }>;
  completeMandatoryPasswordChange: (params: {
    currentPassword?: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  registerEmpresa: (
    payload: RegisterEmpresaPayload
  ) => Promise<{ ok: boolean; error?: string }>;
  createEmpresaBySuperAdmin: (
    payload: CreateEmpresaBySuperAdminPayload
  ) => Promise<CreateEmpresaBySuperAdminResult>;
  approveEmpresa: (empresaId: string) => Promise<void>;
  blockEmpresa: (empresaId: string) => Promise<void>;
  reactivateEmpresa: (empresaId: string) => Promise<void>;
  updateEmpresaPlan: (
    empresaId: string,
    plano: EmpresaPlan | PlanTierId,
    options?: { billingCycle?: BillingCycle }
  ) => Promise<void>;
  updateEmpresaBilling: (
    empresaId: string,
    params: {
      dueDate?: string;
      internalNotes?: string;
      assinaturaStatusPagamento?: AssinaturaStatusPagamento;
      assinaturaMetodo?: AssinaturaMetodo;
      assinaturaGateway?: AssinaturaGateway;
      assinaturaIdExterno?: string;
    }
  ) => Promise<void>;
  renewEmpresa30Days: (
    empresaId: string,
    options?: {
      assinaturaMetodo?: AssinaturaMetodo;
      assinaturaGateway?: AssinaturaGateway;
      assinaturaIdExterno?: string;
      observacao?: string;
    }
  ) => Promise<void>;
  updateEmpresaDetails: (
    empresaId: string,
    params: {
      nomeFantasia: string;
      cnpj: string;
      nomeDono: string;
      email: string;
      telefone: string;
    }
  ) => Promise<void>;
  sendOwnerPasswordReset: (
    empresaId: string,
    overrideEmail?: string
  ) => Promise<{ ok: boolean; error?: string; sentTo?: string }>;
  savePlatformAnnouncement: (params: {
    ativo: boolean;
    mensagem: string;
    tipo: 'info' | 'warning';
  }) => Promise<void>;
  saveSuperAdminProfileAndCompany: (
    profile: SuperAdminCompanyProfile
  ) => Promise<{ ok: boolean; error?: string }>;
  cleanupTestEnvironment: (params: {
    empresaIds: string[];
    deleteAvisoGlobal: boolean;
  }) => Promise<ProductionCleanupResult>;
  createWhatsAppLead: (
    payload: CreateWhatsAppLeadPayload
  ) => Promise<WhatsAppLeadRecord | null>;
  updateWhatsAppLeadStatus: (
    leadId: string,
    statusLead: WhatsAppLeadStatus,
    options?: { empresaConvertidaId?: string; silent?: boolean }
  ) => Promise<void>;
  deleteWhatsAppLead: (leadId: string) => Promise<void>;
  logout: () => Promise<void>;
  updateOwnProfile: (params: { name: string; phone: string; email: string }) => void;
  changeOwnPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  updateShopSettings: (settings: ShopSettings) => void;
  findByPlate: (plateQuery: string) => {
    vehicle: Vehicle;
    customer: Customer | undefined;
    orders: WashOrder[];
  } | null;
  updateCustomerVehicleBasicData: (params: {
    vehicleId: string;
    customerId: string;
    customerName: string;
    customerPhone: string;
    plate: string;
    model: string;
    color: string;
    orderId?: string;
    orderNotes?: string;
  }) => Promise<{ ok: boolean; error?: string; updatedPlate?: string }>;
  registerAndStartWash: (
    payload: RegisterAndWashPayload
  ) => Promise<{
    ok: boolean;
    order?: WashOrder;
    duplicateOrder?: WashOrder;
    error?: string;
  }>;
  startWashForExistingVehicle: (params: {
    vehicleId: string;
    serviceType: ServiceType;
    price: number;
    staffId?: string;
    commissionPercent: number;
    notes?: string;
    allowDuplicateOrder?: boolean;
  }) => Promise<{
    ok: boolean;
    order?: WashOrder;
    duplicateOrder?: WashOrder;
    error?: string;
  }>;
  advanceOrderStatus: (orderId: string, nextStatus: WashStatus) => Promise<void>;
  assignOrderStaff: (
    orderId: string,
    staffId: string,
    commissionPercent: number
  ) => Promise<void>;
  addOrderServices: (
    orderId: string,
    additions: { name: string; price: number }[]
  ) => Promise<{ ok: boolean; error?: string }>;
  cancelOrder: (
    orderId: string,
    reason?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  markStaffCommissionsPaid: (staffId: string, orderIds: string[]) => Promise<void>;
  authorizeAdminDiscount: (
    usernameOrEmail: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; adminName?: string }>;
  completeOrderAndPay: (payload: CompleteOrderPayload) => Promise<{
    order: WashOrder | null;
    commissionAmount: number;
    conflict?: boolean;
    error?: string;
  }>;
  refundOrder: (
    orderId: string,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
  addExpense: (params: {
    category: TransactionCategory;
    description: string;
    amount: number;
    paymentMethod: PaymentMethod;
  }) => void;
  adjustInventory: (
    itemId: string,
    delta: number,
    restockCost?: number,
    paymentMethod?: PaymentMethod
  ) => void;
  addInventoryItem: (params: {
    name: string;
    unit: InventoryUnit;
    quantity: number;
    minQuantity: number;
    initialCost?: number;
    paymentMethod?: PaymentMethod;
  }) => void;
  addStaffMember: (params: {
    name: string;
    role: StaffRole;
    perfil?: 'funcionario' | 'recepcionista' | 'caixa' | 'admin';
    phone: string;
    email: string;
    username: string;
    password: string;
    accessEnabled: boolean;
    paymentNote: string;
    defaultCommissionPercent: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateStaffMember: (params: {
    id: string;
    name: string;
    role: StaffRole;
    perfil?: 'funcionario' | 'recepcionista' | 'caixa' | 'admin';
    phone: string;
    email: string;
    username: string;
    newPassword?: string;
    accessEnabled: boolean;
    paymentNote: string;
    defaultCommissionPercent: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  deleteStaffMember: (staffId: string) => void;
  toggleStaffStatus: (staffId: string) => void;
  toggleStaffAccess: (staffId: string) => void;
  resetStaffPassword: (
    staffId: string,
    newPassword?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  addServiceCatalogItem: (name: string, defaultPrice: number) => void;
  updateServiceCatalogItem: (id: string, name: string, defaultPrice: number) => void;
  toggleServiceCatalogItem: (id: string) => void;
  updatePaymentFees: (fees: PaymentFeesConfig) => void;
  sendStaffMessage: (recipientId: string, text: string) => void;
  markStaffMessageRead: (messageId: string) => void;
  resetDemoData: () => void;
}

const LavaFacilContext = createContext<LavaFacilContextValue | null>(null);

function loadEmpresasFromStorage(): EmpresaRecord[] {
  try {
    const raw = localStorage.getItem(EMPRESAS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const mapped = (parsed as EmpresaRecord[]).map((emp) => ({
          ...emp,
          plano: normalizeEmpresaPlan(emp.plano),
        }));
        if (!IS_DEMO_MODE_ENABLED) {
          return mapped.filter((emp) => !isDemoEmpresaId(emp.id));
        }
        return mapped;
      }
    }
  } catch {
    // Fallback
  }
  return IS_DEMO_MODE_ENABLED ? createInitialEmpresasSeed() : [];
}

function loadLocalAdminsFromStorage(): AdminProfile[] {
  const seedA = createInitialSeedState().adminProfile;
  const seedB = createSeedAdminBProfile();
  const seedBasico = createSeedAdminBasicoProfile();
  try {
    const raw = localStorage.getItem(LOCAL_ADMINS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const list = parsed as AdminProfile[];
        if (!IS_DEMO_MODE_ENABLED) {
          return list.filter((a) => !isDemoAdminProfile(a));
        }
        if (!list.some((a) => a.empresaId === SEED_EMPRESA_C_ID)) {
          return [...list, seedBasico];
        }
        return list;
      }
    }
  } catch {
    // Fallback
  }
  return IS_DEMO_MODE_ENABLED ? [seedA, seedBasico, seedB] : [];
}

function loadTenantStateFromStorage(
  empresaId: string,
  empresasList: EmpresaRecord[],
  adminsList: AdminProfile[]
): LavaFacilState {
  if (!IS_DEMO_MODE_ENABLED && isDemoEmpresaId(empresaId)) {
    return createNeutralBlankTenantState();
  }

  if (IS_DEMO_MODE_ENABLED && empresaId === SEED_EMPRESA_A_ID) {
    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${empresaId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LavaFacilState>;
        if (parsed && Array.isArray(parsed.orders)) {
          const seed = createInitialSeedState();
          return {
            ...seed,
            ...parsed,
            empresaId,
            shopSettings: { ...seed.shopSettings, ...(parsed.shopSettings || {}) },
            paymentFees: parsed.paymentFees
              ? {
                  ...DEFAULT_PAYMENT_FEES,
                  ...parsed.paymentFees,
                  creditInstallmentFees: {
                    ...DEFAULT_PAYMENT_FEES.creditInstallmentFees,
                    ...(parsed.paymentFees.creditInstallmentFees || {}),
                  },
                }
              : seed.paymentFees,
          };
        }
      }
    } catch {
      // Fallback
    }
    return createInitialSeedState();
  }

  if (IS_DEMO_MODE_ENABLED && empresaId === SEED_EMPRESA_C_ID) {
    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${empresaId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LavaFacilState>;
        if (parsed && Array.isArray(parsed.orders)) {
          const seed = createBasicoSeedState();
          return {
            ...seed,
            ...parsed,
            empresaId,
            shopSettings: { ...seed.shopSettings, ...(parsed.shopSettings || {}) },
          };
        }
      }
    } catch {
      // Fallback
    }
    return createBasicoSeedState();
  }

  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${empresaId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as LavaFacilState;
      if (parsed && parsed.empresaId === empresaId) {
        return parsed;
      }
    }
  } catch {
    // Fallback
  }

  const empresaMatch = empresasList.find((e) => e.id === empresaId);
  const adminMatch = adminsList.find((a) => a.empresaId === empresaId);
  if (empresaMatch && adminMatch) {
    return createEmptyTenantState(empresaMatch, adminMatch);
  }
  if (IS_DEMO_MODE_ENABLED) {
    return createEmptyTenantState(
      empresaMatch || createInitialEmpresasSeed()[2],
      adminMatch || createSeedAdminBProfile()
    );
  }
  return createNeutralBlankTenantState();
}

function loadInitialSession(): AuthSession | null {
  if (isFirebaseConfigured && auth) {
    return null;
  }
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthSession;
      if (
        parsed &&
        parsed.userId &&
        (parsed.role === 'super_admin' ||
          parsed.role === 'admin' ||
          parsed.role === 'caixa' ||
          parsed.role === 'funcionario')
      ) {
        if (!IS_DEMO_MODE_ENABLED && isDemoEmpresaId(parsed.empresaId)) {
          return null;
        }
        return parsed;
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

function createNeutralBlankTenantState(): LavaFacilState {
  const emptyEmpresa: EmpresaRecord = {
    id: '',
    nomeFantasia: 'LavaFácil',
    cnpj: '',
    nomeDono: '',
    email: '',
    telefone: '',
    plano: 'patio_organizado',
    status: 'aguardando_aprovacao',
    ativo: false,
    ownerUid: '',
    createdAt: '',
  };
  const emptyAdmin: AdminProfile = {
    id: '',
    empresaId: '',
    name: '',
    username: '',
    email: '',
    phone: '',
    passwordHash: '',
    role: 'admin',
  };
  return createEmptyTenantState(emptyEmpresa, emptyAdmin);
}

function purgeCloudTenantLocalStorage() {
  purgeCloudTenantStorage();
}

function loadWhatsAppLeadsFromStorage(): WhatsAppLeadRecord[] {
  if (isFirebaseConfigured) return [];
  try {
    const raw = localStorage.getItem(WHATSAPP_LEADS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as WhatsAppLeadRecord[];
      }
    }
  } catch {
    // Ignore storage issues
  }
  return [];
}

export function LavaFacilProvider({ children }: { children: React.ReactNode }) {
  const [empresas, setEmpresas] = useState<EmpresaRecord[]>(() =>
    isFirebaseConfigured ? [] : loadEmpresasFromStorage()
  );
  const [whatsappLeads, setWhatsappLeads] = useState<WhatsAppLeadRecord[]>(() =>
    loadWhatsAppLeadsFromStorage()
  );
  const [localAdmins, setLocalAdmins] = useState<AdminProfile[]>(() =>
    isFirebaseConfigured ? [] : loadLocalAdminsFromStorage()
  );
  const [localSuperAdminAuth, setLocalSuperAdminAuth] =
    useState<LocalSuperAdminAuthRecord | null>(() =>
      isFirebaseConfigured ? null : loadLocalSuperAdminAuthFromStorage()
    );
  const [session, setSession] = useState<AuthSession | null>(() =>
    loadInitialSession()
  );
  const [state, setState] = useState<LavaFacilState>(() => {
    if (isFirebaseConfigured) {
      return createNeutralBlankTenantState();
    }
    const initialEmpresas = loadEmpresasFromStorage();
    const initialAdmins = loadLocalAdminsFromStorage();
    const initialSess = loadInitialSession();
    const targetEmpId =
      initialSess?.empresaId &&
      initialSess.empresaId !== SEED_PLATFORM_EMPRESA_ID
        ? initialSess.empresaId
        : IS_DEMO_MODE_ENABLED
        ? SEED_EMPRESA_A_ID
        : '';
    if (!targetEmpId) {
      return createNeutralBlankTenantState();
    }
    return loadTenantStateFromStorage(targetEmpId, initialEmpresas, initialAdmins);
  });

  const [cloudStatus, setCloudStatus] = useState<CloudConnectionStatus>(
    isFirebaseConfigured ? 'connecting' : 'offline'
  );
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(
    isFirebaseConfigured
  );
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authUsuarioDoc, setAuthUsuarioDoc] = useState<UsuarioPerfilDoc | null>(
    null
  );
  const [cloudActiveEmpresa, setCloudActiveEmpresa] =
    useState<EmpresaRecord | null>(null);
  const [cloudPlatformUsuarios, setCloudPlatformUsuarios] = useState<
    UsuarioPerfilDoc[]
  >([]);
  const [platformAnnouncement, setPlatformAnnouncement] =
    useState<PlatformAnnouncement | null>(() => {
      if (isFirebaseConfigured) return null;
      try {
        const raw = localStorage.getItem(PLATFORM_ANNOUNCEMENT_KEY);
        if (raw) return JSON.parse(raw) as PlatformAnnouncement;
      } catch {
        // Ignore
      }
      return null;
    });
  const [superAdminCompany, setSuperAdminCompany] =
    useState<SuperAdminCompanyProfile>(() => {
      if (isFirebaseConfigured) return createSuperAdminCompanySeed();
      try {
        const raw = localStorage.getItem(SUPER_ADMIN_COMPANY_STORAGE_KEY);
        if (raw) {
          return {
            ...createSuperAdminCompanySeed(),
            ...(JSON.parse(raw) as Partial<SuperAdminCompanyProfile>),
          };
        }
      } catch {
        // Ignore
      }
      return createSuperAdminCompanySeed();
    });
  const [justRegisteredEmpresa, setJustRegisteredEmpresa] = useState(false);
  const [hasSessionInitialPassword, setHasSessionInitialPassword] =
    useState(false);

  const [activeTab, setActiveTabState] = useState<AppTab>('inicio');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastSeqRef = useRef(0);
  const isSigningUpRef = useRef(false);
  const migratedDueAtIdsRef = useRef<Set<string>>(new Set());
  const sessionInitialPasswordRef = useRef<string | null>(null);
  const pendingSuperAdminMustChangeRef = useRef<boolean>(false);
  const startUserListenersRef = useRef<
    ((fbUser: User, perfilDoc: UsuarioPerfilDoc, initialEmpresa?: EmpresaRecord | null) => void) | null
  >(null);
  const inFlightCreatePlateKeysRef = useRef<Set<string>>(new Set());
  const inFlightCompleteOrderIdsRef = useRef<Set<string>>(new Set());
  const recentOrderCommitsRef = useRef<
    Map<string, { order: WashOrder; expiresAt: number }>
  >(new Map());

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      toastSeqRef.current += 1;
      const id = `toast-${Date.now()}-${toastSeqRef.current}`;
      setToast({ id, text, tone });
    },
    []
  );

  // Firebase Auth state + multi-tenant Cloud Firestore listeners
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setCloudStatus('offline');
      setIsInitialLoading(false);
      return;
    }

    const currentAuth = auth;
    let cancelled = false;
    let unsubscribeEmpresaStatus = () => {};
    let unsubscribeTenantCollections = () => {};
    let unsubscribeAllEmpresas = () => {};
    let unsubscribeAllUsuarios = () => {};
    let unsubscribeAnnouncement = () => {};
    let unsubscribeSuperCompany = () => {};
    let unsubscribeWhatsAppLeads = () => {};
    let currentSubscribedTenantEmpresaId: string | null = null;
    let loadingGuardTimer: number | null = null;
    let expiryTimer: number | null = null;

    const clearLoadingGuard = () => {
      if (loadingGuardTimer !== null) {
        window.clearTimeout(loadingGuardTimer);
        loadingGuardTimer = null;
      }
    };

    const clearExpiryTimer = () => {
      if (expiryTimer !== null) {
        window.clearTimeout(expiryTimer);
        expiryTimer = null;
      }
    };

    const armLoadingGuard = () => {
      clearLoadingGuard();
      loadingGuardTimer = window.setTimeout(() => {
        if (!cancelled) {
          setIsInitialLoading(false);
        }
      }, 10000);
    };

    const cleanupDataListeners = () => {
      clearLoadingGuard();
      clearExpiryTimer();
      unsubscribeEmpresaStatus();
      unsubscribeEmpresaStatus = () => {};
      unsubscribeTenantCollections();
      unsubscribeTenantCollections = () => {};
      unsubscribeAllEmpresas();
      unsubscribeAllEmpresas = () => {};
      unsubscribeAllUsuarios();
      unsubscribeAllUsuarios = () => {};
      unsubscribeAnnouncement();
      unsubscribeAnnouncement = () => {};
      unsubscribeSuperCompany();
      unsubscribeSuperCompany = () => {};
      unsubscribeWhatsAppLeads();
      unsubscribeWhatsAppLeads = () => {};
      currentSubscribedTenantEmpresaId = null;
    };

    const handleOnline = () => {
      setCloudStatus((prev) => (prev === 'offline' ? 'connecting' : prev));
      void testConnection().then((ok) => {
        if (!cancelled) setCloudStatus(ok ? 'connected' : 'offline');
      });
    };
    const handleOffline = () => {
      if (!cancelled) setCloudStatus('offline');
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        if (!navigator.onLine) {
          setCloudStatus('offline');
          return;
        }
        void testConnection().then((ok) => {
          if (!cancelled) setCloudStatus(ok ? 'connected' : 'offline');
        });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const startUserListeners = (
      fbUser: User,
      perfilDoc: UsuarioPerfilDoc,
      initialEmpresa?: EmpresaRecord | null
    ) => {
      cleanupDataListeners();
      armLoadingGuard();

      if (perfilDoc.perfil === 'super_admin') {
        setCloudActiveEmpresa(null);
        setState(createNeutralBlankTenantState());
        if (perfilDoc.mustChangePassword) {
          setEmpresas([]);
          setWhatsappLeads([]);
          setCloudPlatformUsuarios([]);
          setPlatformAnnouncement(null);
          clearLoadingGuard();
          setIsInitialLoading(false);
          return;
        }
        void ensureSuperAdminCompanyInFirestore();
        unsubscribeAllEmpresas = subscribeToAllEmpresas({
          onEmpresas: (list) => {
            if (!cancelled) setEmpresas(list);
          },
          onInitialReady: () => {
            clearLoadingGuard();
            if (!cancelled) setIsInitialLoading(false);
          },
          onSyncStatus: (connected) => {
            if (!cancelled) {
              setCloudStatus(
                connected && navigator.onLine ? 'connected' : 'offline'
              );
            }
          },
        });
        unsubscribeAllUsuarios = subscribeToAllUsuariosForSuperAdmin({
          onUsuarios: (list) => {
            if (!cancelled) setCloudPlatformUsuarios(list);
          },
        });
        unsubscribeAnnouncement = subscribeToPlatformAnnouncement({
          onAnnouncement: (ann) => {
            if (!cancelled) setPlatformAnnouncement(ann);
          },
        });
        unsubscribeSuperCompany = subscribeToSuperAdminCompany({
          onCompany: (company) => {
            if (!cancelled) {
              setSuperAdminCompany(company || createSuperAdminCompanySeed());
            }
          },
        });
        unsubscribeWhatsAppLeads = subscribeToWhatsAppLeadsForSuperAdmin({
          onLeads: (list) => {
            if (!cancelled) setWhatsappLeads(list);
          },
        });
        return;
      }

      const handleEmpresaSnapshot = (emp: EmpresaRecord | null) => {
        if (cancelled) return;
        clearExpiryTimer();
        setCloudActiveEmpresa(emp);

        const isPendingMandatoryPassword = Boolean(perfilDoc.mustChangePassword);

        if (
          !emp ||
          emp.status !== 'ativo' ||
          !emp.ativo ||
          isEmpresaExpired(emp) ||
          isPendingMandatoryPassword
        ) {
          clearLoadingGuard();
          unsubscribeTenantCollections();
          unsubscribeTenantCollections = () => {};
          unsubscribeAnnouncement();
          unsubscribeAnnouncement = () => {};
          currentSubscribedTenantEmpresaId = null;
          if (emp) {
            setState(
              createEmptyTenantState(emp, {
                id: perfilDoc.id,
                empresaId: emp.id,
                name: perfilDoc.nome,
                username: perfilDoc.usuario,
                email: perfilDoc.email,
                phone: perfilDoc.telefone,
                passwordHash: '',
                role: 'admin',
              })
            );
          }
          setIsInitialLoading(false);
          return;
        }

        const dueIso =
          emp.assinaturaStatusPagamento === 'isento'
            ? undefined
            : emp.dueAt ||
              computeDueAtIsoFromYmd(
                emp.assinaturaProximoVencimento || emp.dueDate
              );
        if (dueIso) {
          const remainingMs = new Date(dueIso).getTime() - Date.now();
          if (remainingMs > 0 && remainingMs <= 86400000) {
            expiryTimer = window.setTimeout(() => {
              if (!cancelled) {
                handleEmpresaSnapshot(emp);
              }
            }, remainingMs + 500);
          }
        }

        // Empresa está ATIVA -> assina apenas os dados isolados daquele empresaId
        if (currentSubscribedTenantEmpresaId === emp.id) {
          return;
        }
        currentSubscribedTenantEmpresaId = emp.id;
        setState(
          createEmptyTenantState(emp, {
            id: perfilDoc.id,
            empresaId: emp.id,
            name: perfilDoc.nome,
            username: perfilDoc.usuario,
            email: perfilDoc.email,
            phone: perfilDoc.telefone,
            passwordHash: '',
            role: 'admin',
          })
        );
        unsubscribeTenantCollections();
        unsubscribeTenantCollections = subscribeToLavaFacilCollections(
          {
            onPatchState: (updater) => {
              if (!cancelled) {
                setState((prev) => {
                  const next = updater(prev);
                  const guards = recentOrderCommitsRef.current;
                  if (guards.size === 0 || next.orders === prev.orders) {
                    return next;
                  }
                  const nowTs = Date.now();
                  for (const [id, entry] of guards.entries()) {
                    if (entry.expiresAt <= nowTs) {
                      guards.delete(id);
                    }
                  }
                  if (guards.size === 0) return next;

                  let patched = false;
                  const seenIds = new Set<string>();
                  const mergedOrders = next.orders.map((ord) => {
                    seenIds.add(ord.id);
                    const guard = guards.get(ord.id);
                    if (!guard) return ord;
                    const incomingVer = ord.version ?? 1;
                    const guardedVer = guard.order.version ?? 1;
                    const incomingMatchesOrNewer =
                      incomingVer > guardedVer ||
                      (incomingVer === guardedVer &&
                        ord.status === guard.order.status) ||
                      (isOrderTerminal(ord) && !isOrderTerminal(guard.order));
                    if (incomingMatchesOrNewer) {
                      guards.delete(ord.id);
                      return ord;
                    }
                    patched = true;
                    return guard.order;
                  });
                  for (const [id, guard] of guards.entries()) {
                    if (
                      !seenIds.has(id) &&
                      guard.order.empresaId === next.empresaId
                    ) {
                      patched = true;
                      mergedOrders.unshift(guard.order);
                    }
                  }
                  if (!patched) return next;
                  mergedOrders.sort(
                    (a, b) =>
                      new Date(b.createdAt).getTime() -
                      new Date(a.createdAt).getTime()
                  );
                  return { ...next, orders: mergedOrders };
                });
              }
            },
            onInitialReady: () => {
              clearLoadingGuard();
              if (!cancelled) setIsInitialLoading(false);
            },
            onSyncStatus: (connected) => {
              if (!cancelled) {
                setCloudStatus(
                  connected && navigator.onLine ? 'connected' : 'offline'
                );
              }
            },
            onOwnAccessRevoked: () => {
              if (!cancelled) {
                void signOut(currentAuth);
                setSession(null);
                showToast(
                  'Seu acesso foi bloqueado pelo administrador.',
                  'warning'
                );
              }
            },
            onOwnUsuarioUpdate: (updatedDoc) => {
              if (!cancelled) {
                setAuthUsuarioDoc(updatedDoc);
                if (
                  updatedDoc.mustChangePassword &&
                  updatedDoc.perfil !== 'super_admin'
                ) {
                  unsubscribeTenantCollections();
                  unsubscribeTenantCollections = () => {};
                  unsubscribeAnnouncement();
                  unsubscribeAnnouncement = () => {};
                  currentSubscribedTenantEmpresaId = null;
                }
              }
            },
          },
          {
            uid: fbUser.uid,
            userRole: perfilDoc.perfil,
            empresaId: emp.id,
          }
        );
        unsubscribeAnnouncement();
        unsubscribeAnnouncement = subscribeToPlatformAnnouncement({
          onAnnouncement: (ann) => {
            if (!cancelled) setPlatformAnnouncement(ann);
          },
        });
      };

      if (initialEmpresa) {
        handleEmpresaSnapshot(initialEmpresa);
      }

      unsubscribeEmpresaStatus = subscribeToSingleEmpresa(perfilDoc.empresaId, {
        onEmpresa: handleEmpresaSnapshot,
        onSyncStatus: (connected) => {
          if (!cancelled) {
            setCloudStatus(
              connected && navigator.onLine ? 'connected' : 'offline'
            );
          }
        },
      });
    };

    startUserListenersRef.current = startUserListeners;

    const unsubscribeAuth = onAuthStateChanged(currentAuth, async (fbUser) => {
      if (isSigningUpRef.current) return;

      cleanupDataListeners();

      if (cancelled) return;
      setAuthUser(fbUser);

      if (!fbUser) {
        sessionInitialPasswordRef.current = null;
        setHasSessionInitialPassword(false);
        setAuthUsuarioDoc(null);
        setCloudActiveEmpresa(null);
        setCloudPlatformUsuarios([]);
        setEmpresas([]);
        setWhatsappLeads([]);
        setPlatformAnnouncement(null);
        setSuperAdminCompany(createSuperAdminCompanySeed());
        setState(createNeutralBlankTenantState());
        setSession(null);
        setActiveTabState('inicio');
        setJustRegisteredEmpresa(false);
        purgeCloudTenantLocalStorage();
        setIsInitialLoading(false);
        const reachable = await testConnection();
        if (!cancelled) {
          setCloudStatus(reachable && navigator.onLine ? 'connected' : 'offline');
        }
        return;
      }

      setIsInitialLoading(true);
      try {
        const reachable = await testConnection();
        if (!reachable && !navigator.onLine) {
          if (!cancelled) {
            setCloudStatus('offline');
            setIsInitialLoading(false);
          }
          return;
        }

        await inicializarDadosPadrao(fbUser, {
          mustChangePassword: pendingSuperAdminMustChangeRef.current,
        });
        const perfilDoc = await fetchUsuarioDocByUid(fbUser.uid);

        if (cancelled) return;

        if (!perfilDoc || (perfilDoc.perfil !== 'super_admin' && !perfilDoc.empresaId)) {
          setAuthUsuarioDoc(null);
          setCloudActiveEmpresa(null);
          setCloudPlatformUsuarios([]);
          setEmpresas([]);
          setWhatsappLeads([]);
          setPlatformAnnouncement(null);
          setState(createNeutralBlankTenantState());
          setSession(null);
          setActiveTabState('inicio');
          purgeCloudTenantLocalStorage();
          setIsInitialLoading(false);
          return;
        }

        if (!perfilDoc.ativo) {
          await signOut(currentAuth);
          if (!cancelled) {
            setAuthUsuarioDoc(null);
            setCloudActiveEmpresa(null);
            setCloudPlatformUsuarios([]);
            setEmpresas([]);
            setWhatsappLeads([]);
            setPlatformAnnouncement(null);
            setState(createNeutralBlankTenantState());
            setSession(null);
            setActiveTabState('inicio');
            purgeCloudTenantLocalStorage();
            setIsInitialLoading(false);
            showToast(
              'Seu acesso está bloqueado no momento. Fale com o administrador.',
              'warning'
            );
          }
          return;
        }

        const empDoc =
          perfilDoc.perfil !== 'super_admin'
            ? await fetchEmpresaDocById(perfilDoc.empresaId)
            : null;

        if (cancelled) return;

        setAuthUsuarioDoc(perfilDoc);
        setSession({
          userId: fbUser.uid,
          role: perfilDoc.perfil,
          empresaId: perfilDoc.empresaId,
        });
        setActiveTabState(perfilDoc.perfil === 'caixa' ? 'caixa' : 'inicio');

        startUserListeners(fbUser, perfilDoc, empDoc);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('operationType')) {
          throw err;
        }
        if (!cancelled) {
          setCloudStatus('offline');
          setIsInitialLoading(false);
        }
      }
    });

    return () => {
      cancelled = true;
      startUserListenersRef.current = null;
      unsubscribeAuth();
      cleanupDataListeners();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [showToast]);

  const activeEmpresa: EmpresaRecord | null = useMemo(() => {
    if (!session || session.role === 'super_admin') return null;
    if (isFirebaseConfigured && cloudActiveEmpresa) {
      return cloudActiveEmpresa;
    }
    const targetId = session.empresaId || state.empresaId;
    return empresas.find((e) => e.id === targetId) || null;
  }, [session, cloudActiveEmpresa, empresas, state.empresaId]);

  const currentUser: AuthenticatedUser | null = useMemo(() => {
    if (!session) return null;

    if (session.role === 'super_admin') {
      const seedSuper = createSuperAdminSeed();
      if (authUsuarioDoc && authUsuarioDoc.perfil === 'super_admin') {
        return {
          id: authUsuarioDoc.id,
          empresaId: authUsuarioDoc.empresaId,
          name: authUsuarioDoc.nome,
          username: authUsuarioDoc.usuario,
          email: authUsuarioDoc.email,
          phone: authUsuarioDoc.telefone,
          cpf: authUsuarioDoc.cpf || seedSuper.cpf,
          role: 'super_admin',
          mustChangePassword: Boolean(authUsuarioDoc.mustChangePassword),
        };
      }
      return {
        id: seedSuper.id,
        empresaId: seedSuper.empresaId,
        name: superAdminCompany.responsavelNome || seedSuper.nome,
        username: seedSuper.usuario,
        email: superAdminCompany.responsavelEmail || seedSuper.email,
        phone: superAdminCompany.responsavelTelefone || seedSuper.telefone,
        cpf: superAdminCompany.responsavelCpf || seedSuper.cpf,
        role: 'super_admin',
        mustChangePassword: localSuperAdminAuth
          ? localSuperAdminAuth.mustChangePassword
          : true,
      };
    }

    if (session.role === 'admin') {
      if (authUsuarioDoc && authUsuarioDoc.id === session.userId) {
        return {
          id: authUsuarioDoc.id,
          empresaId: authUsuarioDoc.empresaId,
          name:
            state.adminProfile.id === session.userId
              ? state.adminProfile.name
              : authUsuarioDoc.nome,
          username: authUsuarioDoc.usuario,
          email:
            state.adminProfile.id === session.userId
              ? state.adminProfile.email
              : authUsuarioDoc.email,
          phone:
            state.adminProfile.id === session.userId
              ? state.adminProfile.phone
              : authUsuarioDoc.telefone,
          role: 'admin',
          mustChangePassword: Boolean(authUsuarioDoc.mustChangePassword),
        };
      }
      const staffAdminMatch = state.staff.find(
        (s) => s.id === session.userId && s.perfil === 'admin'
      );
      if (staffAdminMatch) {
        if (!staffAdminMatch.accessEnabled) return null;
        return {
          id: staffAdminMatch.id,
          empresaId: staffAdminMatch.empresaId || state.empresaId,
          name: staffAdminMatch.name,
          username: staffAdminMatch.username,
          email: staffAdminMatch.email,
          phone: staffAdminMatch.phone,
          role: 'admin',
          staffRoleLabel: staffAdminMatch.role,
          mustChangePassword: Boolean(staffAdminMatch.mustChangePassword),
        };
      }
      const localAdm =
        localAdmins.find((a) => a.id === session.userId) || state.adminProfile;
      if (localAdm && localAdm.id === session.userId) {
        return {
          id: localAdm.id,
          empresaId: localAdm.empresaId || state.empresaId,
          name: localAdm.name,
          username: localAdm.username,
          email: localAdm.email,
          phone: localAdm.phone,
          role: 'admin',
          mustChangePassword: Boolean(localAdm.mustChangePassword),
        };
      }
    }

    if (session.role === 'funcionario' || session.role === 'caixa') {
      const staffMatch = state.staff.find((s) => s.id === session.userId);
      if (staffMatch && session.role === 'funcionario') {
        if (!staffMatch.accessEnabled) return null;
        return {
          id: staffMatch.id,
          empresaId: staffMatch.empresaId || state.empresaId,
          name: staffMatch.name,
          username: staffMatch.username,
          email: staffMatch.email,
          phone: staffMatch.phone,
          role: 'funcionario',
          staffRoleLabel: staffMatch.role,
          mustChangePassword: Boolean(
            staffMatch.mustChangePassword ?? authUsuarioDoc?.mustChangePassword
          ),
        };
      }
      if (
        staffMatch &&
        session.role === 'caixa' &&
        !isFirebaseConfigured
      ) {
        if (!staffMatch.accessEnabled) return null;
        return {
          id: staffMatch.id,
          empresaId: staffMatch.empresaId || state.empresaId,
          name: staffMatch.name,
          username: staffMatch.username,
          email: staffMatch.email,
          phone: staffMatch.phone,
          role: 'caixa',
          staffRoleLabel: staffMatch.role,
          mustChangePassword: Boolean(staffMatch.mustChangePassword),
        };
      }
      if (
        authUsuarioDoc &&
        authUsuarioDoc.id === session.userId &&
        authUsuarioDoc.ativo
      ) {
        return {
          id: authUsuarioDoc.id,
          empresaId: authUsuarioDoc.empresaId,
          name: authUsuarioDoc.nome,
          username: authUsuarioDoc.usuario,
          email: authUsuarioDoc.email,
          phone: authUsuarioDoc.telefone,
          role: session.role,
          staffRoleLabel: resolveStaffRoleLabel(
            authUsuarioDoc.cargo,
            session.role
          ),
          mustChangePassword: Boolean(authUsuarioDoc.mustChangePassword),
        };
      }
    }
    return null;
  }, [
    session,
    state.adminProfile,
    state.staff,
    state.empresaId,
    authUsuarioDoc,
    localAdmins,
    localSuperAdminAuth,
    superAdminCompany.responsavelCpf,
    superAdminCompany.responsavelEmail,
    superAdminCompany.responsavelNome,
    superAdminCompany.responsavelTelefone,
  ]);

  const roleCapabilities = useMemo(
    () => getRoleCapabilities(currentUser),
    [currentUser]
  );
  const isSuperAdmin = roleCapabilities.isSuperAdmin;
  const isAdmin = roleCapabilities.isAdmin;
  const isCaixa = roleCapabilities.isCaixa;
  const isRecepcionista = roleCapabilities.isRecepcionista;
  const isFuncionarioOperacional = roleCapabilities.isFuncionarioOperacional;
  const mustChangePassword = Boolean(
    currentUser && currentUser.mustChangePassword
  );
  const hasPasswordAuthProvider = useMemo(() => {
    if (!isFirebaseConfigured || !authUser) return true;
    return authUser.providerData.some((p) => p.providerId === 'password');
  }, [authUser]);
  const currentPlan: EmpresaPlan = useMemo(
    () => normalizeEmpresaPlan(activeEmpresa?.plano),
    [activeEmpresa?.plano]
  );
  const currentPlanTier: PlanTierId = useMemo(
    () => resolveEmpresaPlanTier(activeEmpresa, state.shopSettings),
    [activeEmpresa, state.shopSettings]
  );
  const currentBillingCycle: BillingCycle = useMemo(
    () => resolveEmpresaBillingCycle(activeEmpresa, state.shopSettings),
    [activeEmpresa, state.shopSettings]
  );
  const planCapabilities = useMemo(
    () => getPlanCapabilities(currentPlanTier, currentBillingCycle),
    [currentPlanTier, currentBillingCycle]
  );
  const trialInfo = useMemo(
    () => resolveEmpresaTrialInfo(activeEmpresa, state.shopSettings),
    [activeEmpresa, state.shopSettings]
  );
  const activeUsersCount = useMemo(
    () => 1 + state.staff.filter((s) => s.accessEnabled !== false).length,
    [state.staff]
  );
  const isPro = planCapabilities.allowProFinanceiroEstoque;
  const currentEmpresaId =
    currentUser?.empresaId || state.empresaId || '';

  // Migração automática leve: preenche dueAt (Timestamp) em empresas antigas quando Super Admin abre o painel
  useEffect(() => {
    if (!isSuperAdmin || mustChangePassword || !isFirebaseConfigured || empresas.length === 0) return;
    for (const emp of empresas) {
      if (migratedDueAtIdsRef.current.has(emp.id)) continue;
      if (emp.dueAt !== undefined) {
        migratedDueAtIdsRef.current.add(emp.id);
        continue;
      }
      const hasValidYmd = /^\d{4}-\d{2}-\d{2}$/.test(
        (emp.assinaturaProximoVencimento || emp.dueDate || '').trim()
      );
      if (emp.assinaturaStatusPagamento === 'isento' || hasValidYmd) {
        migratedDueAtIdsRef.current.add(emp.id);
        void syncEmpresaDueAtInFirestore(emp);
      }
    }
  }, [isSuperAdmin, mustChangePassword, empresas]);

  // Ensure session is cleared if an employee gets blocked while logged in
  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      if (authUser && session?.role === 'funcionario') {
        const staffMatch = state.staff.find((s) => s.id === session.userId);
        if (staffMatch && !staffMatch.accessEnabled) {
          void signOut(auth);
          setSession(null);
          showToast(
            'Seu acesso foi bloqueado pelo administrador.',
            'warning'
          );
        }
      }
      return;
    }
    if (session && !currentUser) {
      setSession(null);
    }
  }, [authUser, session, currentUser, state.staff, showToast]);

  // Enforce allowed screens per role
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'admin' && activeTab === 'caixa') {
      setActiveTabState('inicio');
      return;
    }
    if (
      currentUser.role === 'caixa' &&
      activeTab !== 'caixa' &&
      activeTab !== 'financeiro'
    ) {
      setActiveTabState('caixa');
      return;
    }
    if (currentUser.role === 'funcionario' && activeTab !== 'inicio') {
      setActiveTabState('inicio');
    }
  }, [currentUser, activeTab]);

  const setActiveTab = useCallback(
    (tab: AppTab) => {
      if (isCaixa) {
        setActiveTabState(tab === 'financeiro' ? 'financeiro' : 'caixa');
        return;
      }
      if (!isAdmin) {
        setActiveTabState('inicio');
        return;
      }
      setActiveTabState(tab === 'caixa' ? 'inicio' : tab);
    },
    [isAdmin, isCaixa]
  );

  useEffect(() => {
    if (isFirebaseConfigured) {
      purgeCloudTenantLocalStorage();
      return;
    }
    if (!IS_DEMO_MODE_ENABLED) {
      purgeResidualDemoLocalStorage();
    }
  }, []);

  useEffect(() => {
    if (isFirebaseConfigured) {
      purgeCloudTenantLocalStorage();
      return;
    }
    if (!state.empresaId || state.empresaId === SEED_PLATFORM_EMPRESA_ID) return;
    if (!IS_DEMO_MODE_ENABLED && isDemoEmpresaId(state.empresaId)) return;
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PREFIX}${state.empresaId}`,
        JSON.stringify(state)
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  useEffect(() => {
    if (isFirebaseConfigured) return;
    try {
      localStorage.setItem(EMPRESAS_STORAGE_KEY, JSON.stringify(empresas));
    } catch {
      // Ignore
    }
  }, [empresas]);

  useEffect(() => {
    if (isFirebaseConfigured) return;
    try {
      localStorage.setItem(
        WHATSAPP_LEADS_STORAGE_KEY,
        JSON.stringify(whatsappLeads)
      );
    } catch {
      // Ignore
    }
  }, [whatsappLeads]);

  useEffect(() => {
    if (isFirebaseConfigured) return;
    try {
      localStorage.setItem(
        LOCAL_ADMINS_STORAGE_KEY,
        JSON.stringify(localAdmins)
      );
    } catch {
      // Ignore
    }
  }, [localAdmins]);

  useEffect(() => {
    if (isFirebaseConfigured) return;
    try {
      if (session) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore
    }
  }, [session]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    if (isFirebaseConfigured || !platformAnnouncement) return;
    try {
      localStorage.setItem(
        PLATFORM_ANNOUNCEMENT_KEY,
        JSON.stringify(platformAnnouncement)
      );
    } catch {
      // Ignore
    }
  }, [platformAnnouncement]);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const finalizeCloudSession = useCallback(
    async (
      fbUser: User,
      perfilDoc: UsuarioPerfilDoc,
      options?: { initialPassword?: string; startListenersNow?: boolean }
    ) => {
      const empDoc =
        perfilDoc.perfil !== 'super_admin'
          ? await fetchEmpresaDocById(perfilDoc.empresaId)
          : null;

      if (perfilDoc.perfil === 'super_admin') {
        setState(createNeutralBlankTenantState());
      } else {
        setState((prev) =>
          prev.empresaId === perfilDoc.empresaId
            ? prev
            : empDoc
            ? createEmptyTenantState(empDoc, {
                id: perfilDoc.id,
                empresaId: empDoc.id,
                name: perfilDoc.nome,
                username: perfilDoc.usuario,
                email: perfilDoc.email,
                phone: perfilDoc.telefone,
                passwordHash: '',
                role: 'admin',
              })
            : createNeutralBlankTenantState()
        );
      }

      setAuthUser(fbUser);
      setCloudActiveEmpresa(empDoc);
      setAuthUsuarioDoc(perfilDoc);
      if (perfilDoc.mustChangePassword && options?.initialPassword) {
        sessionInitialPasswordRef.current = options.initialPassword;
        setHasSessionInitialPassword(true);
      } else {
        sessionInitialPasswordRef.current = null;
        setHasSessionInitialPassword(false);
      }
      setSession({
        userId: fbUser.uid,
        role: perfilDoc.perfil,
        empresaId: perfilDoc.empresaId,
      });
      setActiveTabState(perfilDoc.perfil === 'caixa' ? 'caixa' : 'inicio');
      if (options?.startListenersNow) {
        startUserListenersRef.current?.(fbUser, perfilDoc, empDoc);
      }
      showToast(
        perfilDoc.mustChangePassword
          ? 'Defina uma nova senha pessoal para continuar.'
          : perfilDoc.perfil === 'super_admin'
          ? 'Bem-vindo ao Painel da Plataforma!'
          : `Bem-vindo, ${perfilDoc.nome.split(' ')[0]}!`,
        perfilDoc.mustChangePassword ? 'info' : 'success'
      );
    },
    [showToast]
  );

  const login = useCallback(
    async (
      identifier: string,
      password: string
    ): Promise<{
      ok: boolean;
      error?: string;
      needsEmailVerification?: boolean;
      verificationEmail?: string;
    }> => {
      const cleanId = normalizeUsername(identifier);
      if (!cleanId || !password) {
        return { ok: false, error: 'Informe o usuário e a senha.' };
      }

      setJustRegisteredEmpresa(false);

      // Firebase Authentication real
      if (isFirebaseConfigured && auth) {
        const authEmail = usernameToFirebaseEmail(identifier);
        if (!authEmail) {
          return { ok: false, error: 'Informe um usuário válido.' };
        }

        const isPrimarySuper = authEmail === PRIMARY_SUPER_ADMIN_EMAIL;
        const superMustChangeOnSeed = isPrimarySuper && password === '123456';
        let createdNewAuthUser = false;

        try {
          let cred;
          try {
            cred = await signInWithEmailAndPassword(auth, authEmail, password);
          } catch (err) {
            const code =
              typeof err === 'object' && err !== null && 'code' in err
                ? String((err as { code?: string }).code || '')
                : '';
            const isSeedDemoLogin =
              IS_DEMO_MODE_ENABLED &&
              ((authEmail === LEGACY_SUPER_ADMIN_EMAIL && password === '123456') ||
                (authEmail === 'admin@lavafacil.app' && password === '123456') ||
                (authEmail === 'joao@lavafacil.app' && password === '123456') ||
                (authEmail === 'caixa@lavafacil.app' && password === '123456') ||
                (authEmail === 'basico@lavafacil.app' && password === '123456') ||
                (authEmail === 'adminb@lavafacil.app' && password === '123456'));

            const shouldCreateSuperOrSeed =
              (isPrimarySuper || isSeedDemoLogin) &&
              (code === 'auth/user-not-found' ||
                code === 'auth/invalid-credential' ||
                code === 'auth/invalid-login-credentials');

            if (shouldCreateSuperOrSeed) {
              if (isPrimarySuper && password.trim().length < 6) {
                return {
                  ok: false,
                  error: 'A senha do Super Admin deve ter pelo menos 6 caracteres.',
                };
              }
              isSigningUpRef.current = true;
              if (isPrimarySuper) {
                pendingSuperAdminMustChangeRef.current = superMustChangeOnSeed;
              }
              try {
                cred = await createUserWithEmailAndPassword(
                  auth,
                  authEmail,
                  password
                );
                createdNewAuthUser = true;
              } catch (createErr) {
                isSigningUpRef.current = false;
                pendingSuperAdminMustChangeRef.current = false;
                const createCode =
                  typeof createErr === 'object' &&
                  createErr !== null &&
                  'code' in createErr
                    ? String((createErr as { code?: string }).code || '')
                    : '';
                if (createCode === 'auth/email-already-in-use') {
                  return {
                    ok: false,
                    error: isPrimarySuper
                      ? `A conta ${PRIMARY_SUPER_ADMIN_EMAIL} já existe com outra senha ou pelo Google. Use "Entrar com Google" ou clique em "Esqueci minha senha".`
                      : 'Usuário ou senha incorretos.',
                  };
                }
                return {
                  ok: false,
                  error: translateFirebaseAuthError(createErr),
                };
              }
            } else {
              return { ok: false, error: translateFirebaseAuthError(err) };
            }
          }

          if (isPrimarySuper) {
            pendingSuperAdminMustChangeRef.current = superMustChangeOnSeed;
          }

          await inicializarDadosPadrao(cred.user, {
            mustChangePassword: superMustChangeOnSeed,
          });
          const perfilDoc = await fetchUsuarioDocByUid(cred.user.uid);
          isSigningUpRef.current = false;

          if (
            !perfilDoc &&
            isPrimarySuper &&
            !cred.user.emailVerified
          ) {
            await sendEmailVerification(cred.user).catch(() => {});
            setAuthUser(cred.user);
            return {
              ok: false,
              needsEmailVerification: true,
              verificationEmail: authEmail,
              error: createdNewAuthUser
                ? `Conta criada para ${authEmail}! Confirme o link enviado no seu e-mail para liberar o painel (ou clique em "Entrar com Google").`
                : `Confirme o link de verificação enviado para ${authEmail} para liberar o primeiro acesso (ou clique em "Entrar com Google").`,
            };
          }

          pendingSuperAdminMustChangeRef.current = false;

          if (!perfilDoc || (perfilDoc.perfil !== 'super_admin' && !perfilDoc.empresaId)) {
            await signOut(auth);
            return {
              ok: false,
              error:
                'Perfil não encontrado no banco. Solicite ao administrador para verificar seu usuário.',
            };
          }

          if (!perfilDoc.ativo) {
            await signOut(auth);
            return {
              ok: false,
              error:
                'Seu acesso está bloqueado no momento. Fale com o administrador.',
            };
          }

          await finalizeCloudSession(cred.user, perfilDoc, {
            initialPassword: password,
            startListenersNow: createdNewAuthUser,
          });
          return { ok: true };
        } catch (err) {
          isSigningUpRef.current = false;
          pendingSuperAdminMustChangeRef.current = false;
          return { ok: false, error: translateFirebaseAuthError(err) };
        }
      }

      // Fallback offline caso Firebase não esteja configurado
      const superSeed = createSuperAdminSeed();
      const matchesSuperOffline =
        cleanId === normalizeUsername(PRIMARY_SUPER_ADMIN_EMAIL) ||
        (IS_DEMO_MODE_ENABLED &&
          (cleanId === superSeed.usuario ||
            cleanId === normalizeUsername(LEGACY_SUPER_ADMIN_EMAIL)));

      if (matchesSuperOffline) {
        let superRecord =
          localSuperAdminAuth || loadLocalSuperAdminAuthFromStorage();
        if (!superRecord) {
          superRecord = {
            email: PRIMARY_SUPER_ADMIN_EMAIL,
            passwordHash: await hashPasswordSecure('123456'),
            mustChangePassword: true,
            updatedAt: new Date().toISOString(),
          };
          setLocalSuperAdminAuth(superRecord);
          try {
            localStorage.setItem(
              LOCAL_SUPER_ADMIN_AUTH_KEY,
              JSON.stringify(superRecord)
            );
          } catch {
            // Ignore storage issues
          }
        }
        if (!(await verifyPasswordAsync(password, superRecord.passwordHash))) {
          return { ok: false, error: 'Usuário ou senha incorretos.' };
        }
        if (superRecord.mustChangePassword) {
          sessionInitialPasswordRef.current = password;
          setHasSessionInitialPassword(true);
        } else {
          sessionInitialPasswordRef.current = null;
          setHasSessionInitialPassword(false);
        }
        setState(createNeutralBlankTenantState());
        setSession({
          userId: superSeed.id,
          role: 'super_admin',
          empresaId: SEED_PLATFORM_EMPRESA_ID,
        });
        showToast(
          superRecord.mustChangePassword
            ? 'Defina uma nova senha pessoal para continuar.'
            : 'Bem-vindo ao Painel da Plataforma!',
          superRecord.mustChangePassword ? 'info' : 'success'
        );
        return { ok: true };
      }

      const adminMatch = localAdmins.find(
        (a) =>
          normalizeUsername(a.username) === cleanId ||
          normalizeUsername(a.email) === cleanId
      );
      if (adminMatch) {
        if (!(await verifyPasswordAsync(password, adminMatch.passwordHash))) {
          return { ok: false, error: 'Usuário ou senha incorretos.' };
        }
        if (adminMatch.mustChangePassword) {
          sessionInitialPasswordRef.current = password;
          setHasSessionInitialPassword(true);
        } else {
          sessionInitialPasswordRef.current = null;
          setHasSessionInitialPassword(false);
        }
        const empId = adminMatch.empresaId || SEED_EMPRESA_A_ID;
        setState(loadTenantStateFromStorage(empId, empresas, localAdmins));
        setSession({ userId: adminMatch.id, role: 'admin', empresaId: empId });
        setActiveTabState('inicio');
        showToast(
          adminMatch.mustChangePassword
            ? 'Defina uma nova senha pessoal para continuar.'
            : `Bem-vindo, ${adminMatch.name.split(' ')[0]}!`,
          adminMatch.mustChangePassword ? 'info' : 'success'
        );
        return { ok: true };
      }

      // Procura funcionário nas empresas locais
      for (const emp of empresas) {
        const tenantState = loadTenantStateFromStorage(
          emp.id,
          empresas,
          localAdmins
        );
        const staffMatch = tenantState.staff.find(
          (m) =>
            normalizeUsername(m.username) === cleanId ||
            normalizeUsername(m.email) === cleanId
        );
        if (staffMatch) {
          if (!(await verifyPasswordAsync(password, staffMatch.passwordHash))) {
            return { ok: false, error: 'Usuário ou senha incorretos.' };
          }
          if (!staffMatch.accessEnabled) {
            return {
              ok: false,
              error:
                'Seu acesso está bloqueado no momento. Fale com o administrador.',
            };
          }
          const staffRole =
            staffMatch.perfil === 'caixa'
              ? 'caixa'
              : staffMatch.perfil === 'admin'
              ? 'admin'
              : 'funcionario';
          if (staffMatch.mustChangePassword) {
            sessionInitialPasswordRef.current = password;
            setHasSessionInitialPassword(true);
          } else {
            sessionInitialPasswordRef.current = null;
            setHasSessionInitialPassword(false);
          }
          setState(tenantState);
          setSession({
            userId: staffMatch.id,
            role: staffRole,
            empresaId: emp.id,
          });
          setActiveTabState(staffRole === 'caixa' ? 'caixa' : 'inicio');
          showToast(
            staffMatch.mustChangePassword
              ? 'Defina uma nova senha pessoal para continuar.'
              : `Bem-vindo, ${staffMatch.name.split(' ')[0]}!`,
            staffMatch.mustChangePassword ? 'info' : 'success'
          );
          return { ok: true };
        }
      }

      return { ok: false, error: 'Usuário ou senha incorretos.' };
    },
    [empresas, localAdmins, localSuperAdminAuth, showToast, finalizeCloudSession]
  );

  const loginWithGoogle = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!isFirebaseConfigured || !auth) {
      return {
        ok: false,
        error: 'Login com Google disponível apenas no modo conectado à nuvem.',
      };
    }

    setJustRegisteredEmpresa(false);
    isSigningUpRef.current = true;
    pendingSuperAdminMustChangeRef.current = false;

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);

      await inicializarDadosPadrao(cred.user, { mustChangePassword: false });
      const perfilDoc = await fetchUsuarioDocByUid(cred.user.uid);
      isSigningUpRef.current = false;

      if (!perfilDoc || (perfilDoc.perfil !== 'super_admin' && !perfilDoc.empresaId)) {
        await signOut(auth).catch(() => {});
        const signedEmail = cred.user.email || 'selecionada';
        return {
          ok: false,
          error: isSuperAdminEmail(signedEmail)
            ? 'Não foi possível carregar o perfil do Super Admin. Confirme as regras do Firestore.'
            : `A conta Google (${signedEmail}) ainda não possui usuário cadastrado no LavaFácil.`,
        };
      }

      if (!perfilDoc.ativo) {
        await signOut(auth).catch(() => {});
        return {
          ok: false,
          error: 'Seu acesso está bloqueado no momento. Fale com o administrador.',
        };
      }

      await finalizeCloudSession(cred.user, perfilDoc, {
        startListenersNow: true,
      });
      return { ok: true };
    } catch (err) {
      isSigningUpRef.current = false;
      return { ok: false, error: translateFirebaseAuthError(err) };
    }
  }, [finalizeCloudSession]);

  const verifyPendingSuperAdminEmail = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
    stillUnverified?: boolean;
  }> => {
    if (!isFirebaseConfigured || !auth || !auth.currentUser) {
      return {
        ok: false,
        error: 'Sessão de verificação expirada. Faça login novamente.',
      };
    }
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      if (!auth.currentUser.emailVerified) {
        return {
          ok: false,
          stillUnverified: true,
          error:
            'Seu e-mail ainda não foi confirmado. Clique no link enviado para hjdf1988@gmail.com e tente novamente.',
        };
      }
      await inicializarDadosPadrao(auth.currentUser, {
        mustChangePassword: pendingSuperAdminMustChangeRef.current,
      });
      pendingSuperAdminMustChangeRef.current = false;
      const perfilDoc = await fetchUsuarioDocByUid(auth.currentUser.uid);
      if (!perfilDoc) {
        return {
          ok: false,
          error: 'Não foi possível finalizar o perfil de Super Admin.',
        };
      }
      await finalizeCloudSession(auth.currentUser, perfilDoc, {
        startListenersNow: true,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: translateFirebaseAuthError(err) };
    }
  }, [finalizeCloudSession]);

  const resendVerificationEmail = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!isFirebaseConfigured || !auth || !auth.currentUser) {
      return {
        ok: false,
        error: 'Entre novamente com seu e-mail e senha para reenviar o link.',
      };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      showToast('Novo link de confirmação enviado para o seu e-mail!');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: translateFirebaseAuthError(err) };
    }
  }, [showToast]);

  const requestPasswordReset = useCallback(
    async (
      identifier: string
    ): Promise<{
      ok: boolean;
      error?: string;
      sentTo?: string;
      isInternalUsername?: boolean;
    }> => {
      const trimmed = identifier.trim();
      if (!trimmed) {
        return { ok: false, error: 'Informe seu usuário ou e-mail.' };
      }
      if (!trimmed.includes('@') || !isFirebaseConfigured || !auth) {
        return { ok: false, isInternalUsername: !trimmed.includes('@') };
      }
      try {
        await sendPasswordResetEmail(auth, trimmed.toLowerCase());
        showToast(`Link de redefinição enviado para ${trimmed.toLowerCase()}!`);
        return { ok: true, sentTo: trimmed.toLowerCase() };
      } catch (err) {
        return { ok: false, error: translateFirebaseAuthError(err) };
      }
    },
    [showToast]
  );

  const registerEmpresa = useCallback(
    async (
      payload: RegisterEmpresaPayload
    ): Promise<{ ok: boolean; error?: string }> => {
      const nomeFantasia = payload.nomeFantasia.trim();
      const nomeDono = payload.nomeDono.trim();
      const email = payload.email.trim();
      const telefone = payload.telefone.trim();
      const cleanUser = normalizeUsername(payload.username);
      const password = payload.password;

      if (!nomeFantasia || !nomeDono || !email || !telefone) {
        return {
          ok: false,
          error: 'Preencha todos os campos obrigatórios do lava-jato.',
        };
      }
      if (!cleanUser || cleanUser.length < 3) {
        return {
          ok: false,
          error: 'Defina um usuário de acesso com pelo menos 3 caracteres.',
        };
      }
      if (
        ['superadmin', 'admin', 'joao', 'gabriel', 'patricia', 'caixa', 'rafael', 'basico', 'adminb'].includes(
          cleanUser
        ) &&
        !isFirebaseConfigured
      ) {
        return {
          ok: false,
          error: 'Este usuário de acesso já está em uso.',
        };
      }
      if (password.trim().length < 6) {
        return {
          ok: false,
          error: 'A senha deve ter no mínimo 6 caracteres.',
        };
      }

      const empresaId = `emp_${Date.now()}`;
      const now = new Date().toISOString();
      const due = new Date();
      due.setDate(due.getDate() + 30);
      const dueDate = due.toISOString().slice(0, 10);
      const authEmail = usernameToFirebaseEmail(cleanUser);
      const normalizedPlano = normalizeEmpresaPlan(payload.plano);

      const resolvedMetodo: AssinaturaMetodo =
        payload.assinaturaMetodo === 'cartao_credito' ||
        payload.assinaturaMetodo === 'boleto' ||
        payload.assinaturaMetodo === 'manual' ||
        payload.assinaturaMetodo === 'pix'
          ? payload.assinaturaMetodo
          : 'pix';

      if (isFirebaseConfigured && auth) {
        isSigningUpRef.current = true;
        try {
          const cred = await createUserWithEmailAndPassword(
            auth,
            authEmail,
            password
          );
          const ownerUid = cred.user.uid;
          const novaEmpresa: EmpresaRecord = {
            id: empresaId,
            nomeFantasia,
            cnpj: (payload.cnpj || '').trim(),
            nomeDono,
            email,
            telefone,
            plano: normalizedPlano,
            status: 'aguardando_aprovacao',
            ativo: false,
            ownerUid,
            createdAt: now,
            dueDate,
            dueAt: null,
            assinaturaStatusPagamento: 'pendente',
            assinaturaMetodo: resolvedMetodo,
            assinaturaGateway: 'manual',
            assinaturaIdExterno: '',
            assinaturaProximoVencimento: dueDate,
            historicoAssinatura: [],
          };
          const novoAdmin: AdminProfile = {
            id: ownerUid,
            empresaId,
            name: nomeDono,
            username: cleanUser,
            email,
            phone: telefone,
            passwordHash: '',
            role: 'admin',
          };

          await registerEmpresaAndOwnerInFirestore({
            empresa: novaEmpresa,
            adminProfile: novoAdmin,
          });

          const perfilDoc: UsuarioPerfilDoc = {
            id: ownerUid,
            empresaId,
            nome: nomeDono,
            usuario: cleanUser,
            perfil: 'admin',
            comissao: 0,
            telefone,
            ativo: true,
            email,
            cargo: 'Administrador',
            escala: 'Ativo',
            paymentNote: '',
          };

          setAuthUser(cred.user);
          setAuthUsuarioDoc(perfilDoc);
          setCloudActiveEmpresa(novaEmpresa);
          setJustRegisteredEmpresa(true);
          setState(createEmptyTenantState(novaEmpresa, novoAdmin));
          setSession({
            userId: ownerUid,
            role: 'admin',
            empresaId,
          });

          // Ativa listener gerenciado em tempo real para liberar painel e dados automaticamente quando Super Admin aprovar
          startUserListenersRef.current?.(cred.user, perfilDoc, novaEmpresa);

          showToast('Cadastro recebido com sucesso!');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: translateFirebaseAuthError(err) };
        } finally {
          isSigningUpRef.current = false;
        }
      }

      // Fallback local
      const conflictLocal = localAdmins.some(
        (a) => normalizeUsername(a.username) === cleanUser
      );
      if (conflictLocal) {
        return { ok: false, error: 'Este usuário de acesso já está em uso.' };
      }

      const ownerUid = `adm-${Date.now()}`;
      const novaEmpresa: EmpresaRecord = {
        id: empresaId,
        nomeFantasia,
        cnpj: (payload.cnpj || '').trim(),
        nomeDono,
        email,
        telefone,
        plano: normalizedPlano,
        status: 'aguardando_aprovacao',
        ativo: false,
        ownerUid,
        createdAt: now,
        dueDate,
        dueAt: null,
        assinaturaStatusPagamento: 'pendente',
        assinaturaMetodo: resolvedMetodo,
        assinaturaGateway: 'manual',
        assinaturaIdExterno: '',
        assinaturaProximoVencimento: dueDate,
        historicoAssinatura: [],
      };
      const novoAdmin: AdminProfile = {
        id: ownerUid,
        empresaId,
        name: nomeDono,
        username: cleanUser,
        email,
        phone: telefone,
        passwordHash: await hashPasswordSecure(password),
        role: 'admin',
      };
      const tenantState = createEmptyTenantState(novaEmpresa, novoAdmin);

      setEmpresas((prev) => [novaEmpresa, ...prev]);
      setLocalAdmins((prev) => [novoAdmin, ...prev]);
      setState(tenantState);
      setJustRegisteredEmpresa(true);
      setSession({ userId: ownerUid, role: 'admin', empresaId });
      showToast('Cadastro recebido com sucesso!');
      return { ok: true };
    },
    [localAdmins, showToast]
  );

  const createEmpresaBySuperAdmin = useCallback(
    async (
      payload: CreateEmpresaBySuperAdminPayload
    ): Promise<CreateEmpresaBySuperAdminResult> => {
      if (!isSuperAdmin || mustChangePassword) {
        return { ok: false, error: 'Ação exclusiva do Super Administrador.' };
      }

      const nomeFantasia = payload.nomeFantasia.trim().slice(0, 140);
      const cnpj = (payload.cnpj || '').trim().slice(0, 32);
      const telefone = payload.telefone.trim().slice(0, 40);
      const cidade = (payload.cidade || '').trim().slice(0, 100);
      const uf = (payload.uf || '').trim().toUpperCase().slice(0, 8);
      const nomeDono = payload.nomeDono.trim().slice(0, 120);
      const rawLogin = payload.usuarioOuEmail.trim();
      const senhaProvisoria = payload.senhaProvisoria;

      if (!nomeFantasia || !telefone || !nomeDono || !rawLogin) {
        return {
          ok: false,
          error:
            'Preencha Nome da Loja, Telefone/WhatsApp, Responsável e Login/E-mail do proprietário.',
        };
      }
      if (telefone.replace(/\D/g, '').length < 10) {
        return {
          ok: false,
          error: 'Informe um número de telefone/WhatsApp válido com DDD.',
        };
      }
      if (!senhaProvisoria || senhaProvisoria.trim().length < 6) {
        return {
          ok: false,
          error: 'A senha provisória deve ter no mínimo 6 caracteres.',
        };
      }

      const isEmailLogin = rawLogin.includes('@');
      const cleanLogin = normalizeUsername(rawLogin);
      if (!cleanLogin) {
        return { ok: false, error: 'Informe um usuário ou e-mail válido.' };
      }
      if (isEmailLogin && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanLogin)) {
        return { ok: false, error: 'Informe um e-mail de login válido.' };
      }

      const authEmail = usernameToFirebaseEmail(cleanLogin);
      if (!authEmail) {
        return { ok: false, error: 'Usuário ou e-mail de login inválido.' };
      }

      const usuarioField = isEmailLogin
        ? authEmail.slice(0, 80)
        : cleanLogin.slice(0, 80);

      // Validação de duplicidade de e-mail / usuário
      const reservedSuper =
        cleanLogin === PRIMARY_SUPER_ADMIN_EMAIL ||
        cleanLogin === LEGACY_SUPER_ADMIN_EMAIL ||
        cleanLogin === 'superadmin' ||
        authEmail === PRIMARY_SUPER_ADMIN_EMAIL ||
        authEmail === LEGACY_SUPER_ADMIN_EMAIL;

      const duplicateInCloudUsers = cloudPlatformUsuarios.some(
        (u) =>
          normalizeUsername(u.usuario) === cleanLogin ||
          normalizeUsername(u.email) === cleanLogin ||
          usernameToFirebaseEmail(u.usuario) === authEmail ||
          (u.email || '').trim().toLowerCase() === authEmail
      );

      const duplicateInLocalAdmins = localAdmins.some(
        (a) =>
          normalizeUsername(a.username) === cleanLogin ||
          normalizeUsername(a.email) === cleanLogin ||
          usernameToFirebaseEmail(a.username) === authEmail ||
          (a.email || '').trim().toLowerCase() === authEmail
      );

      const duplicateInEmpresas = empresas.some(
        (e) =>
          isEmailLogin && (e.email || '').trim().toLowerCase() === authEmail
      );

      if (
        reservedSuper ||
        duplicateInCloudUsers ||
        duplicateInLocalAdmins ||
        duplicateInEmpresas
      ) {
        return {
          ok: false,
          error:
            'Já existe uma conta ou empresa cadastrada com este e-mail/usuário de acesso.',
        };
      }

      // Gera empresaId único sem colisão com lojas existentes ou 'plataforma'
      const slug =
        nomeFantasia
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 24) || 'loja';
      const existingEmpresaIds = new Set(empresas.map((e) => e.id));
      let empresaId = `emp_${Date.now()}_${slug}`;
      while (
        existingEmpresaIds.has(empresaId) ||
        empresaId === SEED_PLATFORM_EMPRESA_ID
      ) {
        empresaId = `emp_${Date.now()}_${slug}_${Math.random()
          .toString(36)
          .slice(2, 5)}`;
      }

      const nowIso = new Date().toISOString();
      const resolvedTier: PlanTierId =
        payload.planTier ||
        (normalizeEmpresaPlan(payload.plano) === 'gestao_total'
          ? 'completo'
          : 'basico');
      const resolvedCycle: BillingCycle = normalizeBillingCycle(
        payload.billingCycle
      );
      const isTrial = Boolean(payload.isTrial);
      const normalizedPlano = tierToBaseEmpresaPlan(resolvedTier);
      const planPrice = isTrial
        ? 0
        : getTierNumericPrice(resolvedTier, resolvedCycle);
      const cycleDays = isTrial
        ? TRIAL_DAYS_DURATION
        : resolvedCycle === 'anual'
        ? 365
        : 30;
      const isAtiva = payload.statusInicial === 'ativo';
      const cobranca: InitialBillingStatus = isAtiva
        ? isTrial
          ? 'pendente'
          : payload.cobrancaInicial
        : 'pendente';

      let resolvedDueDate = '';
      if (isAtiva && cobranca !== 'isento') {
        resolvedDueDate =
          (payload.dueDate || '').trim() ||
          computeRenewedDueDateYmd(null, cycleDays);
      } else if (!isAtiva && (payload.dueDate || '').trim()) {
        resolvedDueDate = (payload.dueDate || '').trim();
      }

      const resolvedDueAt =
        isAtiva && cobranca !== 'isento' && resolvedDueDate
          ? computeDueAtIsoFromYmd(resolvedDueDate) ?? null
          : null;

      const internalNotes = buildNotesWithPlanMetadata({
        existingNotes: isTrial
          ? `Período de teste grátis (${TRIAL_DAYS_DURATION} dias).`
          : '',
        tier: resolvedTier,
        cycle: resolvedCycle,
        isTrial,
        trialEndsAt: isTrial ? resolvedDueDate : undefined,
      });

      const historicoAssinatura: AssinaturaHistoricoItem[] =
        isAtiva && cobranca === 'pago' && !isTrial
          ? [
              {
                id: `subpay_${Date.now()}`,
                dataPagamento: nowIso,
                valor: planPrice,
                metodo: 'manual',
                plano: normalizedPlano,
                planTier: resolvedTier,
                billingCycle: resolvedCycle,
                observacao: `Pagamento inicial (${TIER_CATALOG[resolvedTier].title} · ${
                  resolvedCycle === 'anual' ? 'Anual' : 'Mensal'
                })`,
                registradoPor: currentUser?.name || 'Super Administrador',
              },
            ]
          : [];

      const paymentHistory: EmpresaPaymentRecord[] =
        isAtiva && cobranca === 'pago' && !isTrial && resolvedDueDate
          ? [
              {
                id: `pay_${Date.now()}`,
                paidAt: nowIso,
                plan: normalizedPlano,
                planTier: resolvedTier,
                billingCycle: resolvedCycle,
                amount: planPrice,
                daysAdded: cycleDays,
                newDueDate: resolvedDueDate,
                note: `Pagamento inicial (${TIER_CATALOG[resolvedTier].title} · ${
                  resolvedCycle === 'anual' ? 'Anual' : 'Mensal'
                })`,
              },
            ]
          : [];

      const buildEmpresaEntity = (ownerUid: string): EmpresaRecord => ({
        id: empresaId,
        nomeFantasia,
        cnpj,
        nomeDono,
        email: authEmail.slice(0, 140),
        telefone,
        cidade: cidade || undefined,
        uf: uf || undefined,
        plano: normalizedPlano,
        status: isAtiva ? 'ativo' : 'aguardando_aprovacao',
        ativo: isAtiva,
        ownerUid,
        createdAt: nowIso,
        approvedAt: isAtiva ? nowIso : undefined,
        dueDate: resolvedDueDate || undefined,
        dueAt: resolvedDueAt,
        internalNotes,
        assinaturaStatusPagamento: cobranca,
        assinaturaMetodo: cobranca === 'pago' ? 'manual' : '',
        assinaturaGateway: 'manual',
        assinaturaIdExterno: '',
        assinaturaUltimoPagamentoEm:
          isAtiva && cobranca === 'pago' ? nowIso : undefined,
        assinaturaProximoVencimento: resolvedDueDate || undefined,
        paymentHistory,
        historicoAssinatura,
      });

      const cleanLogoDataUrl = isValidLogoDataUrl(payload.logoDataUrl)
        ? payload.logoDataUrl!.trim()
        : undefined;

      if (isFirebaseConfigured && auth) {
        try {
          const { result } = await withSecondaryAuthCreatedUser(
            authEmail,
            senhaProvisoria,
            async (ownerUid) => {
              const novaEmpresa = buildEmpresaEntity(ownerUid);
              const novoAdmin: AdminProfile = {
                id: ownerUid,
                empresaId,
                name: nomeDono,
                username: usuarioField,
                email: authEmail.slice(0, 140),
                phone: telefone,
                passwordHash: '',
                mustChangePassword: payload.mustChangePassword,
                role: 'admin',
              };
              await createEmpresaBySuperAdminInFirestore({
                empresa: novaEmpresa,
                adminProfile: novoAdmin,
                logoDataUrl: cleanLogoDataUrl,
              });
              return novaEmpresa;
            }
          );

          setEmpresas((prev) =>
            prev.some((e) => e.id === result.id) ? prev : [result, ...prev]
          );
          showToast(`Empresa "${nomeFantasia}" cadastrada com sucesso!`);
          return {
            ok: true,
            empresa: result,
            loginIdentifier: isEmailLogin ? authEmail : usuarioField,
            authEmail,
          };
        } catch (err) {
          return { ok: false, error: translateFirebaseAuthError(err) };
        }
      }

      // Modo Local / Offline (com PBKDF2-SHA256 e armazenamento isolado por empresaId)
      const ownerUid = `adm_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const novaEmpresa = buildEmpresaEntity(ownerUid);
      const novoAdmin: AdminProfile = {
        id: ownerUid,
        empresaId,
        name: nomeDono,
        username: usuarioField,
        email: authEmail.slice(0, 140),
        phone: telefone,
        passwordHash: await hashPasswordSecure(senhaProvisoria),
        mustChangePassword: payload.mustChangePassword,
        role: 'admin',
      };
      const emptyTenantState = createEmptyTenantState(novaEmpresa, novoAdmin, {
        logoDataUrl: cleanLogoDataUrl,
      });
      try {
        localStorage.setItem(
          `${STORAGE_KEY_PREFIX}${empresaId}`,
          JSON.stringify(emptyTenantState)
        );
      } catch {
        // Ignore storage quota issues
      }

      setEmpresas((prev) => [novaEmpresa, ...prev]);
      setLocalAdmins((prev) => [novoAdmin, ...prev]);
      showToast(`Empresa "${nomeFantasia}" cadastrada com sucesso!`);
      return {
        ok: true,
        empresa: novaEmpresa,
        loginIdentifier: isEmailLogin ? authEmail : usuarioField,
        authEmail,
      };
    },
    [
      isSuperAdmin,
      mustChangePassword,
      cloudPlatformUsuarios,
      localAdmins,
      empresas,
      currentUser?.name,
      showToast,
    ]
  );

  const approveEmpresa = useCallback(
    async (empresaId: string) => {
      if (!isSuperAdmin || mustChangePassword) return;
      const target = empresas.find((e) => e.id === empresaId);
      if (!target) return;
      const resolvedDueDate =
        (target.assinaturaProximoVencimento || target.dueDate || '').trim() ||
        computeRenewedDueDateYmd(null, 30);
      const resolvedDueAt =
        target.assinaturaStatusPagamento === 'isento'
          ? null
          : computeDueAtIsoFromYmd(resolvedDueDate) ?? null;
      const updated: EmpresaRecord = {
        ...target,
        status: 'ativo',
        ativo: true,
        approvedAt: target.approvedAt || new Date().toISOString(),
        dueDate: resolvedDueDate,
        assinaturaProximoVencimento: resolvedDueDate,
        dueAt: resolvedDueAt,
      };
      setEmpresas((prev) =>
        prev.map((e) => (e.id === empresaId ? updated : e))
      );
      await updateEmpresaInFirestore(updated);
      showToast(`${target.nomeFantasia} aprovado e ativado!`);
    },
    [isSuperAdmin, mustChangePassword, empresas, showToast]
  );

  const blockEmpresa = useCallback(
    async (empresaId: string) => {
      if (!isSuperAdmin || mustChangePassword) return;
      const target = empresas.find((e) => e.id === empresaId);
      if (!target) return;
      const updated: EmpresaRecord = {
        ...target,
        status: 'bloqueado',
        ativo: false,
      };
      setEmpresas((prev) =>
        prev.map((e) => (e.id === empresaId ? updated : e))
      );
      await updateEmpresaInFirestore(updated);
      showToast(`${target.nomeFantasia} foi bloqueado.`, 'warning');
    },
    [isSuperAdmin, mustChangePassword, empresas, showToast]
  );

  const reactivateEmpresa = useCallback(
    async (empresaId: string) => {
      if (!isSuperAdmin || mustChangePassword) return;
      const target = empresas.find((e) => e.id === empresaId);
      if (!target) return;
      if (
        isEmpresaExpired(target) &&
        target.assinaturaStatusPagamento !== 'isento'
      ) {
        showToast(
          'Mensalidade vencida! Use "Confirmar Pagamento (+30d)" para renovar e liberar o acesso.',
          'warning'
        );
        return;
      }
      const resolvedDueDate =
        (target.assinaturaProximoVencimento || target.dueDate || '').trim() ||
        undefined;
      const resolvedDueAt =
        target.assinaturaStatusPagamento === 'isento'
          ? null
          : computeDueAtIsoFromYmd(resolvedDueDate) ?? target.dueAt ?? null;
      const updated: EmpresaRecord = {
        ...target,
        status: 'ativo',
        ativo: true,
        approvedAt: target.approvedAt || new Date().toISOString(),
        dueDate: resolvedDueDate,
        assinaturaProximoVencimento: resolvedDueDate,
        dueAt: resolvedDueAt,
      };
      setEmpresas((prev) =>
        prev.map((e) => (e.id === empresaId ? updated : e))
      );
      await updateEmpresaInFirestore(updated);
      showToast(`${target.nomeFantasia} reativado com sucesso!`);
    },
    [isSuperAdmin, mustChangePassword, empresas, showToast]
  );

  const updateEmpresaPlan = useCallback(
    async (
      empresaId: string,
      planoOrTier: EmpresaPlan | PlanTierId,
      options?: { billingCycle?: BillingCycle }
    ) => {
      if (!isSuperAdmin || mustChangePassword) return;
      const target = empresas.find((e) => e.id === empresaId);
      if (!target) return;
      const nextTier: PlanTierId =
        planoOrTier === 'basico' ||
        planoOrTier === 'intermediario' ||
        planoOrTier === 'completo'
          ? planoOrTier
          : normalizeEmpresaPlan(planoOrTier) === 'gestao_total'
          ? 'completo'
          : 'basico';
      const nextCycle = options?.billingCycle
        ? normalizeBillingCycle(options.billingCycle)
        : resolveEmpresaBillingCycle(target);
      const nextBasePlan = tierToBaseEmpresaPlan(nextTier);
      const currentTier = resolveEmpresaPlanTier(target);
      const currentCycle = resolveEmpresaBillingCycle(target);
      if (currentTier === nextTier && currentCycle === nextCycle) return;

      const trialState = resolveEmpresaTrialInfo(target);
      const resolvedDueAt =
        target.assinaturaStatusPagamento === 'isento'
          ? null
          : computeDueAtIsoFromYmd(
              target.assinaturaProximoVencimento || target.dueDate
            ) ??
            target.dueAt ??
            null;
      const nextNotes = buildNotesWithPlanMetadata({
        existingNotes: target.internalNotes,
        tier: nextTier,
        cycle: nextCycle,
        isTrial: trialState.isTrial,
        trialEndsAt: trialState.trialEndsAt,
      });
      const updated: EmpresaRecord = {
        ...target,
        plano: nextBasePlan,
        internalNotes: nextNotes,
        dueAt: resolvedDueAt,
      };
      setEmpresas((prev) =>
        prev.map((e) => (e.id === empresaId ? updated : e))
      );
      await updateEmpresaInFirestore(updated);
      showToast(
        `Plano de ${target.nomeFantasia} alterado para ${TIER_CATALOG[nextTier].title} (${
          nextCycle === 'anual' ? 'Anual' : 'Mensal'
        })!`
      );
    },
    [isSuperAdmin, mustChangePassword, empresas, showToast]
  );

  const updateEmpresaBilling = useCallback(
    async (
      empresaId: string,
      params: {
        dueDate?: string;
        internalNotes?: string;
        assinaturaStatusPagamento?: AssinaturaStatusPagamento;
        assinaturaMetodo?: AssinaturaMetodo;
        assinaturaGateway?: AssinaturaGateway;
        assinaturaIdExterno?: string;
      }
    ) => {
      if (!isSuperAdmin || mustChangePassword) return;
      const target = empresas.find((e) => e.id === empresaId);
      if (!target) return;
      const nextDueDate =
        params.dueDate !== undefined
          ? params.dueDate.trim() || undefined
          : target.dueDate;
      const nextSubStatus =
        params.assinaturaStatusPagamento ??
        target.assinaturaStatusPagamento ??
        'pendente';
      const nextDueAt =
        nextSubStatus === 'isento'
          ? null
          : computeDueAtIsoFromYmd(nextDueDate) ?? null;
      const updated: EmpresaRecord = {
        ...target,
        dueDate: nextDueDate,
        assinaturaProximoVencimento: nextDueDate,
        dueAt: nextDueAt,
        internalNotes:
          params.internalNotes !== undefined
            ? params.internalNotes.trim() || undefined
            : target.internalNotes,
        assinaturaStatusPagamento: nextSubStatus,
        assinaturaMetodo:
          params.assinaturaMetodo !== undefined
            ? params.assinaturaMetodo
            : target.assinaturaMetodo ?? 'manual',
        assinaturaGateway:
          params.assinaturaGateway ?? target.assinaturaGateway ?? 'manual',
        assinaturaIdExterno:
          params.assinaturaIdExterno !== undefined
            ? params.assinaturaIdExterno.trim().slice(0, 120)
            : target.assinaturaIdExterno ?? '',
      };
      setEmpresas((prev) =>
        prev.map((e) => (e.id === empresaId ? updated : e))
      );
      await updateEmpresaInFirestore(updated);
      showToast('Informações de assinatura e cobrança salvas!');
    },
    [isSuperAdmin, mustChangePassword, empresas, showToast]
  );

  const renewEmpresa30Days = useCallback(
    async (
      empresaId: string,
      options?: {
        assinaturaMetodo?: AssinaturaMetodo;
        assinaturaGateway?: AssinaturaGateway;
        assinaturaIdExterno?: string;
        observacao?: string;
      }
    ) => {
      if (!isSuperAdmin || mustChangePassword) return;
      const target = empresas.find((e) => e.id === empresaId);
      if (!target) return;

      const nextDueDate = computeRenewedDueDateYmd(
        target.assinaturaProximoVencimento || target.dueDate,
        30
      );
      const nextDueAt = computeDueAtIsoFromYmd(nextDueDate) ?? null;

      const nowIso = new Date().toISOString();
      const normalizedPlano = normalizeEmpresaPlan(target.plano);
      const resolvedTier = resolveEmpresaPlanTier(target);
      const resolvedCycle = resolveEmpresaBillingCycle(target);
      const amount = getTierNumericPrice(resolvedTier, resolvedCycle);
      const cleanedNotes = buildNotesWithPlanMetadata({
        existingNotes: target.internalNotes,
        tier: resolvedTier,
        cycle: resolvedCycle,
        isTrial: false,
      });
      const resolvedMetodo: AssinaturaMetodo =
        options?.assinaturaMetodo ?? target.assinaturaMetodo ?? 'manual';
      const resolvedGateway: AssinaturaGateway =
        options?.assinaturaGateway ?? target.assinaturaGateway ?? 'manual';
      const resolvedIdExterno =
        options?.assinaturaIdExterno !== undefined
          ? options.assinaturaIdExterno.trim().slice(0, 120)
          : (target.assinaturaIdExterno ?? '').trim();
      const observacao =
        options?.observacao?.trim() || 'Pagamento confirmado (+30 dias)';

      const paymentRecord: EmpresaPaymentRecord = {
        id: `pay_${Date.now()}`,
        paidAt: nowIso,
        plan: normalizedPlano,
        amount,
        daysAdded: 30,
        newDueDate: nextDueDate,
        note: observacao,
      };

      const assinaturaItem: AssinaturaHistoricoItem = {
        id: `subpay_${Date.now()}`,
        dataPagamento: nowIso,
        valor: amount,
        metodo: resolvedMetodo || 'manual',
        idExterno: resolvedIdExterno || undefined,
        plano: normalizedPlano,
        observacao,
        registradoPor: currentUser?.name || 'Super Administrador',
      };

      const updated: EmpresaRecord = {
        ...target,
        status: 'ativo',
        ativo: true,
        approvedAt: target.approvedAt || nowIso,
        dueDate: nextDueDate,
        dueAt: nextDueAt,
        internalNotes: cleanedNotes,
        assinaturaStatusPagamento: 'pago',
        assinaturaMetodo: resolvedMetodo,
        assinaturaGateway: resolvedGateway,
        assinaturaIdExterno: resolvedIdExterno,
        assinaturaUltimoPagamentoEm: nowIso,
        assinaturaProximoVencimento: nextDueDate,
        paymentHistory: [paymentRecord, ...(target.paymentHistory || [])].slice(
          0,
          50
        ),
        historicoAssinatura: [
          assinaturaItem,
          ...(target.historicoAssinatura || []),
        ].slice(0, 50),
      };
      setEmpresas((prev) =>
        prev.map((e) => (e.id === empresaId ? updated : e))
      );
      await updateEmpresaInFirestore(updated);
      showToast(
        `Pagamento de ${target.nomeFantasia} confirmado e renovado (+30 dias)!`
      );
    },
    [isSuperAdmin, mustChangePassword, empresas, currentUser?.name, showToast]
  );

  const updateEmpresaDetails = useCallback(
    async (
      empresaId: string,
      params: {
        nomeFantasia: string;
        cnpj: string;
        nomeDono: string;
        email: string;
        telefone: string;
      }
    ) => {
      if (!isSuperAdmin || mustChangePassword) return;
      const target = empresas.find((e) => e.id === empresaId);
      if (!target) return;
      const nomeFantasia = params.nomeFantasia.trim();
      const nomeDono = params.nomeDono.trim();
      const email = params.email.trim();
      const telefone = params.telefone.trim();
      if (!nomeFantasia || !nomeDono || !email || !telefone) {
        showToast('Preencha nome da loja, responsável, e-mail e telefone.', 'warning');
        return;
      }
      const resolvedDueAt =
        target.assinaturaStatusPagamento === 'isento'
          ? null
          : computeDueAtIsoFromYmd(
              target.assinaturaProximoVencimento || target.dueDate
            ) ??
            target.dueAt ??
            null;
      const updated: EmpresaRecord = {
        ...target,
        nomeFantasia,
        cnpj: params.cnpj.trim(),
        nomeDono,
        email,
        telefone,
        dueAt: resolvedDueAt,
      };
      setEmpresas((prev) =>
        prev.map((e) => (e.id === empresaId ? updated : e))
      );
      await updateEmpresaInFirestore(updated);
      showToast(`Dados cadastrais de ${updated.nomeFantasia} atualizados!`);
    },
    [isSuperAdmin, mustChangePassword, empresas, showToast]
  );

  const platformUsuarios = useMemo<UsuarioPerfilDoc[]>(() => {
    if (isFirebaseConfigured) {
      return cloudPlatformUsuarios;
    }
    const list: UsuarioPerfilDoc[] = [];
    for (const emp of empresas) {
      const adm = localAdmins.find((a) => a.empresaId === emp.id);
      if (adm) {
        list.push({
          id: adm.id,
          empresaId: emp.id,
          nome: adm.name,
          usuario: adm.username,
          perfil: 'admin',
          comissao: 0,
          telefone: adm.phone,
          ativo: true,
          email: adm.email,
          cargo: 'Administrador',
          escala: 'Ativo',
          paymentNote: '',
        });
      }
      const tenant = loadTenantStateFromStorage(emp.id, empresas, localAdmins);
      for (const m of tenant.staff) {
        list.push({
          id: m.id,
          empresaId: emp.id,
          nome: m.name,
          usuario: m.username,
          perfil: toFirestoreUsuarioPerfil(m.perfil),
          comissao: m.defaultCommissionPercent,
          telefone: m.phone,
          ativo: m.accessEnabled,
          email: m.email,
          cargo: m.role,
          escala: m.status,
          paymentNote: m.paymentNote,
        });
      }
    }
    return list;
  }, [cloudPlatformUsuarios, empresas, localAdmins]);

  const sendOwnerPasswordReset = useCallback(
    async (
      empresaId: string,
      overrideEmail?: string
    ): Promise<{ ok: boolean; error?: string; sentTo?: string }> => {
      if (!isSuperAdmin || mustChangePassword) {
        return { ok: false, error: 'Sem permissão.' };
      }
      const target = empresas.find((e) => e.id === empresaId);
      if (!target) {
        return { ok: false, error: 'Empresa não encontrada.' };
      }
      const ownerDoc =
        platformUsuarios.find((u) => u.id === target.ownerUid) ||
        platformUsuarios.find(
          (u) => u.empresaId === target.id && u.perfil === 'admin'
        );
      const rawIdentifier =
        overrideEmail?.trim() ||
        (ownerDoc?.usuario ? ownerDoc.usuario : '') ||
        target.email;

      if (!isFirebaseConfigured) {
        const simulatedTarget = usernameToFirebaseEmail(rawIdentifier);
        showToast(
          `Modo local: link de redefinição simulado para ${simulatedTarget}.`,
          'info'
        );
        return { ok: true, sentTo: simulatedTarget };
      }

      try {
        const sentTo = await sendOwnerPasswordResetEmail(rawIdentifier);
        showToast(`E-mail de redefinição enviado para ${sentTo}!`);
        return { ok: true, sentTo };
      } catch (err) {
        const msg = translateFirebaseAuthError(err);
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }
    },
    [isSuperAdmin, mustChangePassword, empresas, platformUsuarios, showToast]
  );

  const savePlatformAnnouncement = useCallback(
    async (params: {
      ativo: boolean;
      mensagem: string;
      tipo: 'info' | 'warning';
    }) => {
      if (!isSuperAdmin || mustChangePassword) return;
      const cleanMsg = params.mensagem.trim().slice(0, 400);
      if (params.ativo && !cleanMsg) {
        showToast('Escreva uma mensagem antes de ativar o aviso global.', 'warning');
        return;
      }
      const next: PlatformAnnouncement = {
        id: 'aviso_global',
        ativo: params.ativo,
        mensagem: cleanMsg,
        tipo: params.tipo,
        updatedAt: new Date().toISOString(),
        updatedBy: 'Super Administrador',
      };
      setPlatformAnnouncement(next);
      await savePlatformAnnouncementToFirestore(next);
      showToast(
        next.ativo
          ? 'Aviso global publicado para os assinantes!'
          : 'Aviso global desativado.',
        next.ativo ? 'success' : 'info'
      );
    },
    [isSuperAdmin, mustChangePassword, showToast]
  );

  const saveSuperAdminProfileAndCompany = useCallback(
    async (
      profile: SuperAdminCompanyProfile
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!isSuperAdmin || mustChangePassword) {
        return { ok: false, error: 'Apenas o Super Administrador pode editar estes dados.' };
      }
      const nextProfile: SuperAdminCompanyProfile = {
        ...profile,
        id: 'perfil_operadora',
        cnpj: profile.cnpj.trim(),
        tipoEstabelecimento: profile.tipoEstabelecimento.trim() || 'Matriz',
        razaoSocial: profile.razaoSocial.trim(),
        nomeFantasia: profile.nomeFantasia.trim(),
        dataAbertura: profile.dataAbertura.trim(),
        porte: profile.porte.trim(),
        naturezaJuridica: profile.naturezaJuridica.trim(),
        situacaoCadastral: profile.situacaoCadastral.trim(),
        situacaoDesde: profile.situacaoDesde.trim(),
        cnaePrincipal: profile.cnaePrincipal.trim(),
        cnaesSecundarios: profile.cnaesSecundarios
          .map((c) => c.trim())
          .filter(Boolean)
          .slice(0, 30),
        enderecoLogradouro: profile.enderecoLogradouro.trim(),
        enderecoBairro: profile.enderecoBairro.trim(),
        enderecoMunicipio: profile.enderecoMunicipio.trim(),
        enderecoUf: profile.enderecoUf.trim().toUpperCase(),
        enderecoCep: profile.enderecoCep.trim(),
        empresaEmail: profile.empresaEmail.trim(),
        empresaTelefone: profile.empresaTelefone.trim(),
        responsavelNome: profile.responsavelNome.trim(),
        responsavelCpf: profile.responsavelCpf.trim(),
        responsavelEmail: profile.responsavelEmail.trim(),
        responsavelTelefone: profile.responsavelTelefone.trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: profile.responsavelNome.trim() || currentUser?.name || 'Super Admin',
      };

      if (
        !nextProfile.cnpj ||
        !nextProfile.razaoSocial ||
        !nextProfile.nomeFantasia ||
        !nextProfile.responsavelNome ||
        !nextProfile.responsavelCpf ||
        !nextProfile.responsavelEmail ||
        !nextProfile.responsavelTelefone
      ) {
        return {
          ok: false,
          error:
            'Preencha CNPJ, Razão Social, Nome Fantasia e os dados do responsável (Nome, CPF, E-mail e Telefone).',
        };
      }

      setSuperAdminCompany(nextProfile);

      if (isFirebaseConfigured) {
        await saveSuperAdminCompanyToFirestore(nextProfile);
        if (authUser?.uid) {
          await saveSuperAdminUsuarioProfileToFirestore(authUser.uid, {
            nome: nextProfile.responsavelNome,
            cpf: nextProfile.responsavelCpf,
            email: nextProfile.responsavelEmail,
            telefone: nextProfile.responsavelTelefone,
          });
          setAuthUsuarioDoc((prev) =>
            prev
              ? {
                  ...prev,
                  nome: nextProfile.responsavelNome,
                  cpf: nextProfile.responsavelCpf,
                  email: nextProfile.responsavelEmail,
                  telefone: nextProfile.responsavelTelefone,
                }
              : prev
          );
        }
      } else {
        try {
          localStorage.setItem(
            SUPER_ADMIN_COMPANY_STORAGE_KEY,
            JSON.stringify(nextProfile)
          );
        } catch {
          // Ignore storage issues
        }
      }

      showToast('Dados da empresa e do responsável salvos com sucesso!');
      return { ok: true };
    },
    [isSuperAdmin, mustChangePassword, currentUser?.name, authUser?.uid, showToast]
  );

  const cleanupTestEnvironment = useCallback(
    async (params: {
      empresaIds: string[];
      deleteAvisoGlobal: boolean;
    }): Promise<ProductionCleanupResult> => {
      if (!isSuperAdmin || mustChangePassword) {
        return {
          deletedEmpresas: [],
          deletedConfigs: [],
          deletedUsuarios: [],
          deletedAvisoGlobal: false,
          skippedProtected: [],
          errors: ['Apenas o Super Administrador desbloqueado pode executar esta limpeza.'],
        };
      }

      const targetIds = Array.from(
        new Set(
          params.empresaIds.filter(
            (id) => Boolean(id) && id !== SEED_PLATFORM_EMPRESA_ID
          )
        )
      );
      const targetSet = new Set(targetIds);

      if (isFirebaseConfigured) {
        const result = await cleanupTestEmpresasAndUsersInFirestore({
          empresaIdsToDelete: targetIds,
          usuarios: cloudPlatformUsuarios,
          deleteAvisoGlobal: params.deleteAvisoGlobal,
          currentSuperAdminUid: authUser?.uid || null,
        });

        const deletedEmpSet = new Set(result.deletedEmpresas);
        const deletedUserSet = new Set(result.deletedUsuarios);

        setEmpresas((prev) => prev.filter((e) => !deletedEmpSet.has(e.id)));
        setCloudPlatformUsuarios((prev) =>
          prev.filter((u) => !deletedUserSet.has(u.id))
        );
        if (result.deletedAvisoGlobal) {
          setPlatformAnnouncement(null);
        }
        purgeCloudTenantLocalStorage();

        if (result.errors.length === 0) {
          showToast(
            `Limpeza concluída: ${result.deletedEmpresas.length} empresa(s) e ${result.deletedUsuarios.length} usuário(s) removidos.`
          );
        } else {
          showToast(
            `Limpeza parcial concluída com ${result.errors.length} aviso(s). Confira o relatório.`,
            'warning'
          );
        }
        return result;
      }

      // Modo local/offline: remove empresas selecionadas + caches/admins demo preservando Super Admin e Operadora
      const usuariosToRemove = platformUsuarios.filter(
        (u) =>
          u.perfil !== 'super_admin' &&
          u.empresaId !== SEED_PLATFORM_EMPRESA_ID &&
          targetSet.has(u.empresaId)
      );
      purgeResidualDemoLocalStorage({
        removeEmpresaIds: targetIds,
        clearAnnouncement: params.deleteAvisoGlobal,
      });

      setEmpresas((prev) => prev.filter((e) => !targetSet.has(e.id)));
      setLocalAdmins((prev) =>
        prev.filter((a) => !targetSet.has(a.empresaId || ''))
      );
      if (params.deleteAvisoGlobal) {
        setPlatformAnnouncement(null);
      }

      showToast(
        `Limpeza local concluída: ${targetIds.length} empresa(s) e dados residuais removidos.`
      );
      return {
        deletedEmpresas: targetIds,
        deletedConfigs: targetIds,
        deletedUsuarios: usuariosToRemove.map((u) => u.id),
        deletedAvisoGlobal: params.deleteAvisoGlobal,
        skippedProtected: [],
        errors: [],
      };
    },
    [
      isSuperAdmin,
      mustChangePassword,
      cloudPlatformUsuarios,
      authUser?.uid,
      platformUsuarios,
      showToast,
    ]
  );

  const createWhatsAppLead = useCallback(
    async (
      payload: CreateWhatsAppLeadPayload
    ): Promise<WhatsAppLeadRecord | null> => {
      const nomeLavaJato = payload.nomeLavaJato.trim().slice(0, 140);
      const whatsapp = payload.whatsapp.trim().slice(0, 40);
      const email = payload.email.trim().toLowerCase().slice(0, 140);
      const rawCnpj = payload.cnpj ? payload.cnpj.trim().slice(0, 32) : '';

      if (!nomeLavaJato || !whatsapp || !email) {
        return null;
      }

      const nowIso = new Date().toISOString();
      const leadId = `lead_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      const leadTier = payload.planTier
        ? normalizePlanTier(payload.planTier)
        : normalizeEmpresaPlan(payload.plano) === 'gestao_total'
        ? 'completo'
        : 'basico';
      const lead: WhatsAppLeadRecord = {
        id: leadId,
        nomeLavaJato,
        cnpj: rawCnpj ? rawCnpj : null,
        whatsapp,
        email,
        plano: tierToBaseEmpresaPlan(leadTier),
        planTier: leadTier,
        billingCycle: payload.billingCycle
          ? normalizeBillingCycle(payload.billingCycle)
          : 'mensal',
        wantsFreeTrial: Boolean(payload.wantsFreeTrial),
        aceitouTermosPrivacidade: true,
        dataAceite: nowIso,
        origem: 'whatsapp_landing',
        statusLead: 'aguardando',
        criadoEm: nowIso,
      };

      setWhatsappLeads((prev) => [lead, ...prev]);

      if (isFirebaseConfigured) {
        try {
          await createWhatsAppLeadInFirestore(lead);
        } catch {
          // Tratamento não-bloqueante para nunca impedir a abertura do WhatsApp
        }
      }

      return lead;
    },
    []
  );

  const updateWhatsAppLeadStatus = useCallback(
    async (
      leadId: string,
      statusLead: WhatsAppLeadStatus,
      options?: { empresaConvertidaId?: string; silent?: boolean }
    ) => {
      if (!isSuperAdmin || mustChangePassword || !leadId) return;
      const nowIso = new Date().toISOString();
      setWhatsappLeads((prev) =>
        prev.map((item) =>
          item.id === leadId
            ? {
                ...item,
                statusLead,
                atualizadoEm: nowIso,
                empresaConvertidaId:
                  options?.empresaConvertidaId || item.empresaConvertidaId,
              }
            : item
        )
      );
      if (isFirebaseConfigured) {
        await updateWhatsAppLeadStatusInFirestore(leadId, {
          statusLead,
          atualizadoEm: nowIso,
          empresaConvertidaId: options?.empresaConvertidaId,
        });
      }
      if (!options?.silent) {
        showToast(
          statusLead === 'em_andamento'
            ? 'Lead marcado como contatado / em andamento.'
            : statusLead === 'convertido'
            ? 'Lead convertido em empresa cadastrada!'
            : 'Lead retornado para aguardando.',
          'info'
        );
      }
    },
    [isSuperAdmin, mustChangePassword, showToast]
  );

  const deleteWhatsAppLead = useCallback(
    async (leadId: string) => {
      if (!isSuperAdmin || mustChangePassword || !leadId) return;
      setWhatsappLeads((prev) => prev.filter((item) => item.id !== leadId));
      if (isFirebaseConfigured) {
        await deleteWhatsAppLeadFromFirestore(leadId);
      }
      showToast('Solicitação removida da fila de aguardando.', 'info');
    },
    [isSuperAdmin, mustChangePassword, showToast]
  );

  const logout = useCallback(async () => {
    if (isFirebaseConfigured && auth) {
      await signOut(auth).catch(() => {});
    }
    sessionInitialPasswordRef.current = null;
    setHasSessionInitialPassword(false);
    setAuthUsuarioDoc(null);
    setCloudActiveEmpresa(null);
    setCloudPlatformUsuarios([]);
    if (isFirebaseConfigured) {
      setEmpresas([]);
      setWhatsappLeads([]);
      setPlatformAnnouncement(null);
      setSuperAdminCompany(createSuperAdminCompanySeed());
      purgeCloudTenantLocalStorage();
    }
    setState(createNeutralBlankTenantState());
    setJustRegisteredEmpresa(false);
    setSession(null);
    setActiveTabState('inicio');
    showToast('Você saiu do sistema.', 'info');
  }, [showToast]);

  const completeMandatoryPasswordChange = useCallback(
    async (params: {
      currentPassword?: string;
      newPassword: string;
      confirmPassword: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) {
        return { ok: false, error: 'Sessão encerrada. Faça login novamente.' };
      }

      const newPass = params.newPassword;
      const confirmPass = params.confirmPassword;

      if (newPass.trim().length < 6) {
        return {
          ok: false,
          error: 'A nova senha deve ter no mínimo 6 caracteres.',
        };
      }
      if (newPass !== confirmPass) {
        return {
          ok: false,
          error: 'A confirmação de senha não confere.',
        };
      }

      const effectiveCurrent =
        sessionInitialPasswordRef.current || params.currentPassword || '';

      if (!effectiveCurrent) {
        return {
          ok: false,
          error: 'Informe a senha provisória atual fornecida pelo administrador.',
        };
      }
      if (newPass === effectiveCurrent) {
        return {
          ok: false,
          error: 'A nova senha não pode ser igual à senha inicial.',
        };
      }

      if (isFirebaseConfigured && auth && auth.currentUser) {
        try {
          const userEmail =
            auth.currentUser.email ||
            (currentUser.role === 'super_admin'
              ? currentUser.email
              : usernameToFirebaseEmail(currentUser.username));
          const credential = EmailAuthProvider.credential(
            userEmail,
            effectiveCurrent
          );
          await reauthenticateWithCredential(auth.currentUser, credential);
          await updatePassword(auth.currentUser, newPass);
          await completeUsuarioMandatoryPasswordChangeInFirestore(
            auth.currentUser.uid
          );

          const updatedPerfil: UsuarioPerfilDoc | null = authUsuarioDoc
            ? { ...authUsuarioDoc, mustChangePassword: false }
            : null;
          if (updatedPerfil?.perfil === 'super_admin') {
            await ensureSuperAdminCompanyInFirestore();
          }
          sessionInitialPasswordRef.current = null;
          setHasSessionInitialPassword(false);
          if (updatedPerfil) {
            setAuthUsuarioDoc(updatedPerfil);
            startUserListenersRef.current?.(
              auth.currentUser,
              updatedPerfil,
              cloudActiveEmpresa
            );
          }
          showToast('Nova senha definida! Seu acesso ao sistema foi liberado.');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: translateFirebaseAuthError(err) };
        }
      }

      if (currentUser.role === 'super_admin') {
        const superRecord =
          localSuperAdminAuth || loadLocalSuperAdminAuthFromStorage();
        if (!superRecord) {
          return { ok: false, error: 'Usuário não encontrado.' };
        }
        const isCurrentValid = await verifyPasswordAsync(
          effectiveCurrent,
          superRecord.passwordHash
        );
        if (!isCurrentValid) {
          return { ok: false, error: 'A senha inicial informada está incorreta.' };
        }
        const matchesOldHash = await verifyPasswordAsync(
          newPass,
          superRecord.passwordHash
        );
        if (matchesOldHash) {
          return {
            ok: false,
            error: 'A nova senha não pode ser igual à senha inicial.',
          };
        }
        const secureHash = await hashPasswordSecure(newPass);
        const updatedRecord: LocalSuperAdminAuthRecord = {
          ...superRecord,
          passwordHash: secureHash,
          mustChangePassword: false,
          updatedAt: new Date().toISOString(),
        };
        setLocalSuperAdminAuth(updatedRecord);
        try {
          localStorage.setItem(
            LOCAL_SUPER_ADMIN_AUTH_KEY,
            JSON.stringify(updatedRecord)
          );
        } catch {
          // Ignore storage issues
        }
        sessionInitialPasswordRef.current = null;
        setHasSessionInitialPassword(false);
        showToast('Nova senha definida! Seu acesso ao sistema foi liberado.');
        return { ok: true };
      }

      if (currentUser.role === 'admin') {
        const localAdmin = localAdmins.find((a) => a.id === currentUser.id);
        if (localAdmin) {
          const isCurrentValid = await verifyPasswordAsync(
            effectiveCurrent,
            localAdmin.passwordHash
          );
          if (!isCurrentValid) {
            return {
              ok: false,
              error: 'A senha provisória informada está incorreta.',
            };
          }
          const matchesOldHash = await verifyPasswordAsync(
            newPass,
            localAdmin.passwordHash
          );
          if (matchesOldHash) {
            return {
              ok: false,
              error: 'A nova senha não pode ser igual à senha inicial.',
            };
          }
          const secureHash = await hashPasswordSecure(newPass);
          const updatedAdmin: AdminProfile = {
            ...localAdmin,
            passwordHash: secureHash,
            mustChangePassword: false,
          };
          setLocalAdmins((prev) =>
            prev.map((a) => (a.id === currentUser.id ? updatedAdmin : a))
          );
          setState((prev) =>
            prev.adminProfile.id === currentUser.id
              ? { ...prev, adminProfile: updatedAdmin }
              : prev
          );
          sessionInitialPasswordRef.current = null;
          setHasSessionInitialPassword(false);
          showToast('Nova senha definida! Seu acesso ao sistema foi liberado.');
          return { ok: true };
        }
      }

      const member = state.staff.find((m) => m.id === currentUser.id);
      if (!member) {
        return { ok: false, error: 'Usuário não encontrado.' };
      }
      const isCurrentValid = await verifyPasswordAsync(
        effectiveCurrent,
        member.passwordHash
      );
      if (!isCurrentValid) {
        return { ok: false, error: 'A senha inicial informada está incorreta.' };
      }
      const matchesOldHash = await verifyPasswordAsync(
        newPass,
        member.passwordHash
      );
      if (matchesOldHash) {
        return {
          ok: false,
          error: 'A nova senha não pode ser igual à senha inicial.',
        };
      }

      const secureHash = await hashPasswordSecure(newPass);
      const updatedMember: StaffMember = {
        ...member,
        passwordHash: secureHash,
        mustChangePassword: false,
      };
      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((m) =>
          m.id === currentUser.id ? updatedMember : m
        ),
      }));
      sessionInitialPasswordRef.current = null;
      setHasSessionInitialPassword(false);
      showToast('Nova senha definida! Seu acesso ao sistema foi liberado.');
      return { ok: true };
    },
    [
      currentUser,
      authUsuarioDoc,
      cloudActiveEmpresa,
      localSuperAdminAuth,
      localAdmins,
      state.staff,
      showToast,
    ]
  );

  const updateOwnProfile = useCallback(
    (params: { name: string; phone: string; email: string }) => {
      if (
        !currentUser ||
        mustChangePassword ||
        currentUser.role === 'super_admin' ||
        currentUser.role === 'caixa'
      ) {
        return;
      }
      if (currentUser.role === 'admin') {
        const updatedAdmin: AdminProfile = {
          ...state.adminProfile,
          id: currentUser.id,
          empresaId: currentEmpresaId,
          name: params.name.trim(),
          phone: params.phone.trim(),
          email: params.email.trim(),
        };
        setState((prev) => ({
          ...prev,
          adminProfile: updatedAdmin,
        }));
        void saveUsuarioToFirestore(
          adminToUsuarioDoc(updatedAdmin, currentEmpresaId),
          updatedAdmin.id
        );
      } else {
        const existingMember = state.staff.find((m) => m.id === currentUser.id);
        if (existingMember) {
          const updatedMember: StaffMember = {
            ...existingMember,
            empresaId: currentEmpresaId,
            name: params.name.trim(),
            phone: params.phone.trim(),
            email: params.email.trim(),
          };
          setState((prev) => ({
            ...prev,
            staff: prev.staff.map((m) =>
              m.id === currentUser.id ? updatedMember : m
            ),
          }));
          void saveUsuarioToFirestore(
            staffToUsuarioDoc(updatedMember, currentEmpresaId),
            updatedMember.id
          );
        }
      }
      showToast('Seus dados foram atualizados!');
    },
    [
      currentUser,
      mustChangePassword,
      currentEmpresaId,
      state.adminProfile,
      state.staff,
      showToast,
    ]
  );

  const changeOwnPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) {
        return { ok: false, error: 'Sessão encerrada.' };
      }
      if (mustChangePassword) {
        return {
          ok: false,
          error: 'Conclua primeiro a definição da nova senha obrigatória.',
        };
      }
      if (newPassword.trim().length < 6) {
        return {
          ok: false,
          error: 'A nova senha deve ter pelo menos 6 caracteres.',
        };
      }

      if (isFirebaseConfigured && auth && auth.currentUser) {
        try {
          const userEmail =
            auth.currentUser.email ||
            (currentUser.role === 'super_admin'
              ? currentUser.email
              : usernameToFirebaseEmail(currentUser.username));
          const hasPasswordProvider = auth.currentUser.providerData.some(
            (p) => p.providerId === 'password'
          );
          if (hasPasswordProvider) {
            if (!currentPassword) {
              return { ok: false, error: 'Informe sua senha atual.' };
            }
            const credential = EmailAuthProvider.credential(
              userEmail,
              currentPassword
            );
            await reauthenticateWithCredential(auth.currentUser, credential);
            await updatePassword(auth.currentUser, newPassword);
            showToast('Senha alterada com sucesso!');
            return { ok: true };
          }

          // Usuário entrou via Google sem senha vinculada ainda: vincula E-mail/Senha
          const linkCred = EmailAuthProvider.credential(userEmail, newPassword);
          try {
            await linkWithCredential(auth.currentUser, linkCred);
          } catch (linkErr) {
            const code =
              typeof linkErr === 'object' && linkErr !== null && 'code' in linkErr
                ? String((linkErr as { code?: string }).code || '')
                : '';
            if (code === 'auth/requires-recent-login') {
              await reauthenticateWithPopup(
                auth.currentUser,
                new GoogleAuthProvider()
              );
              await linkWithCredential(auth.currentUser, linkCred);
            } else if (
              code === 'auth/provider-already-linked' ||
              code === 'auth/credential-already-in-use'
            ) {
              await updatePassword(auth.currentUser, newPassword);
            } else {
              throw linkErr;
            }
          }
          setAuthUser({ ...auth.currentUser } as User);
          showToast('Senha de acesso por e-mail configurada com sucesso!');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: translateFirebaseAuthError(err) };
        }
      }

      if (currentUser.role === 'super_admin') {
        const superRecord =
          localSuperAdminAuth || loadLocalSuperAdminAuthFromStorage();
        if (
          !superRecord ||
          !(await verifyPasswordAsync(currentPassword, superRecord.passwordHash))
        ) {
          return { ok: false, error: 'A senha atual está incorreta.' };
        }
        const updatedRecord: LocalSuperAdminAuthRecord = {
          ...superRecord,
          passwordHash: await hashPasswordSecure(newPassword),
          mustChangePassword: false,
          updatedAt: new Date().toISOString(),
        };
        setLocalSuperAdminAuth(updatedRecord);
        try {
          localStorage.setItem(
            LOCAL_SUPER_ADMIN_AUTH_KEY,
            JSON.stringify(updatedRecord)
          );
        } catch {
          // Ignore storage issues
        }
        showToast('Senha alterada com sucesso!');
        return { ok: true };
      }

      if (currentUser.role === 'admin') {
        const staffAdmin = state.staff.find((m) => m.id === currentUser.id);
        if (staffAdmin) {
          if (
            !(await verifyPasswordAsync(
              currentPassword,
              staffAdmin.passwordHash
            ))
          ) {
            return { ok: false, error: 'A senha atual está incorreta.' };
          }
          const secureHash = await hashPasswordSecure(newPassword);
          const updatedMember: StaffMember = {
            ...staffAdmin,
            passwordHash: secureHash,
            mustChangePassword: false,
          };
          setState((prev) => ({
            ...prev,
            staff: prev.staff.map((m) =>
              m.id === currentUser.id ? updatedMember : m
            ),
          }));
          showToast('Senha alterada com sucesso!');
          return { ok: true };
        }

        if (
          !(await verifyPasswordAsync(
            currentPassword,
            state.adminProfile.passwordHash
          ))
        ) {
          return { ok: false, error: 'A senha atual está incorreta.' };
        }
        const updatedAdmin: AdminProfile = {
          ...state.adminProfile,
          passwordHash: await hashPasswordSecure(newPassword),
        };
        setState((prev) => ({
          ...prev,
          adminProfile: updatedAdmin,
        }));
        setLocalAdmins((prev) =>
          prev.map((a) => (a.id === updatedAdmin.id ? updatedAdmin : a))
        );
        showToast('Senha alterada com sucesso!');
        return { ok: true };
      }

      const member = state.staff.find((m) => m.id === currentUser.id);
      if (
        !member ||
        !(await verifyPasswordAsync(currentPassword, member.passwordHash))
      ) {
        return { ok: false, error: 'A senha atual está incorreta.' };
      }

      const updatedMember: StaffMember = {
        ...member,
        passwordHash: await hashPasswordSecure(newPassword),
        mustChangePassword: false,
      };
      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((m) =>
          m.id === currentUser.id ? updatedMember : m
        ),
      }));
      showToast('Sua senha foi alterada!');
      return { ok: true };
    },
    [
      currentUser,
      mustChangePassword,
      localSuperAdminAuth,
      state.adminProfile,
      state.staff,
      showToast,
    ]
  );

  const updateShopSettings = useCallback(
    (settings: ShopSettings) => {
      if (!isAdmin || mustChangePassword) return;
      const nextLogoDataUrl =
        settings.logoDataUrl !== undefined
          ? isValidLogoDataUrl(settings.logoDataUrl)
            ? settings.logoDataUrl.trim()
            : undefined
          : state.shopSettings.logoDataUrl;
      const nextShop: ShopSettings = {
        name: settings.name.trim() || 'LavaFácil',
        cnpj: (settings.cnpj || '').trim(),
        phone: settings.phone.trim(),
        email: (settings.email || '').trim(),
        cep: (settings.cep || '').trim(),
        street: (settings.street || '').trim(),
        number: (settings.number || '').trim(),
        complement: (settings.complement || '').trim(),
        neighborhood: (settings.neighborhood || '').trim(),
        city: (settings.city || '').trim(),
        state: (settings.state || '').trim().toUpperCase(),
        logoDataUrl: nextLogoDataUrl,
        planTier: settings.planTier ?? state.shopSettings.planTier,
        billingCycle: settings.billingCycle ?? state.shopSettings.billingCycle,
        isTrial:
          settings.isTrial !== undefined
            ? settings.isTrial
            : state.shopSettings.isTrial,
        trialEndsAt: settings.trialEndsAt ?? state.shopSettings.trialEndsAt,
      };
      setState((prev) => ({
        ...prev,
        shopSettings: nextShop,
      }));
      void saveEmpresaConfigToFirestore(
        currentEmpresaId,
        nextShop,
        state.serviceCatalog,
        state.paymentFees
      );
      showToast('Dados salvos com sucesso!');
    },
    [
      isAdmin,
      mustChangePassword,
      currentEmpresaId,
      state.shopSettings,
      state.serviceCatalog,
      state.paymentFees,
      showToast,
    ]
  );

  const findByPlate = useCallback(
    (plateQuery: string) => {
      if (
        mustChangePassword ||
        isSuperAdmin ||
        isFuncionarioOperacional ||
        !currentEmpresaId ||
        currentEmpresaId === SEED_PLATFORM_EMPRESA_ID
      ) {
        return null;
      }
      const norm = normalizePlate(plateQuery);
      if (norm.length < 3) return null;
      const vehicle = state.vehicles.find(
        (v) =>
          v.plate === norm && (!v.empresaId || v.empresaId === currentEmpresaId)
      );
      if (!vehicle) return null;
      const customer = state.customers.find(
        (c) =>
          c.id === vehicle.customerId &&
          (!c.empresaId || c.empresaId === currentEmpresaId)
      );
      const orders = state.orders
        .filter(
          (o) =>
            (!o.empresaId || o.empresaId === currentEmpresaId) &&
            (o.vehicleId === vehicle.id || o.plate === vehicle.plate)
        )
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      return { vehicle, customer, orders };
    },
    [
      mustChangePassword,
      isSuperAdmin,
      isFuncionarioOperacional,
      currentEmpresaId,
      state.vehicles,
      state.customers,
      state.orders,
    ]
  );

  const updateCustomerVehicleBasicData = useCallback(
    async (params: {
      vehicleId: string;
      customerId: string;
      customerName: string;
      customerPhone: string;
      plate: string;
      model: string;
      color: string;
      orderId?: string;
      orderNotes?: string;
    }): Promise<{ ok: boolean; error?: string; updatedPlate?: string }> => {
      if (
        mustChangePassword ||
        !roleCapabilities.canEditCustomerVehicle ||
        !currentEmpresaId ||
        currentEmpresaId === SEED_PLATFORM_EMPRESA_ID
      ) {
        return {
          ok: false,
          error: 'Sem permissão para editar dados do cliente ou veículo.',
        };
      }

      const existingVehicle = state.vehicles.find(
        (v) =>
          v.id === params.vehicleId &&
          (!v.empresaId || v.empresaId === currentEmpresaId)
      );
      if (!existingVehicle) {
        return { ok: false, error: 'Veículo não encontrado.' };
      }

      const targetCustomerId = params.customerId || existingVehicle.customerId;
      const existingCustomer = state.customers.find(
        (c) =>
          c.id === targetCustomerId &&
          (!c.empresaId || c.empresaId === currentEmpresaId)
      );

      const cleanName = params.customerName.trim().slice(0, 120);
      const cleanPhone = params.customerPhone.trim().slice(0, 40);
      const cleanPlate = normalizePlate(params.plate);
      const cleanModel = params.model.trim().slice(0, 120);
      const cleanColor = params.color.trim().slice(0, 60) || 'Não informada';

      if (!cleanName) {
        return { ok: false, error: 'Informe o nome do cliente.' };
      }
      if (cleanPlate.length < 7) {
        return {
          ok: false,
          error: 'Informe a placa completa com 7 letras e números.',
        };
      }
      if (!cleanModel) {
        return { ok: false, error: 'Informe o modelo do veículo.' };
      }

      const duplicateVehicle = state.vehicles.find(
        (v) =>
          v.id !== existingVehicle.id &&
          v.plate === cleanPlate &&
          (!v.empresaId || v.empresaId === currentEmpresaId)
      );
      if (duplicateVehicle) {
        return {
          ok: false,
          error: `Já existe outro veículo cadastrado com a placa ${formatPlateDisplay(
            cleanPlate
          )}.`,
        };
      }

      const now = new Date().toISOString();
      const updatedCustomer: Customer = existingCustomer
        ? {
            ...existingCustomer,
            empresaId: currentEmpresaId,
            name: cleanName,
            phone: cleanPhone,
          }
        : {
            id: targetCustomerId,
            empresaId: currentEmpresaId,
            name: cleanName,
            phone: cleanPhone,
            cpf: 'Não informado',
            email: 'Não informado',
            createdAt: now,
          };

      const updatedVehicle: Vehicle = {
        ...existingVehicle,
        empresaId: currentEmpresaId,
        plate: cleanPlate,
        model: cleanModel,
        color: cleanColor,
      };

      const plateChanged = cleanPlate !== existingVehicle.plate;
      const actorName =
        (currentUser?.name || 'Equipe').trim().slice(0, 120) || 'Equipe';
      const targetOrder = params.orderId
        ? state.orders.find(
            (o) =>
              o.id === params.orderId &&
              o.status !== 'Concluído' &&
              o.status !== 'Estornado' &&
              o.status !== 'Cancelado'
          )
        : undefined;
      const cleanNotes =
        params.orderNotes !== undefined
          ? params.orderNotes.trim().slice(0, 400) || undefined
          : undefined;
      const notesChanged = Boolean(
        targetOrder &&
          params.orderNotes !== undefined &&
          (targetOrder.notes || undefined) !== cleanNotes
      );

      const prevCustomer = state.customers.find(
        (c) => c.id === updatedCustomer.id
      );
      const prevVehicle = existingVehicle;
      const openOrdersForVehicle = state.orders.filter(
        (o) =>
          o.vehicleId === updatedVehicle.id &&
          o.status !== 'Concluído' &&
          o.status !== 'Estornado' &&
          o.status !== 'Cancelado'
      );
      const affectedOrderSnapshots = new Map<string, WashOrder>();
      for (const ord of openOrdersForVehicle) {
        affectedOrderSnapshots.set(ord.id, ord);
      }
      if (targetOrder) {
        affectedOrderSnapshots.set(targetOrder.id, targetOrder);
      }

      const rollbackCustomerVehicle = (
        overrides?: Map<string, WashOrder>
      ) => {
        setState((prev) => ({
          ...prev,
          customers: prevCustomer
            ? prev.customers.map((c) =>
                c.id === updatedCustomer.id ? prevCustomer : c
              )
            : prev.customers.filter((c) => c.id !== updatedCustomer.id),
          vehicles: prev.vehicles.map((v) =>
            v.id === prevVehicle.id ? prevVehicle : v
          ),
          orders: prev.orders.map((o) => {
            if (overrides?.has(o.id)) {
              return overrides.get(o.id)!;
            }
            if (affectedOrderSnapshots.has(o.id)) {
              return affectedOrderSnapshots.get(o.id)!;
            }
            return o;
          }),
        }));
      };

      setState((prev) => {
        const customerExists = prev.customers.some(
          (c) => c.id === updatedCustomer.id
        );
        const nextCustomers = customerExists
          ? prev.customers.map((c) =>
              c.id === updatedCustomer.id ? updatedCustomer : c
            )
          : [updatedCustomer, ...prev.customers];

        const nextVehicles = prev.vehicles.map((v) =>
          v.id === updatedVehicle.id ? updatedVehicle : v
        );

        const nextOrders = prev.orders.map((o) => {
          const isOpen =
            o.status !== 'Concluído' &&
            o.status !== 'Estornado' &&
            o.status !== 'Cancelado';
          if (!isOpen) return o;
          const matchesVehicle = o.vehicleId === updatedVehicle.id;
          const isTargetOrder = Boolean(targetOrder && o.id === targetOrder.id);
          if (!matchesVehicle && !isTargetOrder) return o;
          return {
            ...o,
            ...(matchesVehicle && plateChanged ? { plate: cleanPlate } : {}),
            ...(isTargetOrder && notesChanged ? { notes: cleanNotes } : {}),
            updatedAt: now,
            updatedByName: actorName,
          };
        });

        return {
          ...prev,
          customers: nextCustomers,
          vehicles: nextVehicles,
          orders: nextOrders,
        };
      });

      if (isFirebaseConfigured) {
        try {
          await saveClienteVeiculoToFirestore(
            updatedVehicle,
            updatedCustomer,
            currentEmpresaId
          );

          // Na regra do Firestore, apenas Admin pode alterar `plate` em atendimentos;
          // Recepcionista atualiza `clientes_veiculos` (permitido) e pode atualizar `notes` do atendimento aberto.
          if (plateChanged && isAdmin) {
            for (const ord of openOrdersForVehicle) {
              const isTargetOrder = Boolean(
                targetOrder && ord.id === targetOrder.id
              );
              const res = await updateAtendimentoTransactional({
                orderId: ord.id,
                empresaId: currentEmpresaId,
                expectedVersion: ord.version ?? 1,
                requireNonTerminal: true,
                updater: (cur) => ({
                  ...cur,
                  plate: cleanPlate,
                  ...(isTargetOrder && notesChanged ? { notes: cleanNotes } : {}),
                  updatedByName: actorName,
                }),
              });
              if (!res.ok) {
                const overrides = new Map<string, WashOrder>();
                if (res.latestOrder) {
                  overrides.set(ord.id, res.latestOrder);
                }
                setState((prev) => ({
                  ...prev,
                  orders: prev.orders.map((o) =>
                    o.id === ord.id ? overrides.get(o.id) || ord : o
                  ),
                }));
                const msg =
                  res.error ||
                  'Não foi possível atualizar a placa no atendimento aberto.';
                showToast(msg, 'warning');
                return { ok: false, error: msg };
              }
            }
          } else if (notesChanged && targetOrder) {
            const res = await updateAtendimentoTransactional({
              orderId: targetOrder.id,
              empresaId: currentEmpresaId,
              expectedVersion: targetOrder.version ?? 1,
              requireNonTerminal: true,
              updater: (cur) => ({
                ...cur,
                notes: cleanNotes,
                updatedByName: actorName,
              }),
            });
            if (!res.ok) {
              setState((prev) => ({
                ...prev,
                orders: prev.orders.map((o) =>
                  o.id === targetOrder.id
                    ? res.latestOrder || targetOrder
                    : o
                ),
              }));
              const msg =
                res.error ||
                'Não foi possível atualizar as observações do atendimento.';
              showToast(msg, 'warning');
              return { ok: false, error: msg };
            }
          }
        } catch (err) {
          rollbackCustomerVehicle();
          const msg = translateOrderWriteError(err);
          showToast(msg, 'warning');
          return { ok: false, error: msg };
        }
      }

      showToast('Dados do cliente e veículo atualizados!');
      return { ok: true, updatedPlate: cleanPlate };
    },
    [
      mustChangePassword,
      roleCapabilities.canEditCustomerVehicle,
      currentEmpresaId,
      state.vehicles,
      state.customers,
      state.orders,
      currentUser?.name,
      isAdmin,
      showToast,
    ]
  );

  const registerAndStartWash = useCallback(
    async (
      payload: RegisterAndWashPayload
    ): Promise<{
      ok: boolean;
      order?: WashOrder;
      duplicateOrder?: WashOrder;
      error?: string;
    }> => {
      if (
        mustChangePassword ||
        !roleCapabilities.canOpenOrders ||
        !currentEmpresaId ||
        currentEmpresaId === SEED_PLATFORM_EMPRESA_ID ||
        isSuperAdmin
      ) {
        const msg = mustChangePassword
          ? 'Finalize a troca obrigatória de senha antes de abrir atendimentos.'
          : 'Sem permissão para cadastrar veículos ou abrir atendimentos.';
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }

      if (
        isFirebaseConfigured &&
        activeEmpresa &&
        (!activeEmpresa.ativo ||
          activeEmpresa.status !== 'ativo' ||
          isEmpresaExpired(activeEmpresa))
      ) {
        const msg =
          'A empresa não está ativa ou a assinatura está pendente. Não foi possível lançar a OS.';
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }

      const plateClean = normalizePlate(payload.vehicle.plate);
      const customerName = payload.customer.name.trim().slice(0, 120);
      const vehicleModel = payload.vehicle.model.trim().slice(0, 120);
      if (!customerName) {
        const msg = 'Informe o nome do cliente.';
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }
      if (plateClean.length < 7) {
        const msg = 'Informe a placa completa com 7 letras e números.';
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }
      if (!vehicleModel) {
        const msg = 'Informe o modelo do veículo.';
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }

      const existingActive = findActiveOrderByPlate(
        state.orders,
        plateClean,
        currentEmpresaId
      );
      if (existingActive) {
        const canBypassDuplicate =
          isAdmin && !mustChangePassword && Boolean(payload.allowDuplicateOrder);
        if (!canBypassDuplicate) {
          const msg = `Já existe uma OS ativa (${existingActive.status}) para ${formatPlateDisplay(
            plateClean
          )} desde ${formatOrderDateTimeBR(
            existingActive.createdAt
          )}. Conclua, cancele ou adicione serviços na OS em andamento.`;
          showToast(msg, 'warning');
          return { ok: false, duplicateOrder: existingActive, error: msg };
        }
      }

      const idempotencyKey = `${currentEmpresaId}::${plateClean}`;
      if (inFlightCreatePlateKeysRef.current.has(idempotencyKey)) {
        const msg =
          'Já existe uma abertura em andamento para esta placa. Aguarde a confirmação.';
        return { ok: false, error: msg };
      }
      inFlightCreatePlateKeysRef.current.add(idempotencyKey);

      try {
        const now = new Date().toISOString();
        const baseTs = Date.now();
        const existingVehicle = state.vehicles.find(
          (v) =>
            normalizePlate(v.plate) === plateClean &&
            (!v.empresaId || v.empresaId === currentEmpresaId)
        );
        const existingCustomer = existingVehicle
          ? state.customers.find((c) => c.id === existingVehicle.customerId)
          : undefined;

        const customerId = existingCustomer?.id || existingVehicle?.customerId || `cli-${baseTs}`;
        const vehicleId = existingVehicle?.id || `veh-${baseTs + 1}`;
        const orderId = `ord-${baseTs + 2}`;
        const actorName =
          (currentUser?.name || 'Equipe').trim().slice(0, 120) || 'Equipe';
        const normalizedService = buildNormalizedOrderServiceAndNotes({
          rawServiceType: payload.service.serviceType,
          existingNotes: payload.service.notes,
        });
        const safePrice = Math.max(
          0,
          Math.round((Number(payload.service.price) || 0) * 100) / 100
        );
        const safeCommission = Math.min(
          100,
          Math.max(0, Number(payload.service.commissionPercent) || 0)
        );
        const safeStaffId = sanitizeFirestoreId(payload.service.staffId);

        const targetCustomer: Customer = existingCustomer || {
          id: customerId,
          empresaId: currentEmpresaId,
          name: customerName,
          phone: payload.customer.phone.trim().slice(0, 40),
          cpf: (payload.customer.cpf.trim() || 'Não informado').slice(0, 32),
          email: (payload.customer.email.trim() || 'Não informado').slice(0, 140),
          createdAt: now,
        };

        const targetVehicle: Vehicle = existingVehicle || {
          id: vehicleId,
          empresaId: currentEmpresaId,
          plate: plateClean,
          customerId,
          model: vehicleModel,
          color: payload.vehicle.color.trim().slice(0, 60) || 'Não informada',
          fipeValue: Math.max(0, Number(payload.vehicle.fipeValue) || 0),
          fipeCode: payload.vehicle.fipeCode,
          fipeReference: payload.vehicle.fipeReference || 'Dezembro / 2026',
        };

        const newOrder: WashOrder = {
          id: orderId,
          empresaId: currentEmpresaId,
          plate: plateClean,
          vehicleId,
          customerId,
          serviceType: normalizedService.serviceType,
          price: safePrice,
          status: 'Aguardando',
          staffId: safeStaffId,
          commissionPercent: safeCommission,
          commissionPaid: false,
          version: 1,
          updatedAt: now,
          updatedByName: actorName,
          notes: normalizedService.notes,
          createdAt: now,
          statusChangedAt: now,
          createdByName: actorName,
        };

        if (isFirebaseConfigured) {
          try {
            if (!existingVehicle) {
              await saveClienteVeiculoToFirestore(
                targetVehicle,
                targetCustomer,
                currentEmpresaId
              );
            }
            await saveAtendimentoToFirestore(newOrder, currentEmpresaId);
          } catch (err) {
            const msg = translateOrderWriteError(err);
            showToast(msg, 'warning');
            return { ok: false, error: msg };
          }
        }

        recentOrderCommitsRef.current.set(newOrder.id, {
          order: newOrder,
          expiresAt: Date.now() + 15000,
        });

        setState((prev) => ({
          ...prev,
          customers: existingCustomer
            ? prev.customers
            : [
                targetCustomer,
                ...prev.customers.filter((c) => c.id !== targetCustomer.id),
              ],
          vehicles: existingVehicle
            ? prev.vehicles
            : [
                targetVehicle,
                ...prev.vehicles.filter((v) => v.id !== targetVehicle.id),
              ],
          orders: [
            newOrder,
            ...prev.orders.filter((o) => o.id !== newOrder.id),
          ],
        }));

        showToast(
          existingVehicle
            ? `Nova OS aberta para ${formatPlateDisplay(plateClean)} (${normalizedService.serviceType})!`
            : `${formatPlateDisplay(plateClean)} cadastrado e na fila (${normalizedService.serviceType})!`
        );
        return { ok: true, order: newOrder };
      } finally {
        inFlightCreatePlateKeysRef.current.delete(idempotencyKey);
      }
    },
    [
      mustChangePassword,
      roleCapabilities.canOpenOrders,
      isAdmin,
      currentUser?.name,
      currentEmpresaId,
      isSuperAdmin,
      activeEmpresa,
      state.orders,
      state.vehicles,
      state.customers,
      showToast,
    ]
  );

  const startWashForExistingVehicle = useCallback(
    async (params: {
      vehicleId: string;
      serviceType: ServiceType;
      price: number;
      staffId?: string;
      commissionPercent: number;
      notes?: string;
      allowDuplicateOrder?: boolean;
    }): Promise<{
      ok: boolean;
      order?: WashOrder;
      duplicateOrder?: WashOrder;
      error?: string;
    }> => {
      if (
        mustChangePassword ||
        !roleCapabilities.canOpenOrders ||
        isSuperAdmin ||
        !currentEmpresaId ||
        currentEmpresaId === SEED_PLATFORM_EMPRESA_ID
      ) {
        const msg = mustChangePassword
          ? 'Finalize a troca obrigatória de senha antes de iniciar atendimentos.'
          : 'Sem permissão para iniciar atendimentos no pátio.';
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }

      if (
        isFirebaseConfigured &&
        activeEmpresa &&
        (!activeEmpresa.ativo ||
          activeEmpresa.status !== 'ativo' ||
          isEmpresaExpired(activeEmpresa))
      ) {
        const msg =
          'A empresa não está ativa ou a assinatura está pendente. Não foi possível lançar a OS.';
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }

      const vehicle = state.vehicles.find(
        (v) =>
          v.id === params.vehicleId &&
          (!v.empresaId || v.empresaId === currentEmpresaId)
      );
      if (!vehicle) {
        const msg = 'Veículo não encontrado para iniciar atendimento.';
        showToast(msg, 'warning');
        return { ok: false, error: msg };
      }

      const plateClean =
        normalizePlate(vehicle.plate) ||
        vehicle.plate.trim().toUpperCase().slice(0, 16);

      const existingActive = findActiveOrderByPlate(
        state.orders,
        plateClean,
        currentEmpresaId
      );
      if (existingActive) {
        const canBypassDuplicate =
          isAdmin && !mustChangePassword && Boolean(params.allowDuplicateOrder);
        if (!canBypassDuplicate) {
          const msg = `Já existe uma OS ativa (${existingActive.status}) para ${formatPlateDisplay(
            plateClean
          )} desde ${formatOrderDateTimeBR(
            existingActive.createdAt
          )}. Adicione serviços nela ou conclua/cancele antes de abrir outra.`;
          showToast(msg, 'warning');
          return { ok: false, duplicateOrder: existingActive, error: msg };
        }
      }

      const idempotencyKey = `${currentEmpresaId}::${plateClean}`;
      if (inFlightCreatePlateKeysRef.current.has(idempotencyKey)) {
        const msg =
          'Já existe uma abertura em andamento para esta placa. Aguarde a confirmação.';
        return { ok: false, error: msg };
      }
      inFlightCreatePlateKeysRef.current.add(idempotencyKey);

      try {
        const now = new Date().toISOString();
        const actorName =
          (currentUser?.name || 'Equipe').trim().slice(0, 120) || 'Equipe';
        const normalizedService = buildNormalizedOrderServiceAndNotes({
          rawServiceType: params.serviceType,
          existingNotes: params.notes,
        });
        const safePrice = Math.max(
          0,
          Math.round((Number(params.price) || 0) * 100) / 100
        );
        const safeCommission = Math.min(
          100,
          Math.max(0, Number(params.commissionPercent) || 0)
        );
        const safeStaffId = sanitizeFirestoreId(params.staffId);

        const newOrder: WashOrder = {
          id: `ord-${Date.now()}`,
          empresaId: currentEmpresaId,
          plate: plateClean,
          vehicleId: vehicle.id,
          customerId: vehicle.customerId,
          serviceType: normalizedService.serviceType,
          price: safePrice,
          status: 'Aguardando',
          staffId: safeStaffId,
          commissionPercent: safeCommission,
          commissionPaid: false,
          version: 1,
          updatedAt: now,
          updatedByName: actorName,
          notes: normalizedService.notes,
          createdAt: now,
          statusChangedAt: now,
          createdByName: actorName,
        };

        if (isFirebaseConfigured) {
          try {
            await saveAtendimentoToFirestore(newOrder, currentEmpresaId);
          } catch (err) {
            const msg = translateOrderWriteError(err);
            showToast(msg, 'warning');
            return { ok: false, error: msg };
          }
        }

        recentOrderCommitsRef.current.set(newOrder.id, {
          order: newOrder,
          expiresAt: Date.now() + 15000,
        });

        setState((prev) => ({
          ...prev,
          orders: [
            newOrder,
            ...prev.orders.filter((o) => o.id !== newOrder.id),
          ],
        }));

        showToast(
          `Novo serviço iniciado para ${formatPlateDisplay(vehicle.plate)}!`
        );
        return { ok: true, order: newOrder };
      } finally {
        inFlightCreatePlateKeysRef.current.delete(idempotencyKey);
      }
    },
    [
      mustChangePassword,
      roleCapabilities.canOpenOrders,
      isAdmin,
      isSuperAdmin,
      currentUser?.name,
      currentEmpresaId,
      activeEmpresa,
      state.orders,
      state.vehicles,
      showToast,
    ]
  );

  const advanceOrderStatus = useCallback(
    async (orderId: string, nextStatus: WashStatus) => {
      if (mustChangePassword || isSuperAdmin || isCaixa) return;
      if (
        nextStatus === 'Concluído' ||
        nextStatus === 'Estornado' ||
        nextStatus === 'Cancelado'
      )
        return;

      const target = state.orders.find((o) => o.id === orderId);
      if (!target) return;

      if (isFuncionarioOperacional && target.staffId !== currentUser?.id) {
        showToast(
          'Você só pode atualizar o andamento dos veículos atribuídos a você.',
          'warning'
        );
        return;
      }

      if (
        target.status === 'Concluído' ||
        target.status === 'Estornado' ||
        target.status === 'Cancelado'
      ) {
        showToast(
          target.status === 'Estornado'
            ? 'Este atendimento foi estornado e não pode ser alterado.'
            : target.status === 'Cancelado'
            ? 'Este atendimento foi cancelado e não pode ser alterado.'
            : 'Este atendimento já foi concluído.',
          'warning'
        );
        return;
      }

      const now = new Date().toISOString();
      const expectedVersion = target.version ?? 1;
      const optimisticOrder: WashOrder = {
        ...target,
        status: nextStatus,
        statusChangedAt: now,
        updatedAt: now,
        updatedByName: currentUser?.name,
        version: expectedVersion + 1,
      };

      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? optimisticOrder : o
        ),
      }));

      if (isFirebaseConfigured) {
        try {
          const res = await updateAtendimentoTransactional({
            orderId,
            empresaId: currentEmpresaId,
            expectedVersion,
            requireNonTerminal: true,
            updater: (cur) => ({
              ...cur,
              status: nextStatus,
              statusChangedAt: now,
              updatedByName: currentUser?.name,
            }),
          });
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === orderId ? res.latestOrder || target : o
              ),
            }));
            showToast(
              res.error ||
                'Este atendimento acabou de ser atualizado por outro aparelho.',
              'warning'
            );
            return;
          }
          if (res.latestOrder) {
            recentOrderCommitsRef.current.set(res.latestOrder.id, {
              order: res.latestOrder,
              expiresAt: Date.now() + 15000,
            });
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === orderId ? res.latestOrder! : o
              ),
            }));
          }
        } catch (err) {
          setState((prev) => ({
            ...prev,
            orders: prev.orders.map((o) => (o.id === orderId ? target : o)),
          }));
          showToast(translateOrderWriteError(err), 'warning');
          return;
        }
      }

      const labels: Record<WashStatus, string> = {
        Aguardando: 'movido para Aguardando',
        Lavando: 'em lavagem no box',
        Pronto: 'pronto para retirada',
        Concluído: 'concluído',
        Cancelado: 'cancelado',
        Estornado: 'estornado',
      };
      showToast(`Veículo ${labels[nextStatus]}!`, 'info');
    },
    [
      mustChangePassword,
      isSuperAdmin,
      isCaixa,
      isFuncionarioOperacional,
      state.orders,
      currentEmpresaId,
      currentUser?.id,
      currentUser?.name,
      showToast,
    ]
  );

  const assignOrderStaff = useCallback(
    async (orderId: string, staffId: string, commissionPercent: number) => {
      if (mustChangePassword || !roleCapabilities.canAssignWasher) {
        if (!mustChangePassword && currentUser) {
          showToast('Sem permissão para direcionar o lavador.', 'warning');
        }
        return;
      }
      const target = state.orders.find((o) => o.id === orderId);
      if (!target) return;
      if (
        target.status === 'Concluído' ||
        target.status === 'Estornado' ||
        target.status === 'Cancelado'
      ) {
        showToast('Este atendimento já foi encerrado.', 'warning');
        return;
      }

      const now = new Date().toISOString();
      const expectedVersion = target.version ?? 1;
      const optimisticOrder: WashOrder = {
        ...target,
        staffId: staffId || undefined,
        commissionPercent,
        updatedAt: now,
        updatedByName: currentUser?.name,
        version: expectedVersion + 1,
      };

      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? optimisticOrder : o
        ),
      }));

      if (isFirebaseConfigured) {
        try {
          const res = await updateAtendimentoTransactional({
            orderId,
            empresaId: currentEmpresaId,
            expectedVersion,
            requireNonTerminal: true,
            updater: (cur) => ({
              ...cur,
              staffId: staffId || undefined,
              commissionPercent,
              updatedByName: currentUser?.name,
            }),
          });
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === orderId ? res.latestOrder || target : o
              ),
            }));
            showToast(
              res.error ||
                'Este atendimento acabou de ser atualizado por outro aparelho.',
              'warning'
            );
            return;
          }
          if (res.latestOrder) {
            recentOrderCommitsRef.current.set(res.latestOrder.id, {
              order: res.latestOrder,
              expiresAt: Date.now() + 15000,
            });
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === orderId ? res.latestOrder! : o
              ),
            }));
          }
        } catch (err) {
          setState((prev) => ({
            ...prev,
            orders: prev.orders.map((o) => (o.id === orderId ? target : o)),
          }));
          showToast(translateOrderWriteError(err), 'warning');
          return;
        }
      }
      showToast('Responsável atualizado no serviço.', 'info');
    },
    [
      mustChangePassword,
      roleCapabilities.canAssignWasher,
      currentUser,
      state.orders,
      currentEmpresaId,
      showToast,
    ]
  );

  const addOrderServices = useCallback(
    async (
      orderId: string,
      additions: { name: string; price: number }[]
    ): Promise<{ ok: boolean; error?: string }> => {
      if (mustChangePassword || !roleCapabilities.canAddOrderServices) {
        return {
          ok: false,
          error: 'Sem permissão para adicionar serviços neste atendimento.',
        };
      }
      const validAdditions = additions
        .map((a) => ({
          name: a.name.trim(),
          price: Math.max(0, Math.round((Number(a.price) || 0) * 100) / 100),
        }))
        .filter((a) => a.name.length > 0);

      if (validAdditions.length === 0) {
        return {
          ok: false,
          error: 'Selecione ou informe pelo menos um serviço para adicionar.',
        };
      }

      const target = state.orders.find((o) => o.id === orderId);
      if (!target) {
        return { ok: false, error: 'Atendimento não encontrado.' };
      }
      if (
        target.status === 'Concluído' ||
        target.status === 'Estornado' ||
        target.status === 'Cancelado'
      ) {
        return {
          ok: false,
          error: 'Não é possível adicionar serviços em um atendimento encerrado.',
        };
      }

      const addedSum =
        Math.round(
          validAdditions.reduce((sum, item) => sum + item.price, 0) * 100
        ) / 100;
      const addedNames = validAdditions.map((a) => a.name);
      const mergeServiceFields = (currentType: string, currentNotes?: string) =>
        buildNormalizedOrderServiceAndNotes({
          rawServiceType: [currentType.trim(), ...addedNames]
            .filter(Boolean)
            .join(' + '),
          existingNotes: currentNotes,
        });

      const now = new Date().toISOString();
      const expectedVersion = target.version ?? 1;
      const actorName = (currentUser?.name || 'Equipe').trim().slice(0, 120) || 'Equipe';
      const optimisticMerged = mergeServiceFields(target.serviceType, target.notes);

      const optimisticOrder: WashOrder = {
        ...target,
        serviceType: optimisticMerged.serviceType,
        notes: optimisticMerged.notes,
        price: Math.round((target.price + addedSum) * 100) / 100,
        updatedAt: now,
        updatedByName: actorName,
        version: expectedVersion + 1,
      };

      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? optimisticOrder : o
        ),
      }));

      if (isFirebaseConfigured) {
        try {
          const res = await updateAtendimentoTransactional({
            orderId,
            empresaId: currentEmpresaId,
            expectedVersion,
            requireNonTerminal: true,
            updater: (cur) => {
              const merged = mergeServiceFields(cur.serviceType, cur.notes);
              return {
                ...cur,
                serviceType: merged.serviceType,
                notes: merged.notes,
                price: Math.round((cur.price + addedSum) * 100) / 100,
                updatedByName: actorName,
              };
            },
          });
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === orderId ? res.latestOrder || target : o
              ),
            }));
            const msg =
              res.error ||
              'Este atendimento acabou de ser atualizado por outro aparelho.';
            showToast(msg, 'warning');
            return { ok: false, error: msg };
          }
          if (res.latestOrder) {
            recentOrderCommitsRef.current.set(res.latestOrder.id, {
              order: res.latestOrder,
              expiresAt: Date.now() + 15000,
            });
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === orderId ? res.latestOrder! : o
              ),
            }));
          }
        } catch (err) {
          setState((prev) => ({
            ...prev,
            orders: prev.orders.map((o) => (o.id === orderId ? target : o)),
          }));
          const msg = translateOrderWriteError(err);
          showToast(msg, 'warning');
          return { ok: false, error: msg };
        }
      }

      showToast(
        `${addedNames.length === 1 ? 'Serviço adicionado' : `${addedNames.length} serviços adicionados`} ao atendimento!`
      );
      return { ok: true };
    },
    [
      mustChangePassword,
      roleCapabilities.canAddOrderServices,
      state.orders,
      currentUser?.name,
      currentEmpresaId,
      showToast,
    ]
  );

  const cancelOrder = useCallback(
    async (
      orderId: string,
      reason?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (mustChangePassword || !roleCapabilities.canCancelOpenOrder) {
        return {
          ok: false,
          error: 'Sem permissão para cancelar atendimentos do pátio.',
        };
      }
      const target = state.orders.find((o) => o.id === orderId);
      if (!target) {
        return { ok: false, error: 'Atendimento não encontrado.' };
      }
      if (target.status === 'Cancelado') {
        return { ok: false, error: 'Este atendimento já foi cancelado.' };
      }
      if (target.status === 'Estornado') {
        return { ok: false, error: 'Este atendimento já foi estornado.' };
      }
      if (target.status === 'Concluído') {
        return {
          ok: false,
          error:
            'Este atendimento já foi pago. Para cancelar após pagamento, utilize Estornar Lavagem.',
        };
      }

      const now = new Date().toISOString();
      const actorName = (currentUser?.name || 'Equipe').trim().slice(0, 120) || 'Equipe';
      const cleanReason = reason?.trim().slice(0, 240) || undefined;
      const expectedVersion = target.version ?? 1;

      const canceledOrder: WashOrder = {
        ...target,
        status: 'Cancelado',
        statusChangedAt: now,
        canceledAt: now,
        canceledByName: actorName,
        cancelReason: cleanReason,
        updatedAt: now,
        updatedByName: actorName,
        version: expectedVersion + 1,
      };

      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === orderId ? canceledOrder : o)),
      }));

      if (isFirebaseConfigured) {
        try {
          const res = await updateAtendimentoTransactional({
            orderId,
            empresaId: currentEmpresaId,
            expectedVersion,
            requireNonTerminal: true,
            updater: (cur) => ({
              ...cur,
              status: 'Cancelado',
              statusChangedAt: now,
              canceledAt: now,
              canceledByName: actorName,
              cancelReason: cleanReason,
              updatedByName: actorName,
            }),
          });
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === orderId ? res.latestOrder || target : o
              ),
            }));
            const msg =
              res.error ||
              'Este atendimento acabou de ser atualizado por outro aparelho.';
            showToast(msg, 'warning');
            return { ok: false, error: msg };
          }
          if (res.latestOrder) {
            recentOrderCommitsRef.current.set(res.latestOrder.id, {
              order: res.latestOrder,
              expiresAt: Date.now() + 15000,
            });
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === orderId ? res.latestOrder! : o
              ),
            }));
          }
        } catch (err) {
          setState((prev) => ({
            ...prev,
            orders: prev.orders.map((o) => (o.id === orderId ? target : o)),
          }));
          const msg = translateOrderWriteError(err);
          showToast(msg, 'warning');
          return { ok: false, error: msg };
        }
      }

      showToast('Atendimento cancelado e removido da fila do pátio.', 'info');
      return { ok: true };
    },
    [
      mustChangePassword,
      roleCapabilities.canCancelOpenOrder,
      state.orders,
      currentUser?.name,
      currentEmpresaId,
      showToast,
    ]
  );

  const authorizeAdminDiscount = useCallback(
    async (
      usernameOrEmail: string,
      password: string
    ): Promise<{ ok: boolean; error?: string; adminName?: string }> => {
      const cleanId = normalizeUsername(usernameOrEmail);
      if (!cleanId || !password) {
        return {
          ok: false,
          error: 'Informe o usuário (ou e-mail) e a senha do Administrador.',
        };
      }
      if (isFirebaseConfigured) {
        return verifyEmpresaAdminCredentials({
          usernameOrEmail,
          password,
          expectedEmpresaId: currentEmpresaId,
        });
      }

      const localAdminMatch = localAdmins.find(
        (a) =>
          a.empresaId === currentEmpresaId &&
          (normalizeUsername(a.username) === cleanId ||
            normalizeUsername(a.email) === cleanId)
      );
      if (localAdminMatch) {
        if (!(await verifyPasswordAsync(password, localAdminMatch.passwordHash))) {
          return {
            ok: false,
            error: 'Senha do Administrador incorreta.',
          };
        }
        return { ok: true, adminName: localAdminMatch.name };
      }

      const staffAdminMatch = state.staff.find(
        (m) =>
          m.perfil === 'admin' &&
          m.accessEnabled &&
          (normalizeUsername(m.username) === cleanId ||
            normalizeUsername(m.email) === cleanId)
      );
      if (staffAdminMatch) {
        if (!(await verifyPasswordAsync(password, staffAdminMatch.passwordHash))) {
          return {
            ok: false,
            error: 'Senha do Administrador incorreta.',
          };
        }
        return { ok: true, adminName: staffAdminMatch.name };
      }

      return {
        ok: false,
        error:
          'Credenciais inválidas ou usuário não possui perfil Administrador ativo nesta empresa.',
      };
    },
    [currentEmpresaId, localAdmins, state.staff]
  );

  const completeOrderAndPay = useCallback(
    async (
      payload: CompleteOrderPayload
    ): Promise<{
      order: WashOrder | null;
      commissionAmount: number;
      conflict?: boolean;
      error?: string;
    }> => {
      if (mustChangePassword || (!isAdmin && !isCaixa)) {
        return {
          order: null,
          commissionAmount: 0,
          error: 'Sem permissão para receber pagamentos.',
        };
      }
      if (
        isFirebaseConfigured &&
        activeEmpresa &&
        (!activeEmpresa.ativo ||
          activeEmpresa.status !== 'ativo' ||
          isEmpresaExpired(activeEmpresa))
      ) {
        const msg =
          'A empresa não está ativa ou a assinatura está pendente/vencida. Não foi possível concluir o recebimento.';
        showToast(msg, 'warning');
        return {
          order: null,
          commissionAmount: 0,
          error: msg,
        };
      }
      const target = state.orders.find((o) => o.id === payload.orderId);
      if (!target) {
        return {
          order: null,
          commissionAmount: 0,
          error: 'Atendimento não encontrado.',
        };
      }
      if (
        target.status === 'Concluído' ||
        target.status === 'Estornado' ||
        target.status === 'Cancelado'
      ) {
        const msg =
          target.status === 'Estornado'
            ? 'Este atendimento foi estornado e não pode ser recebido.'
            : target.status === 'Cancelado'
            ? 'Este atendimento foi cancelado porque o cliente desistiu.'
            : 'Este atendimento já foi concluído e pago em outro aparelho.';
        showToast(msg, 'warning');
        return {
          order: null,
          commissionAmount: 0,
          conflict: true,
          error: msg,
        };
      }

      const vehicle = state.vehicles.find((v) => v.id === target.vehicleId);
      const resolvedStaffId =
        payload.staffId !== undefined ? payload.staffId : target.staffId;
      const staffMember = resolvedStaffId
        ? state.staff.find((s) => s.id === resolvedStaffId)
        : undefined;
      const now = new Date().toISOString();
      const plateFormatted = formatPlateDisplay(target.plate);
      const serviceSubtotal =
        payload.serviceSubtotal !== undefined
          ? Math.max(0, Math.round(payload.serviceSubtotal * 100) / 100)
          : payload.receivedAmount !== undefined
            ? Math.max(0, Math.round(payload.receivedAmount * 100) / 100)
            : target.price;
      const grossTotal =
        payload.receivedAmount !== undefined
          ? Math.max(0, Math.round(payload.receivedAmount * 100) / 100)
          : serviceSubtotal;
      const feePercent = isPro ? Math.max(0, payload.feePercent ?? 0) : 0;
      const feeAmount = isPro
        ? payload.feeAmount !== undefined
          ? Math.max(0, Math.round(payload.feeAmount * 100) / 100)
          : Math.round(serviceSubtotal * (feePercent / 100) * 100) / 100
        : 0;
      const netAmount = isPro
        ? payload.netAmount !== undefined
          ? Math.max(0, Math.round(payload.netAmount * 100) / 100)
          : Math.max(0, Math.round((grossTotal - feeAmount) * 100) / 100)
        : serviceSubtotal;
      const installments = isPro
        ? Math.max(1, Math.min(12, payload.installments ?? 1))
        : 1;

      const staffCommissionPct =
        staffMember?.defaultCommissionPercent ??
        (resolvedStaffId && resolvedStaffId === target.staffId
          ? target.commissionPercent
          : 0);
      const commissionAmount =
        resolvedStaffId && staffCommissionPct > 0
          ? Math.round(serviceSubtotal * (staffCommissionPct / 100) * 100) / 100
          : 0;

      const discountAmount =
        payload.discountAmount && payload.discountAmount > 0
          ? Math.round(payload.discountAmount * 100) / 100
          : undefined;
      const discountAuthorizedBy = discountAmount
        ? payload.discountAuthorizedBy?.trim() || undefined
        : undefined;

      const discountNote = discountAmount
        ? `Desc. R$ ${discountAmount.toFixed(2).replace('.', ',')}${
            discountAuthorizedBy ? ` (Aut.: ${discountAuthorizedBy})` : ''
          }`
        : '';
      const combinedNotes = [target.notes, discountNote]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 400);

      const expectedVersion = target.version ?? 1;
      const updatedOrder: WashOrder = {
        ...target,
        empresaId: currentEmpresaId,
        price: serviceSubtotal,
        grossAmount: grossTotal,
        cardFeePercent: feePercent,
        cardFeeAmount: feeAmount,
        netAmount,
        installments,
        discountAmount,
        discountAuthorizedBy,
        status: 'Concluído',
        paymentMethod: payload.paymentMethod,
        staffId: resolvedStaffId || undefined,
        commissionPercent: staffCommissionPct,
        commissionPaid: commissionAmount > 0,
        commissionSettled: false,
        notes: combinedNotes || undefined,
        statusChangedAt: now,
        completedAt: now,
        updatedAt: now,
        updatedByName: currentUser?.name,
        completedByName: currentUser?.name,
        version: expectedVersion + 1,
      };

      const incomeTrxId = `trx-ent-${target.id}`;
      const incomeTrx: Transaction = {
        id: incomeTrxId,
        empresaId: currentEmpresaId,
        type: 'entrada',
        category: 'Lavagem',
        description: `${target.serviceType} · ${vehicle?.model.split(' ').slice(0, 2).join(' ') || 'Veículo'} (${plateFormatted})`.slice(
          0,
          240
        ),
        amount: netAmount,
        grossAmount: grossTotal,
        feePercent,
        feeAmount,
        netAmount,
        installments,
        discountAmount,
        discountAuthorizedBy,
        paymentMethod: payload.paymentMethod,
        date: now,
        orderId: target.id,
        createdByName: target.createdByName,
        createdAtRef: target.createdAt,
        completedByName: currentUser?.name,
      };

      const newTransactions: Transaction[] = [incomeTrx];

      if (commissionAmount > 0 && resolvedStaffId) {
        newTransactions.push({
          id: `trx-com-${target.id}`,
          empresaId: currentEmpresaId,
          type: 'saida',
          category: 'Comissão / Equipe',
          description: `Comissão - ${staffMember?.name || 'Equipe'} (${plateFormatted})`.slice(
            0,
            240
          ),
          amount: commissionAmount,
          paymentMethod: 'Dinheiro',
          date: now,
          orderId: target.id,
        });
      }

      const newTrxIds = new Set(newTransactions.map((t) => t.id));
      if (inFlightCompleteOrderIdsRef.current.has(target.id)) {
        return {
          order: null,
          commissionAmount: 0,
          error: 'O recebimento deste atendimento já está sendo registrado.',
        };
      }
      inFlightCompleteOrderIdsRef.current.add(target.id);

      try {
        let confirmedOrder = updatedOrder;
        if (isFirebaseConfigured) {
          try {
            const res = await completeAtendimentoTransactional({
              order: updatedOrder,
              transactions: newTransactions,
              empresaId: currentEmpresaId,
              expectedVersion,
            });
            if (!res.ok) {
              if (res.latestOrder) {
                recentOrderCommitsRef.current.set(res.latestOrder.id, {
                  order: res.latestOrder,
                  expiresAt: Date.now() + 15000,
                });
                setState((prev) => ({
                  ...prev,
                  orders: prev.orders.map((o) =>
                    o.id === target.id ? res.latestOrder! : o
                  ),
                }));
              }
              const errMsg =
                res.error ||
                'Este atendimento foi atualizado em outro aparelho antes do recebimento.';
              showToast(errMsg, 'warning');
              return {
                order: null,
                commissionAmount: 0,
                conflict: res.conflict,
                error: errMsg,
              };
            }
            if (res.latestOrder) {
              confirmedOrder = res.latestOrder;
            }
          } catch (err) {
            const errMsg = translateOrderWriteError(err);
            showToast(errMsg, 'warning');
            return {
              order: null,
              commissionAmount: 0,
              error: errMsg,
            };
          }
        }

        recentOrderCommitsRef.current.set(confirmedOrder.id, {
          order: confirmedOrder,
          expiresAt: Date.now() + 15000,
        });

        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === target.id ? confirmedOrder : o
          ),
          transactions: [
            ...newTransactions,
            ...prev.transactions.filter((t) => !newTrxIds.has(t.id)),
          ],
        }));

        showToast(`Recebimento registrado (${payload.paymentMethod})!`);
        return { order: confirmedOrder, commissionAmount };
      } finally {
        inFlightCompleteOrderIdsRef.current.delete(target.id);
      }
    },
    [
      mustChangePassword,
      currentUser?.name,
      currentEmpresaId,
      activeEmpresa,
      isAdmin,
      isCaixa,
      isPro,
      state.orders,
      state.vehicles,
      state.staff,
      showToast,
    ]
  );

  const refundOrder = useCallback(
    async (
      orderId: string,
      reason: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (mustChangePassword || !isAdmin) {
        return {
          ok: false,
          error: 'Somente o Administrador pode estornar uma lavagem paga.',
        };
      }
      const cleanReason = reason.trim().slice(0, 240);
      if (!cleanReason) {
        return {
          ok: false,
          error: 'Informe o motivo do estorno.',
        };
      }
      const target = state.orders.find((o) => o.id === orderId);
      if (!target) {
        return { ok: false, error: 'Atendimento não encontrado.' };
      }
      if (target.status === 'Estornado') {
        return { ok: false, error: 'Este atendimento já foi estornado.' };
      }
      if (target.status !== 'Concluído') {
        return {
          ok: false,
          error: 'Somente lavagens concluídas e pagas podem ser estornadas.',
        };
      }

      const now = new Date().toISOString();
      const adminName =
        currentUser?.name || state.adminProfile.name || 'Administrador';
      const plateFormatted = formatPlateDisplay(target.plate);
      const refundAmount = Math.max(0, target.netAmount ?? target.price);
      const expectedVersion = target.version ?? 1;

      const refundedOrder: WashOrder = {
        ...target,
        status: 'Estornado',
        commissionPaid: false,
        commissionSettled: false,
        refundedAt: now,
        refundedByName: adminName,
        refundReason: cleanReason,
        statusChangedAt: now,
        updatedAt: now,
        updatedByName: adminName,
        version: expectedVersion + 1,
      };

      const refundTrx: Transaction = {
        id: `trx-est-${target.id}`,
        empresaId: currentEmpresaId,
        type: 'saida',
        category: 'Estorno',
        description: `Estorno (${plateFormatted}) - ${cleanReason}`.slice(0, 240),
        amount: refundAmount,
        grossAmount: target.grossAmount,
        feePercent: target.cardFeePercent,
        feeAmount: target.cardFeeAmount,
        netAmount: refundAmount,
        paymentMethod: target.paymentMethod || 'Manual',
        date: now,
        orderId: target.id,
        refundReason: cleanReason,
        refundedByName: adminName,
        createdByName: target.createdByName,
        completedByName: target.completedByName,
      };

      const removedCommissionTrxs = state.transactions.filter(
        (t) => t.orderId === target.id && t.category === 'Comissão / Equipe'
      );
      const removedComIds = new Set(removedCommissionTrxs.map((t) => t.id));

      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === target.id ? refundedOrder : o)),
        transactions: [
          refundTrx,
          ...prev.transactions.filter(
            (t) => t.id !== refundTrx.id && !removedComIds.has(t.id)
          ),
        ],
      }));

      if (isFirebaseConfigured) {
        try {
          const res = await refundAtendimentoTransactional({
            orderId: target.id,
            empresaId: currentEmpresaId,
            expectedVersion,
            reason: cleanReason,
            refundedByName: adminName,
            refundedAt: now,
            refundTransaction: refundTrx,
            commissionTrxIdsToDelete: Array.from(removedComIds),
          });
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              orders: prev.orders.map((o) =>
                o.id === target.id ? res.latestOrder || target : o
              ),
              transactions: [
                ...removedCommissionTrxs,
                ...prev.transactions.filter(
                  (t) => t.id !== refundTrx.id && !removedComIds.has(t.id)
                ),
              ],
            }));
            const msg = res.error || 'Não foi possível estornar o atendimento.';
            showToast(msg, 'warning');
            return { ok: false, error: msg };
          }
        } catch (err) {
          setState((prev) => ({
            ...prev,
            orders: prev.orders.map((o) => (o.id === target.id ? target : o)),
            transactions: [
              ...removedCommissionTrxs,
              ...prev.transactions.filter(
                (t) => t.id !== refundTrx.id && !removedComIds.has(t.id)
              ),
            ],
          }));
          const msg = translateOrderWriteError(err);
          showToast(msg, 'warning');
          return { ok: false, error: msg };
        }
      }

      if (target.commissionSettled) {
        showToast(
          'Lavagem estornada! Atenção: a comissão deste serviço já estava marcada como paga.',
          'warning'
        );
      } else {
        showToast('Lavagem estornada e saída registrada no caixa!', 'info');
      }
      return { ok: true };
    },
    [
      isAdmin,
      state.orders,
      state.transactions,
      state.adminProfile.name,
      currentUser?.name,
      currentEmpresaId,
      showToast,
    ]
  );

  const markStaffCommissionsPaid = useCallback(
    async (staffId: string, orderIds: string[]) => {
      if (mustChangePassword || !isAdmin || orderIds.length === 0) return;
      const member = state.staff.find((s) => s.id === staffId);
      const updatedOrders = state.orders.filter(
        (o) => orderIds.includes(o.id) && o.status === 'Concluído'
      );
      if (updatedOrders.length === 0) return;

      const validIds = new Set(updatedOrders.map((o) => o.id));
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          validIds.has(o.id)
            ? {
                ...o,
                commissionSettled: true,
                updatedAt: now,
                version: (o.version ?? 1) + 1,
              }
            : o
        ),
      }));

      if (isFirebaseConfigured) {
        let lastErrorMessage = '';
        const failedRollbacks = new Map<string, WashOrder>();
        for (const ord of updatedOrders) {
          try {
            const res = await updateAtendimentoTransactional({
              orderId: ord.id,
              empresaId: currentEmpresaId,
              expectedVersion: ord.version ?? 1,
              updater: (cur) =>
                cur.status === 'Concluído'
                  ? { ...cur, commissionSettled: true }
                  : cur,
            });
            if (!res.ok) {
              failedRollbacks.set(ord.id, res.latestOrder || ord);
              lastErrorMessage =
                res.error || 'Não foi possível registrar o pagamento da comissão.';
            }
          } catch (err) {
            failedRollbacks.set(ord.id, ord);
            lastErrorMessage = translateOrderWriteError(err);
          }
        }
        if (failedRollbacks.size > 0) {
          setState((prev) => ({
            ...prev,
            orders: prev.orders.map((o) =>
              failedRollbacks.has(o.id) ? failedRollbacks.get(o.id)! : o
            ),
          }));
          showToast(
            lastErrorMessage ||
              'Não foi possível marcar todas as comissões como pagas.',
            'warning'
          );
          if (failedRollbacks.size === updatedOrders.length) {
            return;
          }
        }
      }

      showToast(
        member
          ? `Comissão de ${member.name.split(' ')[0]} marcada como paga!`
          : 'Comissão marcada como paga!'
      );
    },
    [
      mustChangePassword,
      isAdmin,
      currentEmpresaId,
      state.staff,
      state.orders,
      showToast,
    ]
  );

  const addExpense = useCallback(
    (params: {
      category: TransactionCategory;
      description: string;
      amount: number;
      paymentMethod: PaymentMethod;
    }) => {
      if (mustChangePassword || !isAdmin) return;
      if (!isPro) {
        showToast('Recurso exclusivo do Plano Completo.', 'warning');
        return;
      }
      const trx: Transaction = {
        id: `trx-${Date.now()}`,
        empresaId: currentEmpresaId,
        type: 'saida',
        category: params.category,
        description: params.description.trim(),
        amount: params.amount,
        paymentMethod: params.paymentMethod,
        date: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        transactions: [trx, ...prev.transactions],
      }));
      void saveTransactionToFirestore(trx, currentEmpresaId);
      showToast('Gasto lançado no financeiro.');
    },
    [isAdmin, isPro, currentEmpresaId, showToast]
  );

  const adjustInventory = useCallback(
    (
      itemId: string,
      delta: number,
      restockCost?: number,
      paymentMethod: PaymentMethod = 'Pix'
    ) => {
      if (mustChangePassword || !isAdmin) return;
      if (!isPro) {
        showToast('Recurso exclusivo do Plano Completo.', 'warning');
        return;
      }
      const item = state.inventory.find((i) => i.id === itemId);
      if (!item) return;

      const nextQty = Math.max(0, item.quantity + delta);
      const now = new Date().toISOString();

      const extraTransactions: Transaction[] = [];
      if (isAdmin && delta > 0 && restockCost && restockCost > 0) {
        extraTransactions.push({
          id: `trx-${Date.now()}`,
          empresaId: currentEmpresaId,
          type: 'saida',
          category: 'Produtos',
          description: `Reposição: ${item.name} (+${delta} ${item.unit})`,
          amount: restockCost,
          paymentMethod,
          date: now,
        });
      }

      const updatedItem: InventoryItem = {
        ...item,
        empresaId: currentEmpresaId,
        quantity: nextQty,
        lastCost:
          isAdmin && restockCost && restockCost > 0
            ? restockCost
            : item.lastCost,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        inventory: prev.inventory.map((i) =>
          i.id === itemId ? updatedItem : i
        ),
        transactions:
          extraTransactions.length > 0
            ? [...extraTransactions, ...prev.transactions]
            : prev.transactions,
      }));
      void saveInventoryItemToFirestore(updatedItem, currentEmpresaId);
      for (const trx of extraTransactions) {
        void saveTransactionToFirestore(trx, currentEmpresaId);
      }

      if (delta < 0) {
        showToast(
          `Uso registrado: ${item.name} (${nextQty} ${item.unit})`,
          'info'
        );
      } else {
        showToast(
          extraTransactions.length > 0
            ? `Estoque reposto e gasto lançado no Financeiro!`
            : `Estoque atualizado: ${nextQty} ${item.unit}`
        );
      }
    },
    [isAdmin, isPro, currentEmpresaId, state.inventory, showToast]
  );

  const addInventoryItem = useCallback(
    (params: {
      name: string;
      unit: InventoryUnit;
      quantity: number;
      minQuantity: number;
      initialCost?: number;
      paymentMethod?: PaymentMethod;
    }) => {
      if (mustChangePassword || !isAdmin) return;
      if (!isPro) {
        showToast('Recurso exclusivo do Plano Completo.', 'warning');
        return;
      }
      const now = new Date().toISOString();
      const newItem: InventoryItem = {
        id: `inv-${Date.now()}`,
        empresaId: currentEmpresaId,
        name: params.name.trim(),
        unit: params.unit,
        quantity: params.quantity,
        minQuantity: params.minQuantity,
        lastCost: isAdmin ? params.initialCost : undefined,
        updatedAt: now,
      };

      const extraTransactions: Transaction[] = [];
      if (isAdmin && params.initialCost && params.initialCost > 0) {
        extraTransactions.push({
          id: `trx-${Date.now() + 1}`,
          empresaId: currentEmpresaId,
          type: 'saida',
          category: 'Produtos',
          description: `Compra inicial: ${newItem.name} (${newItem.quantity} ${newItem.unit})`,
          amount: params.initialCost,
          paymentMethod: params.paymentMethod || 'Pix',
          date: now,
        });
      }

      setState((prev) => ({
        ...prev,
        inventory: [newItem, ...prev.inventory],
        transactions:
          extraTransactions.length > 0
            ? [...extraTransactions, ...prev.transactions]
            : prev.transactions,
      }));
      void saveInventoryItemToFirestore(newItem, currentEmpresaId);
      for (const trx of extraTransactions) {
        void saveTransactionToFirestore(trx, currentEmpresaId);
      }
      showToast(`Produto "${newItem.name}" adicionado ao estoque!`);
    },
    [isAdmin, isPro, currentEmpresaId, showToast]
  );

  const addStaffMember = useCallback(
    async (params: {
      name: string;
      role: StaffRole;
      perfil?: 'funcionario' | 'recepcionista' | 'caixa' | 'admin';
      phone: string;
      email: string;
      username: string;
      password: string;
      accessEnabled: boolean;
      paymentNote: string;
      defaultCommissionPercent: number;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (mustChangePassword || !isAdmin) {
        return {
          ok: false,
          error: 'Apenas o administrador pode cadastrar funcionários.',
        };
      }
      const cleanUser = normalizeUsername(params.username);
      if (!cleanUser) {
        return { ok: false, error: 'Defina um usuário de acesso.' };
      }
      if (params.password.trim().length < 6) {
        return {
          ok: false,
          error: 'A senha inicial deve ter no mínimo 6 caracteres.',
        };
      }
      const conflict =
        cleanUser === normalizeUsername(state.adminProfile.username) ||
        state.staff.some((s) => normalizeUsername(s.username) === cleanUser);
      if (conflict) {
        return { ok: false, error: 'Este usuário de acesso já está em uso.' };
      }

      const resolvedPerfil = params.perfil || 'funcionario';
      const isTargetRecep =
        resolvedPerfil === 'recepcionista' ||
        isRecepcionistaCargo(params.role);
      const isTargetCaixa =
        resolvedPerfil === 'caixa' || params.role === 'Atendimento / Caixa';

      if (isTargetRecep && !planCapabilities.allowRecepcionista) {
        return {
          ok: false,
          error:
            'O perfil Recepcionista é exclusivo do plano Completo. Faça upgrade para liberar.',
        };
      }
      if (isTargetCaixa && !planCapabilities.allowCaixa) {
        return {
          ok: false,
          error:
            'O perfil Frente de Caixa está disponível a partir do plano Intermediário. Faça upgrade para liberar.',
        };
      }
      if (
        params.accessEnabled !== false &&
        planCapabilities.maxActiveUsers !== null &&
        activeUsersCount >= planCapabilities.maxActiveUsers
      ) {
        return {
          ok: false,
          error: `Limite de ${planCapabilities.maxActiveUsers} usuários ativos atingido no plano ${TIER_CATALOG[currentPlanTier].title}. Faça upgrade para adicionar mais colaboradores.`,
        };
      }

      const authEmail = usernameToFirebaseEmail(cleanUser);
      let newUid = `stf-${Date.now()}`;

      if (isFirebaseConfigured && auth) {
        try {
          newUid = await createAuthUserOnSecondaryApp(
            authEmail,
            params.password
          );
        } catch (err) {
          return { ok: false, error: translateFirebaseAuthError(err) };
        }
      }

      const localPasswordHash = isFirebaseConfigured
        ? ''
        : await hashPasswordSecure(params.password);
      const member: StaffMember = {
        id: newUid,
        empresaId: currentEmpresaId,
        name: params.name.trim(),
        role: params.role,
        perfil: resolvedPerfil,
        phone: params.phone.trim(),
        email: params.email.trim() || authEmail,
        username: cleanUser,
        passwordHash: localPasswordHash,
        mustChangePassword: true,
        accessEnabled: params.accessEnabled,
        status: 'Ativo',
        paymentNote: params.paymentNote.trim(),
        defaultCommissionPercent: params.defaultCommissionPercent,
      };
      setState((prev) => ({
        ...prev,
        staff: [member, ...prev.staff],
      }));
      await saveUsuarioToFirestore(
        staffToUsuarioDoc(member, currentEmpresaId),
        member.id
      );
      showToast(
        `${member.name} adicionado à equipe! Troca de senha exigida no 1º acesso.`
      );
      return { ok: true };
    },
    [
      mustChangePassword,
      isAdmin,
      currentEmpresaId,
      state.adminProfile.username,
      state.staff,
      planCapabilities,
      activeUsersCount,
      currentPlanTier,
      showToast,
    ]
  );

  const updateStaffMember = useCallback(
    async (params: {
      id: string;
      name: string;
      role: StaffRole;
      perfil?: 'funcionario' | 'recepcionista' | 'caixa' | 'admin';
      phone: string;
      email: string;
      username: string;
      newPassword?: string;
      accessEnabled: boolean;
      paymentNote: string;
      defaultCommissionPercent: number;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (mustChangePassword || !isAdmin) {
        return { ok: false, error: 'Ação restrita ao administrador.' };
      }
      const cleanUser = normalizeUsername(params.username);
      if (!cleanUser) {
        return { ok: false, error: 'Informe o usuário de acesso.' };
      }
      const conflict =
        cleanUser === normalizeUsername(state.adminProfile.username) ||
        state.staff.some(
          (s) => s.id !== params.id && normalizeUsername(s.username) === cleanUser
        );
      if (conflict) {
        return {
          ok: false,
          error: 'Este usuário de acesso já pertence a outra pessoa.',
        };
      }
      if (
        !isFirebaseConfigured &&
        params.newPassword &&
        params.newPassword.trim().length < 6
      ) {
        return {
          ok: false,
          error: 'A nova senha deve ter pelo menos 6 caracteres.',
        };
      }

      const existingMember = state.staff.find((s) => s.id === params.id);
      if (existingMember) {
        const nextPerfil = params.perfil || existingMember.perfil || 'funcionario';
        const wasRecep = isRecepcionistaStaffMember(existingMember);
        const willBeRecep =
          nextPerfil === 'recepcionista' || isRecepcionistaCargo(params.role);
        if (willBeRecep && !wasRecep && !planCapabilities.allowRecepcionista) {
          return {
            ok: false,
            error:
              'O perfil Recepcionista é exclusivo do plano Completo. Faça upgrade para liberar.',
          };
        }
        const wasCaixa = isFrenteDeCaixaStaffMember(existingMember);
        const willBeCaixa =
          nextPerfil === 'caixa' || params.role === 'Atendimento / Caixa';
        if (willBeCaixa && !wasCaixa && !planCapabilities.allowCaixa) {
          return {
            ok: false,
            error:
              'O perfil Frente de Caixa está disponível a partir do plano Intermediário. Faça upgrade para liberar.',
          };
        }
        if (
          !existingMember.accessEnabled &&
          params.accessEnabled &&
          planCapabilities.maxActiveUsers !== null &&
          activeUsersCount >= planCapabilities.maxActiveUsers
        ) {
          return {
            ok: false,
            error: `Limite de ${planCapabilities.maxActiveUsers} usuários ativos atingido no plano ${TIER_CATALOG[currentPlanTier].title}. Faça upgrade para reativar este acesso.`,
          };
        }

        const updatedPasswordHash =
          !isFirebaseConfigured && params.newPassword
            ? await hashPasswordSecure(params.newPassword)
            : existingMember.passwordHash;
        const updatedMember: StaffMember = {
          ...existingMember,
          empresaId: currentEmpresaId,
          name: params.name.trim(),
          role: params.role,
          perfil: nextPerfil,
          phone: params.phone.trim(),
          email: params.email.trim() || existingMember.email,
          username: cleanUser,
          passwordHash: updatedPasswordHash,
          mustChangePassword:
            !isFirebaseConfigured && params.newPassword
              ? true
              : existingMember.mustChangePassword,
          accessEnabled: params.accessEnabled,
          paymentNote: params.paymentNote.trim(),
          defaultCommissionPercent: params.defaultCommissionPercent,
        };
        setState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) => (s.id === params.id ? updatedMember : s)),
        }));
        await saveUsuarioToFirestore(
          staffToUsuarioDoc(updatedMember, currentEmpresaId),
          updatedMember.id
        );
      }
      showToast(`Dados de ${params.name} atualizados!`);
      return { ok: true };
    },
    [
      mustChangePassword,
      isAdmin,
      currentEmpresaId,
      state.adminProfile.username,
      state.staff,
      planCapabilities,
      activeUsersCount,
      currentPlanTier,
      showToast,
    ]
  );

  const deleteStaffMember = useCallback(
    (staffId: string) => {
      if (mustChangePassword || !isAdmin) return;
      const target = state.staff.find((s) => s.id === staffId);
      setState((prev) => ({
        ...prev,
        staff: prev.staff.filter((s) => s.id !== staffId),
      }));
      void deleteUsuarioFromFirestore(staffId);
      if (target) {
        showToast(`${target.name} removido da equipe.`, 'info');
      }
    },
    [mustChangePassword, isAdmin, state.staff, showToast]
  );

  const toggleStaffStatus = useCallback(
    (staffId: string) => {
      if (mustChangePassword || !isAdmin) return;
      const target = state.staff.find((s) => s.id === staffId);
      if (target) {
        const updated: StaffMember = {
          ...target,
          empresaId: currentEmpresaId,
          status: target.status === 'Ativo' ? 'Folga' : 'Ativo',
        };
        setState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) => (s.id === staffId ? updated : s)),
        }));
        void saveUsuarioToFirestore(
          staffToUsuarioDoc(updated, currentEmpresaId),
          updated.id
        );
      }
      showToast('Escala do funcionário atualizada.', 'info');
    },
    [mustChangePassword, isAdmin, currentEmpresaId, state.staff, showToast]
  );

  const toggleStaffAccess = useCallback(
    (staffId: string) => {
      if (mustChangePassword || !isAdmin) return;
      const target = state.staff.find((s) => s.id === staffId);
      if (target) {
        const nextAccess = !target.accessEnabled;
        if (
          nextAccess &&
          planCapabilities.maxActiveUsers !== null &&
          activeUsersCount >= planCapabilities.maxActiveUsers
        ) {
          showToast(
            `Limite de ${planCapabilities.maxActiveUsers} usuários ativos atingido no plano ${TIER_CATALOG[currentPlanTier].title}. Faça upgrade para liberar mais acessos.`,
            'warning'
          );
          return;
        }
        const updated: StaffMember = {
          ...target,
          empresaId: currentEmpresaId,
          accessEnabled: nextAccess,
        };
        setState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) => (s.id === staffId ? updated : s)),
        }));
        void saveUsuarioToFirestore(
          staffToUsuarioDoc(updated, currentEmpresaId),
          updated.id
        );
      }
      showToast('Acesso ao sistema atualizado.', 'info');
    },
    [
      mustChangePassword,
      isAdmin,
      currentEmpresaId,
      state.staff,
      planCapabilities,
      activeUsersCount,
      currentPlanTier,
      showToast,
    ]
  );

  const resetStaffPassword = useCallback(
    async (
      staffId: string,
      newPassword?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (mustChangePassword || !isAdmin) {
        return {
          ok: false,
          error: 'Apenas o administrador pode redefinir senhas.',
        };
      }
      const target = state.staff.find(
        (s) =>
          s.id === staffId &&
          (!s.empresaId || s.empresaId === currentEmpresaId)
      );
      if (!target) {
        return { ok: false, error: 'Funcionário não encontrado.' };
      }

      if (isFirebaseConfigured) {
        try {
          await setStaffMustChangePasswordInFirestore(target.id);
          setState((prev) => ({
            ...prev,
            staff: prev.staff.map((s) =>
              s.id === staffId ? { ...s, mustChangePassword: true } : s
            ),
          }));
          showToast(
            `Troca obrigatória de senha ativada para ${target.name}! Será exigida no próximo login.`
          );
          return { ok: true };
        } catch {
          return {
            ok: false,
            error: 'Não foi possível exigir a troca de senha na nuvem.',
          };
        }
      }

      const cleanNewPass = newPassword || '';
      if (cleanNewPass.trim().length < 6) {
        return {
          ok: false,
          error: 'A nova senha provisória deve ter pelo menos 6 caracteres.',
        };
      }

      const secureHash = await hashPasswordSecure(cleanNewPass);
      const updated: StaffMember = {
        ...target,
        empresaId: currentEmpresaId,
        passwordHash: secureHash,
        mustChangePassword: true,
      };
      setState((prev) => ({
        ...prev,
        staff: prev.staff.map((s) => (s.id === staffId ? updated : s)),
      }));
      showToast(
        `Senha provisória de ${target.name} redefinida! Troca obrigatória ativada para o próximo acesso.`
      );
      return { ok: true };
    },
    [mustChangePassword, isAdmin, currentEmpresaId, state.staff, showToast]
  );

  const addServiceCatalogItem = useCallback(
    (name: string, defaultPrice: number) => {
      if (mustChangePassword || !isAdmin) return;
      const cleanName = name.trim();
      if (!cleanName) return;
      const priceVal = Math.max(0, defaultPrice);
      const newSvc = {
        id: `svc-${Date.now()}`,
        name: cleanName,
        defaultPrice: priceVal,
        active: true,
      };
      const nextCatalog = [...state.serviceCatalog, newSvc];
      setState((prev) => ({
        ...prev,
        serviceCatalog: nextCatalog,
      }));
      void saveEmpresaConfigToFirestore(
        currentEmpresaId,
        state.shopSettings,
        nextCatalog,
        state.paymentFees
      );
      showToast(`Serviço "${cleanName}" adicionado à tabela!`);
    },
    [
      mustChangePassword,
      isAdmin,
      currentEmpresaId,
      state.serviceCatalog,
      state.shopSettings,
      state.paymentFees,
      showToast,
    ]
  );

  const updateServiceCatalogItem = useCallback(
    (id: string, name: string, defaultPrice: number) => {
      if (mustChangePassword || !isAdmin) return;
      const cleanName = name.trim();
      if (!cleanName) return;
      const nextCatalog = state.serviceCatalog.map((s) =>
        s.id === id
          ? { ...s, name: cleanName, defaultPrice: Math.max(0, defaultPrice) }
          : s
      );
      setState((prev) => ({
        ...prev,
        serviceCatalog: nextCatalog,
      }));
      void saveEmpresaConfigToFirestore(
        currentEmpresaId,
        state.shopSettings,
        nextCatalog,
        state.paymentFees
      );
      showToast(`Serviço "${cleanName}" atualizado!`);
    },
    [
      mustChangePassword,
      isAdmin,
      currentEmpresaId,
      state.serviceCatalog,
      state.shopSettings,
      state.paymentFees,
      showToast,
    ]
  );

  const toggleServiceCatalogItem = useCallback(
    (id: string) => {
      if (mustChangePassword || !isAdmin) return;
      const nextCatalog = state.serviceCatalog.map((s) =>
        s.id === id ? { ...s, active: !s.active } : s
      );
      setState((prev) => ({
        ...prev,
        serviceCatalog: nextCatalog,
      }));
      void saveEmpresaConfigToFirestore(
        currentEmpresaId,
        state.shopSettings,
        nextCatalog,
        state.paymentFees
      );
      showToast('Status do serviço atualizado.', 'info');
    },
    [
      mustChangePassword,
      isAdmin,
      currentEmpresaId,
      state.serviceCatalog,
      state.shopSettings,
      state.paymentFees,
      showToast,
    ]
  );

  const updatePaymentFees = useCallback(
    (fees: PaymentFeesConfig) => {
      if (mustChangePassword || !isAdmin) return;
      if (!isPro) {
        showToast('Recurso exclusivo do Plano Completo.', 'warning');
        return;
      }
      setState((prev) => ({
        ...prev,
        paymentFees: fees,
      }));
      void saveEmpresaConfigToFirestore(
        currentEmpresaId,
        state.shopSettings,
        state.serviceCatalog,
        fees
      );
      showToast('Taxas e meios de pagamento atualizados!');
    },
    [
      mustChangePassword,
      isAdmin,
      isPro,
      currentEmpresaId,
      state.shopSettings,
      state.serviceCatalog,
      showToast,
    ]
  );

  const sendStaffMessage = useCallback(
    (recipientId: string, text: string) => {
      if (
        mustChangePassword ||
        !isAdmin ||
        !currentEmpresaId ||
        currentEmpresaId === SEED_PLATFORM_EMPRESA_ID
      )
        return;
      const clean = text.trim();
      if (!recipientId || !clean) {
        showToast('Selecione o funcionário e escreva uma mensagem.', 'warning');
        return;
      }
      const recipient = state.staff.find(
        (s) => s.id === recipientId && (!s.empresaId || s.empresaId === currentEmpresaId)
      );
      if (!recipient) {
        showToast('Funcionário não pertence a esta empresa.', 'warning');
        return;
      }
      const newMsg: StaffMessage = {
        id: `msg-${Date.now()}`,
        empresaId: currentEmpresaId,
        recipientId,
        senderName: currentUser?.name || state.adminProfile.name,
        text: clean,
        createdAt: new Date().toISOString(),
        lida: false,
      };
      setState((prev) => ({
        ...prev,
        staffMessages: [newMsg, ...(prev.staffMessages || [])],
      }));
      void saveMensagemToFirestore(newMsg, currentEmpresaId);
      showToast(
        `Mensagem enviada para ${recipient.name.split(' ')[0] || 'funcionário'}!`
      );
    },
    [
      mustChangePassword,
      isAdmin,
      currentEmpresaId,
      state.staff,
      state.adminProfile.name,
      currentUser?.name,
      showToast,
    ]
  );

  const markStaffMessageRead = useCallback(
    (messageId: string) => {
      if (
        mustChangePassword ||
        !currentEmpresaId ||
        currentEmpresaId === SEED_PLATFORM_EMPRESA_ID
      )
        return;
      const now = new Date().toISOString();
      const target = (state.staffMessages || []).find(
        (m) => m.id === messageId && (!m.empresaId || m.empresaId === currentEmpresaId)
      );
      if (!target) return;
      setState((prev) => ({
        ...prev,
        staffMessages: (prev.staffMessages || []).map((m) =>
          m.id === messageId ? { ...m, readAt: now, lida: true } : m
        ),
      }));
      void markMensagemReadInFirestore(target, now, currentEmpresaId);
      showToast('Recado marcado como lido!', 'info');
    },
    [mustChangePassword, currentEmpresaId, state.staffMessages, showToast]
  );

  const resetDemoData = useCallback(() => {
    if (mustChangePassword || !isAdmin || currentEmpresaId !== SEED_EMPRESA_A_ID)
      return;
    const fresh = createInitialSeedState();
    const prevSnapshot = state;
    setState(fresh);
    void resetFirestoreToDemoData(prevSnapshot, authUser, currentEmpresaId);
    showToast('Dados de demonstração restaurados na nuvem!', 'info');
  }, [
    mustChangePassword,
    isAdmin,
    state,
    authUser,
    currentEmpresaId,
    showToast,
  ]);

  return (
    <LavaFacilContext.Provider
      value={{
        state,
        empresas,
        whatsappLeads,
        platformUsuarios,
        platformAnnouncement,
        superAdminCompany,
        activeEmpresa,
        currentPlan,
        currentPlanTier,
        currentBillingCycle,
        planCapabilities,
        trialInfo,
        activeUsersCount,
        isPro,
        justRegisteredEmpresa,
        mustChangePassword,
        hasSessionInitialPassword,
        hasPasswordAuthProvider,
        cloudStatus,
        isInitialLoading,
        firebaseConfigured: isFirebaseConfigured,
        session,
        currentUser,
        isAdmin,
        isCaixa,
        isRecepcionista,
        isFuncionarioOperacional,
        isSuperAdmin,
        roleCapabilities,
        activeTab,
        setActiveTab,
        theme,
        toggleTheme,
        toast,
        showToast,
        dismissToast,
        login,
        loginWithGoogle,
        verifyPendingSuperAdminEmail,
        resendVerificationEmail,
        requestPasswordReset,
        completeMandatoryPasswordChange,
        registerEmpresa,
        createEmpresaBySuperAdmin,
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
        createWhatsAppLead,
        updateWhatsAppLeadStatus,
        deleteWhatsAppLead,
        logout,
        updateOwnProfile,
        changeOwnPassword,
        updateShopSettings,
        findByPlate,
        updateCustomerVehicleBasicData,
        registerAndStartWash,
        startWashForExistingVehicle,
        advanceOrderStatus,
        assignOrderStaff,
        addOrderServices,
        cancelOrder,
        markStaffCommissionsPaid,
        authorizeAdminDiscount,
        completeOrderAndPay,
        refundOrder,
        addExpense,
        adjustInventory,
        addInventoryItem,
        addStaffMember,
        updateStaffMember,
        deleteStaffMember,
        toggleStaffStatus,
        toggleStaffAccess,
        resetStaffPassword,
        addServiceCatalogItem,
        updateServiceCatalogItem,
        toggleServiceCatalogItem,
        updatePaymentFees,
        sendStaffMessage,
        markStaffMessageRead,
        resetDemoData,
      }}
    >
      {children}
    </LavaFacilContext.Provider>
  );
}

export function useLavaFacil() {
  const ctx = useContext(LavaFacilContext);
  if (!ctx) {
    throw new Error('useLavaFacil must be used within LavaFacilProvider');
  }
  return ctx;
}
