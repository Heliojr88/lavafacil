import { deleteApp, FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';
import { normalizeUsername } from '../utils/auth';

const envConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID as string | undefined,
};

export const resolvedConfig = {
  apiKey: envConfig.apiKey || appletConfig.apiKey || '',
  authDomain: envConfig.authDomain || appletConfig.authDomain || '',
  databaseURL:
    envConfig.databaseURL ||
    (appletConfig.projectId
      ? `https://${appletConfig.projectId}-default-rtdb.firebaseio.com`
      : ''),
  projectId: envConfig.projectId || appletConfig.projectId || '',
  storageBucket: envConfig.storageBucket || appletConfig.storageBucket || '',
  messagingSenderId:
    envConfig.messagingSenderId || appletConfig.messagingSenderId || '',
  appId: envConfig.appId || appletConfig.appId || '',
};

export const resolvedDatabaseId =
  envConfig.firestoreDatabaseId || appletConfig.firestoreDatabaseId || '';

export const isFirebaseConfigured = Boolean(
  resolvedConfig.apiKey &&
    resolvedConfig.projectId &&
    resolvedConfig.projectId !== 'remixed-project-id' &&
    resolvedConfig.appId
);

let firebaseApp: FirebaseApp | null = null;
let firestoreDb: Firestore | null = null;
let firebaseAuth: Auth | null = null;

if (isFirebaseConfigured) {
  firebaseApp =
    getApps().find((a) => a.name === '[DEFAULT]') ||
    initializeApp(resolvedConfig);
  firestoreDb = resolvedDatabaseId
    ? getFirestore(firebaseApp, resolvedDatabaseId)
    : getFirestore(firebaseApp);
  firebaseAuth = getAuth(firebaseApp);
}

export const app = firebaseApp;
export const db = firestoreDb;
export const auth = firebaseAuth;

export const INTERNAL_AUTH_DOMAIN = 'lavafacil.app';

/**
 * Converte um usuário simples (ex.: "admin", "joao") para o e-mail interno
 * padrão (`admin@lavafacil.app`) caso não contenha `@`.
 */
export function usernameToFirebaseEmail(usernameOrEmail: string): string {
  const trimmed = usernameOrEmail.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    return trimmed.replace(/\s+/g, '');
  }
  const cleanUser = normalizeUsername(trimmed);
  return cleanUser ? `${cleanUser}@${INTERNAL_AUTH_DOMAIN}` : '';
}

export function extractUsernameFromEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed.includes('@')) return normalizeUsername(trimmed);
  return normalizeUsername(trimmed.split('@')[0] || '');
}

/**
 * Cria um novo usuário no Firebase Authentication usando uma instância secundária
 * (`initializeApp(..., "Secondary")`) para NÃO deslogar o Administrador atual.
 */
export async function withSecondaryAuthCreatedUser<T>(
  usernameOrEmail: string,
  password: string,
  onCreated: (uid: string) => Promise<T>
): Promise<{ uid: string; result: T }> {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase não configurado neste ambiente.');
  }
  const authEmail = usernameToFirebaseEmail(usernameOrEmail);
  const secondaryName = `Secondary_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const secondaryApp = initializeApp(resolvedConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      authEmail,
      password
    );
    try {
      const result = await onCreated(cred.user.uid);
      return { uid: cred.user.uid, result };
    } catch (innerError) {
      await cred.user.delete().catch(() => {});
      throw innerError;
    }
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}

export async function createAuthUserOnSecondaryApp(
  usernameOrEmail: string,
  password: string
): Promise<string> {
  const { uid } = await withSecondaryAuthCreatedUser(
    usernameOrEmail,
    password,
    async (createdUid) => createdUid
  );
  return uid;
}

export function translateFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Usuário ou senha incorretos.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Este usuário de acesso já está em uso.';
  }
  if (code === 'auth/weak-password') {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (code === 'auth/invalid-email') {
    return 'Usuário de acesso inválido. Use apenas letras e números sem espaços.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Login por E-mail/Senha não está ativo no Firebase Console (Authentication > Sign-in method).';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Por segurança, confirme sua senha atual ou faça login novamente antes de alterar a senha.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sem conexão com a internet para autenticar no Firebase.';
  }
  if (code === 'auth/user-disabled') {
    return 'Este acesso foi desativado no sistema.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return 'Login com Google cancelado antes da conclusão.';
  }
  if (code === 'auth/popup-blocked') {
    return 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Este domínio ainda não está autorizado no Firebase Authentication (Sign-in method > Domínios autorizados).';
  }
  if (msg) {
    return msg;
  }
  return 'Não foi possível concluir a autenticação.';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const user = firebaseAuth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid || null,
      email: user?.email || null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error(
        'Não foi possível conectar ao Firestore. Verifique sua configuração do Firebase.'
      );
      return false;
    }
    return false;
  }
}

export function cleanFirestorePayload<T extends Record<string, unknown>>(
  obj: T
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      cleaned[k] = v;
    }
  }
  return cleaned;
}
