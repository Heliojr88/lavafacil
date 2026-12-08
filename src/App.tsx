import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  CreditCard,
  Crown,
  Droplets,
  Home,
  Lock,
  Megaphone,
  Moon,
  Package,
  RotateCcw,
  Settings,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { LavaFacilProvider, useLavaFacil } from './context/LavaFacilContext';
import { AppTab } from './types/lavafacil';
import { HomeDashboard } from './components/HomeDashboard';
import { CaixaView } from './components/CaixaView';
import { FinanceiroView } from './components/FinanceiroView';
import { EstoqueView } from './components/EstoqueView';
import { EquipeView } from './components/EquipeView';
import { LoginScreen } from './components/LoginScreen';
import { ProfileSettingsSheet } from './components/ProfileSettingsSheet';
import { AdminAlertsSheet } from './components/AdminAlertsSheet';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import { EmpresaLockScreen } from './components/EmpresaLockScreen';
import { ProUpgradeGate } from './components/ProUpgradeGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SEED_EMPRESA_A_ID } from './data/seedData';

const ADMIN_NAV_ITEMS: {
  id: AppTab;
  label: string;
  icon: React.ElementType;
}[] = [
  { id: 'inicio', label: 'Início', icon: Home },
  { id: 'financeiro', label: 'Financeiro', icon: Wallet },
  { id: 'estoque', label: 'Estoque', icon: Package },
  { id: 'equipe', label: 'Equipe', icon: Users },
];

const CAIXA_NAV_ITEMS: {
  id: AppTab;
  label: string;
  icon: React.ElementType;
}[] = [
  { id: 'caixa', label: 'Caixa', icon: CreditCard },
  { id: 'financeiro', label: 'Financeiro', icon: Wallet },
];

const FUNCIONARIO_NAV_ITEMS: {
  id: AppTab;
  label: string;
  icon: React.ElementType;
}[] = [{ id: 'inicio', label: 'Início', icon: Home }];

