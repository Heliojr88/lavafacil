import {
  SEED_EMPRESA_A_ID,
  SEED_EMPRESA_B_ID,
  SEED_EMPRESA_C_ID,
  SEED_PLATFORM_EMPRESA_ID,
} from '../data/seedData';
import type { AdminProfile, AuthSession, EmpresaRecord } from '../types/lavafacil';

export const STORAGE_KEY_PREFIX = 'lavafacil_tenant_v2_';
export const LEGACY_TENANT_PREFIX = 'lavafacil_saas_';
export const EMPRESAS_STORAGE_KEY = 'lavafacil_empresas_v2';
export const LEGACY_EMPRESAS_STORAGE_KEY = 'lavafacil_empresas_v1';
export const LOCAL_ADMINS_STORAGE_KEY = 'lavafacil_local_admins_v2';
export const LEGACY_LOCAL_ADMINS_STORAGE_KEY = 'lavafacil_admins_v1';
export const SESSION_KEY = 'lavafacil_session_v2';
export const LEGACY_SESSION_KEY = 'lavafacil_session_v1';
export const THEME_KEY = 'lavafacil_theme_v2';
export const PLATFORM_ANNOUNCEMENT_KEY = 'lavafacil_platform_announcement_v1';
export const SUPER_ADMIN_COMPANY_STORAGE_KEY = 'lavafacil_super_company_v1';
export const LOCAL_SUPER_ADMIN_AUTH_KEY = 'lavafacil_super_admin_auth_v1';
export const WHATSAPP_LEADS_STORAGE_KEY = 'lavafacil_whatsapp_leads_v1';

export const DEMO_EMPRESA_IDS = [
  SEED_EMPRESA_A_ID,
  SEED_EMPRESA_B_ID,
  SEED_EMPRESA_C_ID,
] as const;

export const DEMO_ADMIN_IDS = ['adm-1', 'adm-b-1', 'adm-basico-1'] as const;

export const DEMO_FIREBASE_AUTH_EMAILS = [
  'admin@lavafacil.app',
  'joao@lavafacil.app',
  'gabriel@lavafacil.app',
  'patricia@lavafacil.app',
  'caixa@lavafacil.app',
  'rafael@lavafacil.app',
  'adminb@lavafacil.app',
  'basico@lavafacil.app',
] as const;

const DEMO_EMPRESA_ID_SET = new Set<string>(DEMO_EMPRESA_IDS);
const DEMO_ADMIN_ID_SET = new Set<string>(DEMO_ADMIN_IDS);
const DEMO_EMAIL_SET = new Set<string>(DEMO_FIREBASE_AUTH_EMAILS);

export function isDemoEmpresaId(empresaId?: string | null): boolean {
  return Boolean(empresaId && DEMO_EMPRESA_ID_SET.has(empresaId));
}

export function isDemoAdminProfile(admin?: Partial<AdminProfile> | null): boolean {
  if (!admin) return false;
  if (admin.id && DEMO_ADMIN_ID_SET.has(admin.id)) return true;
  if (admin.empresaId && DEMO_EMPRESA_ID_SET.has(admin.empresaId)) return true;
  const emailLower = (admin.email || '').trim().toLowerCase();
  return Boolean(emailLower && DEMO_EMAIL_SET.has(emailLower));
}

export function isDemoUsuarioDoc(u: {
  id?: string;
  empresaId?: string;
  email?: string;
  perfil?: string;
}): boolean {
  if (u.perfil === 'super_admin' || u.empresaId === SEED_PLATFORM_EMPRESA_ID) {
    return false;
  }
  if (u.empresaId && DEMO_EMPRESA_ID_SET.has(u.empresaId)) return true;
  if (u.id && DEMO_ADMIN_ID_SET.has(u.id)) return true;
  const emailLower = (u.email || '').trim().toLowerCase();
  return Boolean(emailLower && DEMO_EMAIL_SET.has(emailLower));
}

export interface StorageLike {
  length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultLocalStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function getDefaultSessionStorage(): StorageLike | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export function purgeSessionStorageDemoKeys(
  storage: StorageLike | null = getDefaultSessionStorage()
): string[] {
  const removed: string[] = [];
  if (!storage) return removed;
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && k.toLowerCase().includes('lavafacil')) {
        keys.push(k);
      }
    }
    for (const k of keys) {
      storage.removeItem(k);
      removed.push(k);
    }
  } catch {
    // Ignore storage cleanup errors
  }
  return removed;
}

/**
 * Em modo nuvem (Firebase ativo), o navegador não deve manter cópias locais de
 * empresas, sessões, administradores ou credenciais offline.
 */
export function purgeCloudTenantStorage(options?: {
  local?: StorageLike | null;
  session?: StorageLike | null;
}): string[] {
  const local = options?.local !== undefined ? options.local : getDefaultLocalStorage();
  const session =
    options?.session !== undefined ? options.session : getDefaultSessionStorage();
  const removedKeys: string[] = [];

  if (local) {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < local.length; i += 1) {
        const key = local.key(i);
        if (
          key &&
          (key.startsWith(STORAGE_KEY_PREFIX) ||
            key.startsWith(LEGACY_TENANT_PREFIX) ||
            key === EMPRESAS_STORAGE_KEY ||
            key === LEGACY_EMPRESAS_STORAGE_KEY ||
            key === LOCAL_ADMINS_STORAGE_KEY ||
            key === LEGACY_LOCAL_ADMINS_STORAGE_KEY ||
            key === SESSION_KEY ||
            key === LEGACY_SESSION_KEY ||
            key === PLATFORM_ANNOUNCEMENT_KEY ||
            key === SUPER_ADMIN_COMPANY_STORAGE_KEY ||
            key === LOCAL_SUPER_ADMIN_AUTH_KEY ||
            key === WHATSAPP_LEADS_STORAGE_KEY)
        ) {
          keysToRemove.push(key);
        }
      }
      for (const k of keysToRemove) {
        local.removeItem(k);
        removedKeys.push(k);
      }
    } catch {
      // Ignore storage cleanup errors
    }
  }

  for (const k of purgeSessionStorageDemoKeys(session)) {
    removedKeys.push(`session:${k}`);
  }
  return removedKeys;
}

