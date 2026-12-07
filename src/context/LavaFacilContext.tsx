import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  User,
} from 'firebase/auth';
import {
  AdminProfile,
  AppTab,
  AuthSession,
  AuthenticatedUser,
  Customer,
  InventoryItem,
  InventoryUnit,
  LavaFacilState,
  PaymentFeesConfig,
  PaymentMethod,
  ServiceType,
  ShopSettings,
  StaffMember,
  StaffMessage,
  StaffRole,
  Transaction,
  TransactionCategory,
  Vehicle,
  WashOrder,
  WashStatus,
} from '../types/lavafacil';
import { createInitialSeedState } from '../data/seedData';
import {
  DEFAULT_PAYMENT_FEES,
  formatPlateDisplay,
  normalizePlate,
} from '../data/fipeCatalog';
import { hashPassword, normalizeUsername, verifyPassword } from '../utils/auth';
import {
  auth,
  createAuthUserOnSecondaryApp,
  isFirebaseConfigured,
  testConnection,
  translateFirebaseAuthError,
  usernameToFirebaseEmail,
} from '../lib/firebase';
import {
  adminToUsuarioDoc,
  deleteUsuarioFromFirestore,
  fetchUsuarioDocByUid,
  inicializarDadosPadrao,
  markMensagemReadInFirestore,
  resetFirestoreToDemoData,
  saveAtendimentoToFirestore,
  saveClienteVeiculoToFirestore,
  saveEmpresaConfigToFirestore,
  saveInventoryItemToFirestore,
  saveMensagemToFirestore,
  saveTransactionToFirestore,
  saveUsuarioToFirestore,
  staffToUsuarioDoc,
  subscribeToLavaFacilCollections,
  UsuarioPerfilDoc,
} from '../services/firestoreSync';

export type CloudConnectionStatus = 'connecting' | 'connected' | 'offline';

const STORAGE_KEY = 'lavafacil_state_v1';
const SESSION_KEY = 'lavafacil_session_v1';
const THEME_KEY = 'lavafacil_theme_v1';
const VIEW_KEY = 'lavafacil_view_v1';

export type ThemeMode = 'light' | 'dark';
export type DesktopViewMode = 'phone' | 'wide';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning';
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
}

interface CompleteOrderPayload {
  orderId: string;
  paymentMethod: PaymentMethod;
  receivedAmount?: number;
  feePercent?: number;
  feeAmount?: number;
  netAmount?: number;
  installments?: number;
  staffId?: string;
}

interface LavaFacilContextValue {
  state: LavaFacilState;
  cloudStatus: CloudConnectionStatus;
  isInitialLoading: boolean;
  firebaseConfigured: boolean;
  session: AuthSession | null;
  currentUser: AuthenticatedUser | null;
  isAdmin: boolean;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  desktopView: DesktopViewMode;
  toggleDesktopView: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
  login: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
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
  registerAndStartWash: (payload: RegisterAndWashPayload) => WashOrder;
  startWashForExistingVehicle: (params: {
    vehicleId: string;
    serviceType: ServiceType;
    price: number;
    staffId?: string;
    commissionPercent: number;
    notes?: string;
  }) => WashOrder | null;
  advanceOrderStatus: (orderId: string, nextStatus: WashStatus) => void;
  assignOrderStaff: (orderId: string, staffId: string, commissionPercent: number) => void;
  markStaffCommissionsPaid: (staffId: string, orderIds: string[]) => void;
  completeOrderAndPay: (payload: CompleteOrderPayload) => {
    order: WashOrder | null;
    commissionAmount: number;
  };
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
  resetStaffPassword: (staffId: string, newPassword: string) => void;
  addServiceCatalogItem: (name: string, defaultPrice: number) => void;
  updateServiceCatalogItem: (id: string, name: string, defaultPrice: number) => void;
  toggleServiceCatalogItem: (id: string) => void;
  updatePaymentFees: (fees: PaymentFeesConfig) => void;
  sendStaffMessage: (recipientId: string, text: string) => void;
  markStaffMessageRead: (messageId: string) => void;
  resetDemoData: () => void;
}

const LavaFacilContext = createContext<LavaFacilContextValue | null>(null);