function LavaFacilShell() {
  const {
    state,
    currentUser,
    activeEmpresa,
    isPro,
    isAdmin,
    isCaixa,
    isSuperAdmin,
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    toast,
    dismissToast,
    resetDemoData,
    cloudStatus,
    isInitialLoading,
    firebaseConfigured,
    platformAnnouncement,
  } = useLavaFacil();

  const [confirmReset, setConfirmReset] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [dismissConfigNotice, setDismissConfigNotice] = useState(false);
  const [dismissedAnnouncementAt, setDismissedAnnouncementAt] = useState<
    string | null
  >(null);

  const visibleNavItems = useMemo(() => {
    if (isAdmin) return ADMIN_NAV_ITEMS;
    if (isCaixa) return CAIXA_NAV_ITEMS;
    return FUNCIONARIO_NAV_ITEMS;
  }, [isAdmin, isCaixa]);

  const lowStockCount = state.inventory.filter(
    (item) => item.quantity <= item.minQuantity
  ).length;

  const openAlertsCount = state.orders.filter(
    (o) => o.status !== 'Concluído'
  ).length;

  const renderActiveScreen = () => {
    if (isCaixa) {
      return activeTab === 'financeiro' ? <FinanceiroView /> : <CaixaView />;
    }
    if (!isAdmin) {
      return <HomeDashboard />;
    }
    switch (activeTab) {
      case 'inicio':
      case 'caixa':
        return <HomeDashboard />;
      case 'financeiro':
        return <FinanceiroView />;
      case 'estoque':
        return isPro ? (
          <EstoqueView />
        ) : (
          <ProUpgradeGate featureName="Controle de Estoque" />
        );
      case 'equipe':
        return <EquipeView />;
    }
  };

  const firstName = currentUser?.name.split(' ')[0] || 'Usuário';
  const shortRole = isAdmin ? 'Administrador' : isCaixa ? 'Caixa' : 'Funcionário';

  const isEmpresaLocked =
    Boolean(currentUser) &&
    !isSuperAdmin &&
    (activeEmpresa
      ? activeEmpresa.status !== 'ativo' || !activeEmpresa.ativo
      : !isInitialLoading);

  return (
    <>
      {!currentUser ? (
        <LoginScreen />
      ) : isSuperAdmin ? (
        <SuperAdminDashboard />
      ) : isEmpresaLocked ? (
        <EmpresaLockScreen />
      ) : (
        <div className="print-shell-reset flex min-h-screen w-full flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
          {/* Top App Bar */}
          <header className="no-print sticky top-0 z-30 w-full border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
            <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-8">
              <div className="flex min-w-0 shrink-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950">
                  <Droplets className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 leading-tight">
                  <span className="block whitespace-nowrap font-display text-base font-extrabold tracking-tight text-slate-900 sm:text-lg dark:text-white">
                    LavaFácil
                  </span>
                  <span
                    title={
                      cloudStatus === 'connected'
                        ? 'Sincronizado em tempo real com a nuvem'
                        : cloudStatus === 'connecting'
                        ? 'Conectando à nuvem...'
                        : 'Operando em modo local/offline'
                    }
                    className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold text-slate-500 dark:text-slate-400"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        cloudStatus === 'connected'
                          ? 'bg-emerald-500'
                          : cloudStatus === 'connecting'
                          ? 'bg-sky-500 animate-pulse'
                          : 'bg-amber-500'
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

              {/* Tablet/Desktop Inline Navigation */}
              <nav
                aria-label="Navegação principal"
                className="hidden md:flex items-center gap-6"
              >
                {visibleNavItems.map((item) => {
                  const active = activeTab === item.id;
                  const isLockedEstoque = item.id === 'estoque' && !isPro;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`relative flex min-h-[44px] items-center gap-1.5 whitespace-nowrap text-sm font-bold transition-colors ${
                        active
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      <span>{item.label}</span>
                      {isLockedEstoque ? (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                          <Lock className="h-2.5 w-2.5" />
                          PRO
                        </span>
                      ) : (
                        item.id === 'estoque' &&
                        lowStockCount > 0 && (
                          <span className="font-mono-num text-xs font-bold text-amber-600 dark:text-amber-400">
                            ({lowStockCount})
                          </span>
                        )
                      )}
                      {active && (
                        <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sky-600 dark:bg-sky-400" />
                      )}
                    </button>
                  );
                })}
                {!isAdmin && !isCaixa && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap text-sm font-bold text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    <span>Meu Perfil</span>
                  </button>
                )}
              </nav>

              {/* Header actions: Plan Badge + Admin Alerts + Profile / Settings + Theme toggle */}
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {isAdmin && activeEmpresa && (
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      isPro
                        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300'
                        : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {isPro && <Crown className="h-3 w-3 text-amber-500" />}
                    <span>
                      {isPro
                        ? 'Plano Gestão Total Pro'
                        : 'Plano Pátio Organizado'}
                    </span>
                  </span>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setAlertsOpen(true)}
                    aria-label="Abrir painel de alertas da equipe"
                    className={`relative flex min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                      openAlertsCount > 0
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <BellRing className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>Alertas</span>
                    <span
                      className={`font-mono-num inline-flex h-5 min-w-[20px] items-center justify-center rounded-md px-1 text-[11px] font-extrabold ${
                        openAlertsCount > 0
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {openAlertsCount}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Abrir meu perfil e configurações"
                  className="flex min-h-[40px] max-w-[120px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 text-left transition-colors hover:bg-slate-100 sm:max-w-[180px] sm:gap-2 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  <Settings className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      {firstName}
                    </p>
                    <p className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {shortRole}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={
                    theme === 'light'
                      ? 'Mudar para modo escuro'
                      : 'Mudar para modo claro'
                  }
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {theme === 'light' ? (
                    <Moon className="h-4 w-4" />
                  ) : (
                    <Sun className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Fluid Scrollable Content Area */}
          <main className="print-shell-reset mx-auto w-full max-w-[1440px] flex-1 px-4 pt-4 pb-24 sm:px-6 md:py-6 md:pb-10 lg:px-8">
              {platformAnnouncement?.ativo &&
                platformAnnouncement.mensagem &&
                activeEmpresa?.status === 'ativo' &&
                dismissedAnnouncementAt !== platformAnnouncement.updatedAt && (
                  <div
                    role="status"
                    className={`no-print mb-3 flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      platformAnnouncement.tipo === 'warning'
                        ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      {platformAnnouncement.tipo === 'warning' ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                      )}
                      <div className="min-w-0">
                        <span className="font-bold">Comunicado LavaFácil: </span>
                        <span className="break-words">
                          {platformAnnouncement.mensagem}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedAnnouncementAt(
                          platformAnnouncement.updatedAt
                        )
                      }
                      aria-label="Fechar comunicado da plataforma"
                      className="shrink-0 rounded-lg p-1 opacity-75 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

              {isAdmin && activeEmpresa && !isPro && (
                <div className="no-print mb-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 sm:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <span>Plano Pátio Organizado</span>
                  <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    Básico
                  </span>
                </div>
              )}
              {isAdmin && !firebaseConfigured && !dismissConfigNotice && (
                <div className="no-print mb-3 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                  <span>
                    Firebase não configurado nas variáveis de ambiente (VITE_FIREBASE_*). O sistema está operando em modo local até a configuração das chaves.
                  </span>
                  <button
                    type="button"
                    onClick={() => setDismissConfigNotice(true)}
                    aria-label="Dispensar aviso"
                    className="shrink-0 rounded-lg p-1 hover:bg-amber-200/60 dark:hover:bg-amber-900/60"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {isInitialLoading ? (
                <div className="no-print space-y-4 py-2" aria-busy="true" aria-label="Carregando dados da nuvem">
                  <div className="h-14 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="h-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                    <div className="h-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                    <div className="hidden sm:block h-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="h-44 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                </div>
              ) : (
                renderActiveScreen()
              )}

              {/* Admin-only subtle footer to reset demo data (apenas na empresa modelo) */}
              {isAdmin && currentUser?.empresaId === SEED_EMPRESA_A_ID && (
                <footer className="no-print mt-8 border-t border-slate-200 pt-4 text-center dark:border-slate-800">
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restaurar dados iniciais de exemplo</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                      <span className="text-slate-700 dark:text-slate-200">
                        Apagar edições e voltar ao início?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          resetDemoData();
                          setConfirmReset(false);
                        }}
                        className="font-bold text-rose-600 hover:underline dark:text-rose-400"
                      >
                        Sim, restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="font-semibold text-slate-500 hover:underline"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </footer>
              )}
          </main>

          {/* Fixed Bottom Tab Navigation (Mobile only) */}
          <nav
            aria-label="Menu inferior"
            className="no-print sticky bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-900/95"
          >
            <div
              className={`grid h-16 items-center ${
                isAdmin ? 'grid-cols-4' : isCaixa ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const isLockedEstoque = item.id === 'estoque' && !isPro;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
                      active
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <div className="relative">
                      <Icon
                        className="h-5 w-5"
                        strokeWidth={active ? 2.4 : 2}
                      />
                      {isLockedEstoque ? (
                        <span className="absolute -top-1.5 -right-3 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                          <Lock className="h-2.5 w-2.5" />
                        </span>
                      ) : (
                        item.id === 'estoque' &&
                        lowStockCount > 0 && (
                          <span className="font-mono-num absolute -top-1.5 -right-3 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            {lowStockCount}
                          </span>
                        )
                      )}
                    </div>
                    <span
                      className={`text-[11px] leading-none tracking-tight ${
                        active ? 'font-bold' : 'font-medium'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}

              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
                    settingsOpen
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Settings
                    className="h-5 w-5"
                    strokeWidth={settingsOpen ? 2.4 : 2}
                  />
                  <span
                    className={`text-[11px] leading-none tracking-tight ${
                      settingsOpen ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    Meu Perfil
                  </span>
                </button>
              )}
            </div>
          </nav>

          <ProfileSettingsSheet
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
          />

          <AdminAlertsSheet
            open={alertsOpen}
            onClose={() => setAlertsOpen(false)}
          />
        </div>
      )}

      {/* Global In-app Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 left-4 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl dark:border-slate-200 dark:bg-white dark:text-slate-950"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2
              className={`h-4.5 w-4.5 shrink-0 ${
                toast.tone === 'warning'
                  ? 'text-amber-400 dark:text-amber-600'
                  : 'text-emerald-400 dark:text-emerald-600'
              }`}
            />
            <span className="truncate">{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Fechar aviso"
            className="shrink-0 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LavaFacilProvider>
        <LavaFacilShell />
      </LavaFacilProvider>
    </ErrorBoundary>
  );
}