/**
 * Em modo local/offline com demo desativado (produção), remove empresas modelo,
 * administradores demo, sessões demo e chaves legadas, preservando:
 * - `LOCAL_SUPER_ADMIN_AUTH_KEY` (credenciais PBKDF2-SHA256 e mustChangePassword)
 * - `SUPER_ADMIN_COMPANY_STORAGE_KEY` (ARCO E FLECHA DIGITAL / CNPJ oficial)
 * - `THEME_KEY`
 * - Empresas e administradores reais cadastrados localmente
 */
export function purgeResidualDemoLocalStorage(options?: {
  local?: StorageLike | null;
  session?: StorageLike | null;
  removeEmpresaIds?: string[];
  clearAnnouncement?: boolean;
}): {
  removedKeys: string[];
  removedEmpresaIds: string[];
  removedAdminIds: string[];
  clearedSession: boolean;
} {
  const local = options?.local !== undefined ? options.local : getDefaultLocalStorage();
  const session =
    options?.session !== undefined ? options.session : getDefaultSessionStorage();
  const targetEmpresaIds = new Set<string>([
    ...DEMO_EMPRESA_IDS,
    ...(options?.removeEmpresaIds || []),
  ]);

  const removedKeys: string[] = [];
  const removedEmpresaIds: string[] = [];
  const removedAdminIds: string[] = [];
  let clearedSession = false;

  if (local) {
    try {
      // 1. Filtrar empresas demo da lista persistida
      const rawEmpresas = local.getItem(EMPRESAS_STORAGE_KEY);
      if (rawEmpresas) {
        const parsed = JSON.parse(rawEmpresas);
        if (Array.isArray(parsed)) {
          const kept: EmpresaRecord[] = [];
          for (const item of parsed as EmpresaRecord[]) {
            if (item?.id && targetEmpresaIds.has(item.id)) {
              removedEmpresaIds.push(item.id);
            } else {
              kept.push(item);
            }
          }
          if (removedEmpresaIds.length > 0) {
            if (kept.length > 0) {
              local.setItem(EMPRESAS_STORAGE_KEY, JSON.stringify(kept));
            } else {
              local.removeItem(EMPRESAS_STORAGE_KEY);
              removedKeys.push(EMPRESAS_STORAGE_KEY);
            }
          }
        }
      }

      // 2. Filtrar admins demo da lista persistida
      const rawAdmins = local.getItem(LOCAL_ADMINS_STORAGE_KEY);
      if (rawAdmins) {
        const parsed = JSON.parse(rawAdmins);
        if (Array.isArray(parsed)) {
          const keptAdmins: AdminProfile[] = [];
          for (const adm of parsed as AdminProfile[]) {
            if (
              isDemoAdminProfile(adm) ||
              (adm?.empresaId && targetEmpresaIds.has(adm.empresaId))
            ) {
              if (adm?.id) removedAdminIds.push(adm.id);
            } else {
              keptAdmins.push(adm);
            }
          }
          if (removedAdminIds.length > 0) {
            if (keptAdmins.length > 0) {
              local.setItem(LOCAL_ADMINS_STORAGE_KEY, JSON.stringify(keptAdmins));
            } else {
              local.removeItem(LOCAL_ADMINS_STORAGE_KEY);
              removedKeys.push(LOCAL_ADMINS_STORAGE_KEY);
            }
          }
        }
      }

      // 3. Limpar sessão se apontar para empresa/conta demo
      const rawSession = local.getItem(SESSION_KEY);
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession) as Partial<AuthSession>;
        if (
          (parsedSession?.empresaId && targetEmpresaIds.has(parsedSession.empresaId)) ||
          (parsedSession?.userId && DEMO_ADMIN_ID_SET.has(parsedSession.userId))
        ) {
          local.removeItem(SESSION_KEY);
          removedKeys.push(SESSION_KEY);
          clearedSession = true;
        }
      }

      // 4. Remover chaves de tenants removidos e chaves legadas v1
      const keysToDelete: string[] = [];
      for (let i = 0; i < local.length; i += 1) {
        const key = local.key(i);
        if (!key) continue;
        if (
          key === LEGACY_EMPRESAS_STORAGE_KEY ||
          key === LEGACY_LOCAL_ADMINS_STORAGE_KEY ||
          key === LEGACY_SESSION_KEY ||
          key.startsWith(LEGACY_TENANT_PREFIX)
        ) {
          keysToDelete.push(key);
          continue;
        }
        if (key.startsWith(STORAGE_KEY_PREFIX)) {
          const empId = key.slice(STORAGE_KEY_PREFIX.length);
          if (targetEmpresaIds.has(empId)) {
            keysToDelete.push(key);
          }
        }
      }
      if (options?.clearAnnouncement && local.getItem(PLATFORM_ANNOUNCEMENT_KEY)) {
        keysToDelete.push(PLATFORM_ANNOUNCEMENT_KEY);
      }

      for (const k of keysToDelete) {
        local.removeItem(k);
        removedKeys.push(k);
      }
    } catch {
      // Ignore malformed JSON / storage errors
    }
  }

  for (const k of purgeSessionStorageDemoKeys(session)) {
    removedKeys.push(`session:${k}`);
  }

  return {
    removedKeys,
    removedEmpresaIds,
    removedAdminIds,
    clearedSession,
  };
}