function loadInitialState(): LavaFacilState {
  const seed = createInitialSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LavaFacilState>;
      if (
        parsed &&
        Array.isArray(parsed.customers) &&
        Array.isArray(parsed.vehicles) &&
        Array.isArray(parsed.orders) &&
        Array.isArray(parsed.transactions) &&
        Array.isArray(parsed.inventory) &&
        Array.isArray(parsed.staff)
      ) {
        // Migrate older state smoothly if adminProfile/shopSettings/staff credentials were absent
        const defaultHash = hashPassword('123456');
        const migratedStaff: StaffMember[] = parsed.staff.map((m, idx) => ({
          ...m,
          email:
            m.email ||
            `${normalizeUsername(m.name.split(' ')[0] || `func${idx + 1}`)}@lavafacil.app`,
          username:
            m.username ||
            normalizeUsername(m.name.split(' ')[0] || `func${idx + 1}`),
          passwordHash: m.passwordHash || defaultHash,
          accessEnabled:
            typeof m.accessEnabled === 'boolean' ? m.accessEnabled : true,
        }));

        return {
          shopSettings: {
            ...seed.shopSettings,
            ...(parsed.shopSettings || {}),
          },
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
          adminProfile: parsed.adminProfile || seed.adminProfile,
          serviceCatalog:
            Array.isArray(parsed.serviceCatalog) && parsed.serviceCatalog.length > 0
              ? parsed.serviceCatalog
              : seed.serviceCatalog,
          customers: parsed.customers,
          vehicles: parsed.vehicles,
          orders: parsed.orders,
          transactions: parsed.transactions,
          inventory: parsed.inventory,
          staff: migratedStaff,
          staffMessages: Array.isArray(parsed.staffMessages)
            ? parsed.staffMessages
            : seed.staffMessages,
        };
      }
    }
  } catch {
    // Fallback to initial seed data
  }
  return seed;
}

function loadInitialSession(): AuthSession | null {
  if (isFirebaseConfigured && auth) {
    return null;
  }
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed && parsed.userId && (parsed.role === 'admin' || parsed.role === 'funcionario')) {
        return parsed;
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

export function LavaFacilProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LavaFacilState>(() => loadInitialState());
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
  const [session, setSession] = useState<AuthSession | null>(() =>
    loadInitialSession()
  );
  const [activeTab, setActiveTabState] = useState<AppTab>('inicio');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [desktopView, setDesktopView] = useState<DesktopViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      return saved === 'wide' ? 'wide' : 'phone';
    } catch {
      return 'phone';
    }
  });
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = `toast-${Date.now()}`;
      setToast({ id, text, tone });
    },
    []
  );

  // Firebase Auth state + real-time Cloud Firestore listeners
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setCloudStatus('offline');
      setIsInitialLoading(false);
      return;
    }

    const currentAuth = auth;
    let cancelled = false;
    let unsubscribeFirestore = () => {};

    const handleOnline = () => {
      setCloudStatus((prev) => (prev === 'offline' ? 'connecting' : prev));
      void testConnection().then((ok) => {
        if (!cancelled) setCloudStatus(ok ? 'connected' : 'offline');
      });
    };
    const handleOffline = () => {
      if (!cancelled) setCloudStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribeAuth = onAuthStateChanged(currentAuth, async (fbUser) => {
      unsubscribeFirestore();
      unsubscribeFirestore = () => {};

      if (cancelled) return;
      setAuthUser(fbUser);

      if (!fbUser) {
        setAuthUsuarioDoc(null);
        setSession(null);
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

        await inicializarDadosPadrao(fbUser);
        const perfilDoc = await fetchUsuarioDocByUid(fbUser.uid);

        if (cancelled) return;

        if (!perfilDoc) {
          setAuthUsuarioDoc(null);
          setSession(null);
          setIsInitialLoading(false);
          return;
        }

        if (!perfilDoc.ativo) {
          await signOut(currentAuth);
          if (!cancelled) {
            setAuthUsuarioDoc(null);
            setSession(null);
            setIsInitialLoading(false);
            showToast(
              'Seu acesso está bloqueado no momento. Fale com o administrador.',
              'warning'
            );
          }
          return;
        }

        setAuthUsuarioDoc(perfilDoc);
        setSession({ userId: fbUser.uid, role: perfilDoc.perfil });

        unsubscribeFirestore = subscribeToLavaFacilCollections(
          {
            onPatchState: (updater) => {
              if (!cancelled) {
                setState(updater);
              }
            },
            onInitialReady: () => {
              if (!cancelled) {
                setIsInitialLoading(false);
              }
            },
            onSyncStatus: (connected) => {
              if (!cancelled) {
                setCloudStatus(
                  connected && navigator.onLine ? 'connected' : 'offline'
                );
              }
            },
          },
          {
            uid: fbUser.uid,
            isAdmin: perfilDoc.perfil === 'admin',
          }
        );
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
      unsubscribeAuth();
      unsubscribeFirestore();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast]);

  const currentUser: AuthenticatedUser | null = useMemo(() => {
    if (!session) return null;
    if (session.role === 'admin') {
      if (session.userId === state.adminProfile.id) {
        return {
          id: state.adminProfile.id,
          name: state.adminProfile.name,
          username: state.adminProfile.username,
          email: state.adminProfile.email,
          phone: state.adminProfile.phone,
          role: 'admin',
        };
      }
      if (authUsuarioDoc && authUsuarioDoc.id === session.userId) {
        return {
          id: authUsuarioDoc.id,
          name: authUsuarioDoc.nome,
          username: authUsuarioDoc.usuario,
          email: authUsuarioDoc.email,
          phone: authUsuarioDoc.telefone,
          role: 'admin',
        };
      }
    }
    if (session.role === 'funcionario') {
      const staffMatch = state.staff.find((s) => s.id === session.userId);
      if (staffMatch) {
        if (!staffMatch.accessEnabled) return null;
        return {
          id: staffMatch.id,
          name: staffMatch.name,
          username: staffMatch.username,
          email: staffMatch.email,
          phone: staffMatch.phone,
          role: 'funcionario',
          staffRoleLabel: staffMatch.role,
        };
      }
      if (
        authUsuarioDoc &&
        authUsuarioDoc.id === session.userId &&
        authUsuarioDoc.ativo
      ) {
        return {
          id: authUsuarioDoc.id,
          name: authUsuarioDoc.nome,
          username: authUsuarioDoc.usuario,
          email: authUsuarioDoc.email,
          phone: authUsuarioDoc.telefone,
          role: 'funcionario',
          staffRoleLabel: (['Lavador', 'Polidor', 'Atendimento / Caixa'].includes(
            authUsuarioDoc.cargo
          )
            ? authUsuarioDoc.cargo
            : 'Lavador') as StaffRole,
        };
      }
    }
    return null;
  }, [session, state.adminProfile, state.staff, authUsuarioDoc]);

  const isAdmin = currentUser?.role === 'admin';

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

  // Ensure non-admins only ever view the Início (Pátio) screen
  useEffect(() => {
    if (currentUser && currentUser.role !== 'admin' && activeTab !== 'inicio') {
      setActiveTabState('inicio');
    }
  }, [currentUser, activeTab]);

  const setActiveTab = useCallback(
    (tab: AppTab) => {
      if (!isAdmin && tab !== 'inicio') {
        setActiveTabState('inicio');
        return;
      }
      setActiveTabState(tab);
    },
    [isAdmin]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  useEffect(() => {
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
    try {
      localStorage.setItem(VIEW_KEY, desktopView);
    } catch {
      // Ignore
    }
  }, [desktopView]);

  const dismissToast = useCallback(() => setToast(null), []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const toggleDesktopView = useCallback(() => {
    setDesktopView((prev) => (prev === 'phone' ? 'wide' : 'phone'));
  }, []);

  const login = useCallback(
    async (
      identifier: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const cleanId = normalizeUsername(identifier);
      if (!cleanId || !password) {
        return { ok: false, error: 'Informe o usuário e a senha.' };
      }

      // Firebase Authentication real (com conversão automática para @lavafacil.app)
      if (isFirebaseConfigured && auth) {
        const authEmail = usernameToFirebaseEmail(identifier);
        if (!authEmail) {
          return { ok: false, error: 'Informe um usuário válido.' };
        }

        try {
          let cred;
          try {
            cred = await signInWithEmailAndPassword(auth, authEmail, password);
          } catch (err) {
            const code =
              typeof err === 'object' && err !== null && 'code' in err
                ? String((err as { code?: string }).code || '')
                : '';
            const isSeedDefaultLogin =
              (authEmail === 'admin@lavafacil.app' && password === '123456') ||
              (authEmail === 'joao@lavafacil.app' && password === '123456');

            if (
              isSeedDefaultLogin &&
              (code === 'auth/user-not-found' ||
                code === 'auth/invalid-credential' ||
                code === 'auth/invalid-login-credentials')
            ) {
              try {
                cred = await createUserWithEmailAndPassword(
                  auth,
                  authEmail,
                  password
                );
              } catch (createErr) {
                const createCode =
                  typeof createErr === 'object' &&
                  createErr !== null &&
                  'code' in createErr
                    ? String((createErr as { code?: string }).code || '')
                    : '';
                if (createCode === 'auth/email-already-in-use') {
                  return { ok: false, error: 'Usuário ou senha incorretos.' };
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

          await inicializarDadosPadrao(cred.user);
          const perfilDoc = await fetchUsuarioDocByUid(cred.user.uid);

          if (!perfilDoc) {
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

          setAuthUsuarioDoc(perfilDoc);
          setSession({ userId: cred.user.uid, role: perfilDoc.perfil });
          setActiveTabState('inicio');
          showToast(`Bem-vindo, ${perfilDoc.nome.split(' ')[0]}!`);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: translateFirebaseAuthError(err) };
        }
      }

      // Fallback offline caso Firebase não esteja configurado
      const adminUser = normalizeUsername(state.adminProfile.username);
      const adminMail = normalizeUsername(state.adminProfile.email);
      if (cleanId === adminUser || cleanId === adminMail) {
        if (!verifyPassword(password, state.adminProfile.passwordHash)) {
          return { ok: false, error: 'Usuário ou senha incorretos.' };
        }
        setSession({ userId: state.adminProfile.id, role: 'admin' });
        setActiveTabState('inicio');
        showToast(`Bem-vindo, ${state.adminProfile.name.split(' ')[0]}!`);
        return { ok: true };
      }

      const staffMatch = state.staff.find(
        (m) =>
          normalizeUsername(m.username) === cleanId ||
          normalizeUsername(m.email) === cleanId
      );

      if (!staffMatch || !verifyPassword(password, staffMatch.passwordHash)) {
        return { ok: false, error: 'Usuário ou senha incorretos.' };
      }

      if (!staffMatch.accessEnabled) {
        return {
          ok: false,
          error:
            'Seu acesso está bloqueado no momento. Fale com o administrador.',
        };
      }

      setSession({ userId: staffMatch.id, role: 'funcionario' });
      setActiveTabState('inicio');
      showToast(`Bem-vindo, ${staffMatch.name.split(' ')[0]}!`);
      return { ok: true };
    },
    [state.adminProfile, state.staff, showToast]
  );

  const logout = useCallback(async () => {
    if (isFirebaseConfigured && auth) {
      await signOut(auth).catch(() => {});
    }
    setAuthUsuarioDoc(null);
    setSession(null);
    setActiveTabState('inicio');
    showToast('Você saiu do sistema.', 'info');
  }, [showToast]);

  const updateOwnProfile = useCallback(
    (params: { name: string; phone: string; email: string }) => {
      if (!currentUser) return;
      if (currentUser.role === 'admin') {
        const updatedAdmin: AdminProfile = {
          ...state.adminProfile,
          id: currentUser.id,
          name: params.name.trim(),
          phone: params.phone.trim(),
          email: params.email.trim(),
        };
        setState((prev) => ({
          ...prev,
          adminProfile: updatedAdmin,
        }));
        void saveUsuarioToFirestore(
          adminToUsuarioDoc(updatedAdmin),
          updatedAdmin.id
        );
      } else {
        const existingMember = state.staff.find((m) => m.id === currentUser.id);
        if (existingMember) {
          const updatedMember: StaffMember = {
            ...existingMember,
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
            staffToUsuarioDoc(updatedMember),
            updatedMember.id
          );
        }
      }
      showToast('Seus dados foram atualizados!');
    },
    [currentUser, state.adminProfile, state.staff, showToast]
  );

  const changeOwnPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) {
        return { ok: false, error: 'Sessão encerrada.' };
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
            usernameToFirebaseEmail(currentUser.username);
          const credential = EmailAuthProvider.credential(
            userEmail,
            currentPassword
          );
          await reauthenticateWithCredential(auth.currentUser, credential);
          await updatePassword(auth.currentUser, newPassword);
          showToast('Senha alterada com sucesso!');
          return { ok: true };
        } catch (err) {
          return { ok: false, error: translateFirebaseAuthError(err) };
        }
      }

      if (currentUser.role === 'admin') {
        if (!verifyPassword(currentPassword, state.adminProfile.passwordHash)) {
          return { ok: false, error: 'A senha atual está incorreta.' };
        }
        const updatedAdmin: AdminProfile = {
          ...state.adminProfile,
          passwordHash: hashPassword(newPassword),
        };
        setState((prev) => ({
          ...prev,
          adminProfile: updatedAdmin,
        }));
        showToast('Senha alterada com sucesso!');
        return { ok: true };
      }

      const member = state.staff.find((m) => m.id === currentUser.id);
      if (!member || !verifyPassword(currentPassword, member.passwordHash)) {
        return { ok: false, error: 'A senha atual está incorreta.' };
      }

      const updatedMember: StaffMember = {
        ...member,
        passwordHash: hashPassword(newPassword),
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
    [currentUser, state.adminProfile, state.staff, showToast]
  );

  const updateShopSettings = useCallback(
    (settings: ShopSettings) => {
      if (!isAdmin) return;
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
      };
      setState((prev) => ({
        ...prev,
        shopSettings: nextShop,
      }));
      void saveEmpresaConfigToFirestore(
        nextShop,
        state.serviceCatalog,
        state.paymentFees
      );
      showToast('Dados salvos com sucesso!');
    },
    [isAdmin, state.serviceCatalog, state.paymentFees, showToast]
  );

  const findByPlate = useCallback(
    (plateQuery: string) => {
      const norm = normalizePlate(plateQuery);
      if (norm.length < 3) return null;
      const vehicle = state.vehicles.find((v) => v.plate === norm);
      if (!vehicle) return null;
      const customer = state.customers.find((c) => c.id === vehicle.customerId);
      const orders = state.orders
        .filter((o) => o.vehicleId === vehicle.id || o.plate === vehicle.plate)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      return { vehicle, customer, orders };
    },
    [state.vehicles, state.customers, state.orders]
  );

  const registerAndStartWash = useCallback(
    (payload: RegisterAndWashPayload): WashOrder => {
      const now = new Date().toISOString();
      const plateClean = normalizePlate(payload.vehicle.plate);
      const customerId = `cli-${Date.now()}`;
      const vehicleId = `veh-${Date.now() + 1}`;
      const orderId = `ord-${Date.now() + 2}`;

      const newCustomer: Customer = {
        id: customerId,
        name: payload.customer.name.trim(),
        phone: payload.customer.phone.trim(),
        cpf: payload.customer.cpf.trim(),
        email: payload.customer.email.trim(),
        createdAt: now,
      };

      const newVehicle: Vehicle = {
        id: vehicleId,
        plate: plateClean,
        customerId,
        model: payload.vehicle.model.trim(),
        color: payload.vehicle.color.trim(),
        fipeValue: payload.vehicle.fipeValue,
        fipeCode: payload.vehicle.fipeCode,
        fipeReference: payload.vehicle.fipeReference || 'Dezembro / 2026',
      };

      const newOrder: WashOrder = {
        id: orderId,
        plate: plateClean,
        vehicleId,
        customerId,
        serviceType: payload.service.serviceType,
        price: payload.service.price,
        status: 'Aguardando',
        staffId: payload.service.staffId || undefined,
        commissionPercent: payload.service.commissionPercent,
        commissionPaid: false,
        notes: payload.service.notes?.trim() || undefined,
        createdAt: now,
        statusChangedAt: now,
        createdByName: currentUser?.name,
      };

      setState((prev) => ({
        ...prev,
        customers: [newCustomer, ...prev.customers],
        vehicles: [newVehicle, ...prev.vehicles],
        orders: [newOrder, ...prev.orders],
      }));
      void saveClienteVeiculoToFirestore(newVehicle, newCustomer);
      void saveAtendimentoToFirestore(newOrder);

      showToast(
        `${formatPlateDisplay(plateClean)} cadastrado e na fila (${payload.service.serviceType})!`
      );
      return newOrder;
    },
    [currentUser?.name, showToast]
  );

  const startWashForExistingVehicle = useCallback(
    (params: {
      vehicleId: string;
      serviceType: ServiceType;
      price: number;
      staffId?: string;
      commissionPercent: number;
      notes?: string;
    }): WashOrder | null => {
      const vehicle = state.vehicles.find((v) => v.id === params.vehicleId);
      if (!vehicle) return null;

      const now = new Date().toISOString();
      const newOrder: WashOrder = {
        id: `ord-${Date.now()}`,
        plate: vehicle.plate,
        vehicleId: vehicle.id,
        customerId: vehicle.customerId,
        serviceType: params.serviceType,
        price: params.price,
        status: 'Aguardando',
        staffId: params.staffId || undefined,
        commissionPercent: params.commissionPercent,
        commissionPaid: false,
        notes: params.notes?.trim() || undefined,
        createdAt: now,
        statusChangedAt: now,
        createdByName: currentUser?.name,
      };

      setState((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders],
      }));
      void saveAtendimentoToFirestore(newOrder);

      showToast(
        `Novo serviço iniciado para ${formatPlateDisplay(vehicle.plate)}!`
      );
      return newOrder;
    },
    [currentUser?.name, state.vehicles, showToast]
  );

  const advanceOrderStatus = useCallback(
    (orderId: string, nextStatus: WashStatus) => {
      const now = new Date().toISOString();
      const target = state.orders.find((o) => o.id === orderId);
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, status: nextStatus, statusChangedAt: now } : o
        ),
      }));
      if (target) {
        void saveAtendimentoToFirestore({
          ...target,
          status: nextStatus,
          statusChangedAt: now,
        });
      }
      const labels: Record<WashStatus, string> = {
        Aguardando: 'movido para Aguardando',
        Lavando: 'em lavagem no box',
        Pronto: 'pronto para retirada',
        Concluído: 'concluído',
      };
      showToast(`Veículo ${labels[nextStatus]}!`, 'info');
    },
    [state.orders, showToast]
  );

  const assignOrderStaff = useCallback(
    (orderId: string, staffId: string, commissionPercent: number) => {
      const target = state.orders.find((o) => o.id === orderId);
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? { ...o, staffId: staffId || undefined, commissionPercent }
            : o
        ),
      }));
      if (target) {
        void saveAtendimentoToFirestore({
          ...target,
          staffId: staffId || undefined,
          commissionPercent,
        });
      }
      showToast('Responsável atualizado no serviço.', 'info');
    },
    [state.orders, showToast]
  );

  const completeOrderAndPay = useCallback(
    (
      payload: CompleteOrderPayload
    ): { order: WashOrder | null; commissionAmount: number } => {
      if (!isAdmin) return { order: null, commissionAmount: 0 };
      const target = state.orders.find((o) => o.id === payload.orderId);
      if (!target) return { order: null, commissionAmount: 0 };

      const vehicle = state.vehicles.find((v) => v.id === target.vehicleId);
      const resolvedStaffId = payload.staffId !== undefined ? payload.staffId : target.staffId;
      const staffMember = resolvedStaffId
        ? state.staff.find((s) => s.id === resolvedStaffId)
        : undefined;
      const now = new Date().toISOString();
      const plateFormatted = formatPlateDisplay(target.plate);
      const finalPrice =
        payload.receivedAmount !== undefined
          ? Math.max(0, payload.receivedAmount)
          : target.price;
      const feePercent = Math.max(0, payload.feePercent ?? 0);
      const feeAmount =
        payload.feeAmount !== undefined
          ? Math.max(0, Math.round(payload.feeAmount * 100) / 100)
          : Math.round(finalPrice * (feePercent / 100) * 100) / 100;
      const netAmount =
        payload.netAmount !== undefined
          ? Math.max(0, Math.round(payload.netAmount * 100) / 100)
          : Math.max(0, Math.round((finalPrice - feeAmount) * 100) / 100);
      const installments = Math.max(1, Math.min(12, payload.installments ?? 1));

      const staffCommissionPct = staffMember?.defaultCommissionPercent ?? 0;
      const commissionAmount =
        staffMember && staffCommissionPct > 0
          ? Math.round(finalPrice * (staffCommissionPct / 100) * 100) / 100
          : 0;

      const updatedOrder: WashOrder = {
        ...target,
        price: finalPrice,
        grossAmount: finalPrice,
        cardFeePercent: feePercent,
        cardFeeAmount: feeAmount,
        netAmount,
        installments,
        status: 'Concluído',
        paymentMethod: payload.paymentMethod,
        staffId: resolvedStaffId || undefined,
        commissionPercent: staffCommissionPct,
        commissionPaid: commissionAmount > 0,
        commissionSettled: false,
        statusChangedAt: now,
        completedAt: now,
        completedByName: currentUser?.name,
      };

      const incomeTrx: Transaction = {
        id: `trx-${Date.now()}`,
        type: 'entrada',
        category: 'Lavagem',
        description: `${target.serviceType} · ${vehicle?.model.split(' ').slice(0, 2).join(' ') || 'Veículo'} (${plateFormatted})`,
        amount: netAmount,
        grossAmount: finalPrice,
        feePercent,
        feeAmount,
        netAmount,
        installments,
        paymentMethod: payload.paymentMethod,
        date: now,
        orderId: target.id,
        createdByName: target.createdByName,
        createdAtRef: target.createdAt,
        completedByName: currentUser?.name,
      };

      const newTransactions: Transaction[] = [incomeTrx];

      if (commissionAmount > 0 && staffMember) {
        newTransactions.push({
          id: `trx-${Date.now() + 1}`,
          type: 'saida',
          category: 'Comissão / Equipe',
          description: `Comissão - ${staffMember.name} (${plateFormatted})`,
          amount: commissionAmount,
          paymentMethod: 'Dinheiro',
          date: now,
          orderId: target.id,
        });
      }

      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === target.id ? updatedOrder : o
        ),
        transactions: [...newTransactions, ...prev.transactions],
      }));
      void saveAtendimentoToFirestore(updatedOrder);
      for (const trx of newTransactions) {
        void saveTransactionToFirestore(trx);
      }

      showToast(`Recebimento registrado (${payload.paymentMethod})!`);
      return { order: updatedOrder, commissionAmount };
    },
    [currentUser?.name, isAdmin, state.orders, state.vehicles, state.staff, showToast]
  );

  const markStaffCommissionsPaid = useCallback(
    (staffId: string, orderIds: string[]) => {
      if (!isAdmin || orderIds.length === 0) return;
      const member = state.staff.find((s) => s.id === staffId);
      const updatedOrders = state.orders.filter((o) => orderIds.includes(o.id));
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          orderIds.includes(o.id) ? { ...o, commissionSettled: true } : o
        ),
      }));
      for (const ord of updatedOrders) {
        void saveAtendimentoToFirestore({ ...ord, commissionSettled: true });
      }
      showToast(
        member
          ? `Comissão de ${member.name.split(' ')[0]} marcada como paga!`
          : 'Comissão marcada como paga!'
      );
    },
    [isAdmin, state.staff, state.orders, showToast]
  );

  const addExpense = useCallback(
    (params: {
      category: TransactionCategory;
      description: string;
      amount: number;
      paymentMethod: PaymentMethod;
    }) => {
      if (!isAdmin) return;
      const trx: Transaction = {
        id: `trx-${Date.now()}`,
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
      void saveTransactionToFirestore(trx);
      showToast('Gasto lançado no financeiro.');
    },
    [isAdmin, showToast]
  );

  const adjustInventory = useCallback(
    (
      itemId: string,
      delta: number,
      restockCost?: number,
      paymentMethod: PaymentMethod = 'Pix'
    ) => {
      if (!isAdmin) return;
      const item = state.inventory.find((i) => i.id === itemId);
      if (!item) return;

      const nextQty = Math.max(0, item.quantity + delta);
      const now = new Date().toISOString();

      const extraTransactions: Transaction[] = [];
      if (isAdmin && delta > 0 && restockCost && restockCost > 0) {
        extraTransactions.push({
          id: `trx-${Date.now()}`,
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
      void saveInventoryItemToFirestore(updatedItem);
      for (const trx of extraTransactions) {
        void saveTransactionToFirestore(trx);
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
    [isAdmin, state.inventory, showToast]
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
      if (!isAdmin) return;
      const now = new Date().toISOString();
      const newItem: InventoryItem = {
        id: `inv-${Date.now()}`,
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
      void saveInventoryItemToFirestore(newItem);
      for (const trx of extraTransactions) {
        void saveTransactionToFirestore(trx);
      }
      showToast(`Produto "${newItem.name}" adicionado ao estoque!`);
    },
    [isAdmin, showToast]
  );

  const addStaffMember = useCallback(
    async (params: {
      name: string;
      role: StaffRole;
      phone: string;
      email: string;
      username: string;
      password: string;
      accessEnabled: boolean;
      paymentNote: string;
      defaultCommissionPercent: number;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!isAdmin) {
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

      const member: StaffMember = {
        id: newUid,
        name: params.name.trim(),
        role: params.role,
        phone: params.phone.trim(),
        email: params.email.trim() || authEmail,
        username: cleanUser,
        passwordHash: isFirebaseConfigured ? '' : hashPassword(params.password),
        accessEnabled: params.accessEnabled,
        status: 'Ativo',
        paymentNote: params.paymentNote.trim(),
        defaultCommissionPercent: params.defaultCommissionPercent,
      };
      setState((prev) => ({
        ...prev,
        staff: [member, ...prev.staff],
      }));
      await saveUsuarioToFirestore(staffToUsuarioDoc(member), member.id);
      showToast(`${member.name} adicionado à equipe!`);
      return { ok: true };
    },
    [isAdmin, state.adminProfile.username, state.staff, showToast]
  );

  const updateStaffMember = useCallback(
    async (params: {
      id: string;
      name: string;
      role: StaffRole;
      phone: string;
      email: string;
      username: string;
      newPassword?: string;
      accessEnabled: boolean;
      paymentNote: string;
      defaultCommissionPercent: number;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!isAdmin) return { ok: false, error: 'Ação restrita ao administrador.' };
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
        const updatedMember: StaffMember = {
          ...existingMember,
          name: params.name.trim(),
          role: params.role,
          phone: params.phone.trim(),
          email: params.email.trim() || existingMember.email,
          username: cleanUser,
          passwordHash:
            !isFirebaseConfigured && params.newPassword
              ? hashPassword(params.newPassword)
              : existingMember.passwordHash,
          accessEnabled: params.accessEnabled,
          paymentNote: params.paymentNote.trim(),
          defaultCommissionPercent: params.defaultCommissionPercent,
        };
        setState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) => (s.id === params.id ? updatedMember : s)),
        }));
        await saveUsuarioToFirestore(
          staffToUsuarioDoc(updatedMember),
          updatedMember.id
        );
      }
      showToast(`Dados de ${params.name} atualizados!`);
      return { ok: true };
    },
    [isAdmin, state.adminProfile.username, state.staff, showToast]
  );

  const deleteStaffMember = useCallback(
    (staffId: string) => {
      if (!isAdmin) return;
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
    [isAdmin, state.staff, showToast]
  );

  const toggleStaffStatus = useCallback(
    (staffId: string) => {
      if (!isAdmin) return;
      const target = state.staff.find((s) => s.id === staffId);
      if (target) {
        const updated: StaffMember = {
          ...target,
          status: target.status === 'Ativo' ? 'Folga' : 'Ativo',
        };
        setState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) => (s.id === staffId ? updated : s)),
        }));
        void saveUsuarioToFirestore(staffToUsuarioDoc(updated), updated.id);
      }
      showToast('Escala do funcionário atualizada.', 'info');
    },
    [isAdmin, state.staff, showToast]
  );

  const toggleStaffAccess = useCallback(
    (staffId: string) => {
      if (!isAdmin) return;
      const target = state.staff.find((s) => s.id === staffId);
      if (target) {
        const updated: StaffMember = {
          ...target,
          accessEnabled: !target.accessEnabled,
        };
        setState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) => (s.id === staffId ? updated : s)),
        }));
        void saveUsuarioToFirestore(staffToUsuarioDoc(updated), updated.id);
      }
      showToast('Acesso ao sistema atualizado.', 'info');
    },
    [isAdmin, state.staff, showToast]
  );

  const resetStaffPassword = useCallback(
    (staffId: string, newPassword: string) => {
      if (!isAdmin) return;
      if (isFirebaseConfigured) {
        showToast(
          'Por segurança do Firebase Auth, cada usuário altera sua própria senha em Configurações > Senha.',
          'info'
        );
        return;
      }
      if (newPassword.trim().length < 6) {
        showToast('A senha deve ter pelo menos 6 caracteres.', 'warning');
        return;
      }
      const target = state.staff.find((s) => s.id === staffId);
      if (target) {
        const updated: StaffMember = {
          ...target,
          passwordHash: hashPassword(newPassword),
        };
        setState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) => (s.id === staffId ? updated : s)),
        }));
      }
      showToast('Senha do funcionário redefinida!');
    },
    [isAdmin, state.staff, showToast]
  );

  const addServiceCatalogItem = useCallback(
    (name: string, defaultPrice: number) => {
      if (!isAdmin) return;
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
        state.shopSettings,
        nextCatalog,
        state.paymentFees
      );
      showToast(`Serviço "${cleanName}" adicionado à tabela!`);
    },
    [isAdmin, state.serviceCatalog, state.shopSettings, state.paymentFees, showToast]
  );

  const updateServiceCatalogItem = useCallback(
    (id: string, name: string, defaultPrice: number) => {
      if (!isAdmin) return;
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
        state.shopSettings,
        nextCatalog,
        state.paymentFees
      );
      showToast(`Serviço "${cleanName}" atualizado!`);
    },
    [isAdmin, state.serviceCatalog, state.shopSettings, state.paymentFees, showToast]
  );

  const toggleServiceCatalogItem = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      const nextCatalog = state.serviceCatalog.map((s) =>
        s.id === id ? { ...s, active: !s.active } : s
      );
      setState((prev) => ({
        ...prev,
        serviceCatalog: nextCatalog,
      }));
      void saveEmpresaConfigToFirestore(
        state.shopSettings,
        nextCatalog,
        state.paymentFees
      );
      showToast('Status do serviço atualizado.', 'info');
    },
    [isAdmin, state.serviceCatalog, state.shopSettings, state.paymentFees, showToast]
  );

  const updatePaymentFees = useCallback(
    (fees: PaymentFeesConfig) => {
      if (!isAdmin) return;
      setState((prev) => ({
        ...prev,
        paymentFees: fees,
      }));
      void saveEmpresaConfigToFirestore(
        state.shopSettings,
        state.serviceCatalog,
        fees
      );
      showToast('Taxas e meios de pagamento atualizados!');
    },
    [isAdmin, state.shopSettings, state.serviceCatalog, showToast]
  );

  const sendStaffMessage = useCallback(
    (recipientId: string, text: string) => {
      if (!isAdmin) return;
      const clean = text.trim();
      if (!recipientId || !clean) {
        showToast('Selecione o funcionário e escreva uma mensagem.', 'warning');
        return;
      }
      const recipient = state.staff.find((s) => s.id === recipientId);
      const newMsg: StaffMessage = {
        id: `msg-${Date.now()}`,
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
      void saveMensagemToFirestore(newMsg);
      showToast(
        `Mensagem enviada para ${recipient?.name.split(' ')[0] || 'funcionário'}!`
      );
    },
    [isAdmin, state.staff, state.adminProfile.name, currentUser?.name, showToast]
  );

  const markStaffMessageRead = useCallback(
    (messageId: string) => {
      const now = new Date().toISOString();
      const target = (state.staffMessages || []).find((m) => m.id === messageId);
      setState((prev) => ({
        ...prev,
        staffMessages: (prev.staffMessages || []).map((m) =>
          m.id === messageId ? { ...m, readAt: now, lida: true } : m
        ),
      }));
      if (target) {
        void markMensagemReadInFirestore(target, now);
      }
      showToast('Recado marcado como lido!', 'info');
    },
    [state.staffMessages, showToast]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createInitialSeedState();
    const prevSnapshot = state;
    setState(fresh);
    void resetFirestoreToDemoData(prevSnapshot, authUser);
    showToast('Dados de demonstração restaurados na nuvem!', 'info');
  }, [state, authUser, showToast]);

  return (
    <LavaFacilContext.Provider
      value={{
        state,
        cloudStatus,
        isInitialLoading,
        firebaseConfigured: isFirebaseConfigured,
        session,
        currentUser,
        isAdmin,
        activeTab,
        setActiveTab,
        theme,
        toggleTheme,
        desktopView,
        toggleDesktopView,
        toast,
        showToast,
        dismissToast,
        login,
        logout,
        updateOwnProfile,
        changeOwnPassword,
        updateShopSettings,
        findByPlate,
        registerAndStartWash,
        startWashForExistingVehicle,
        advanceOrderStatus,
        assignOrderStaff,
        markStaffCommissionsPaid,
        completeOrderAndPay,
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
