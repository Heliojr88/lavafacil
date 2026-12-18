import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  CreditCard,
  Crown,
  Home,
  Lock,
  Megaphone,
  Moon,
  Package,
  RotateCcw,
  Settings,
  Sparkles,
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
import { LandingPage } from './components/LandingPage';
import { ProfileSettingsSheet } from './components/ProfileSettingsSheet';
import { AdminAlertsSheet } from './components/AdminAlertsSheet';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import { EmpresaLockScreen } from './components/EmpresaLockScreen';
import { ForcePasswordChangeScreen } from './components/ForcePasswordChangeScreen';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage';
import { TermsOfUsePage } from './components/TermsOfUsePage';
import { NotFoundPage } from './components/NotFoundPage';
import { ProUpgradeGate } from './components/ProUpgradeGate';
import { PlansComparisonModal } from './components/PlansComparisonModal';
import { CompanyLogo } from './components/CompanyLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SEED_EMPRESA_A_ID } from './data/seedData';
import { verifyMercadoPagoPayment } from './services/mercadopagoClient';
import { TIER_CATALOG, isEmpresaExpired } from './utils/plans';
import {
  APP_ROUTES,
  normalizePathname,
  resolveAppRoute,
} from './utils/routes';
import { IS_DEMO_MODE_ENABLED } from './utils/appConfig';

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
    currentPlanTier,
    currentBillingCycle,
    planCapabilities,
    trialInfo,
    isPro,
    isAdmin,
    isCaixa,
    isRecepcionista,
    isSuperAdmin,
    mustChangePassword,
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    toast,
    showToast,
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
  const [plansModalOpen, setPlansModalOpen] = useState(false);
  const [dismissConfigNotice, setDismissConfigNotice] = useState(false);
  const [dismissedAnnouncementAt, setDismissedAnnouncementAt] = useState<
    string | null
  >(null);
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePathname(window.location.pathname)
  );
  const wasAuthenticatedRef = useRef<boolean>(Boolean(currentUser));
  const handledMpReturnRef = useRef<string | null>(null);

  const navigateTo = useCallback((path: string) => {
    const normalized = normalizePathname(path);
    setCurrentPath(normalized);
    if (normalizePathname(window.location.pathname) !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizePathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    setSettingsOpen(false);
    setAlertsOpen(false);
    setPlansModalOpen(false);
    setConfirmReset(false);
    setDismissedAnnouncementAt(null);
  }, [currentUser?.id, currentUser?.empresaId]);

  useEffect(() => {
    const search = window.location.search;
    if (!search) return;
    const params = new URLSearchParams(search);
    const mpStatus = params.get('mp_status') || params.get('status') || '';
    const paymentId =
      params.get('payment_id') || params.get('collection_id') || '';
    const queryEmpresaId = params.get('empresaId') || '';

    if (!mpStatus && !paymentId) return;

    const targetEmpresaId =
      queryEmpresaId ||
      (currentUser && currentUser.role !== 'super_admin'
        ? currentUser.empresaId
        : '');

    const cleanUrl = () => {
      const cleaned = new URL(window.location.href);
      [
        'mp_status',
        'empresaId',
        'plan',
        'tier',
        'cycle',
        'collection_id',
        'collection_status',
        'payment_id',
        'status',
        'external_reference',
        'payment_type',
        'merchant_order_id',
        'preference_id',
        'site_id',
        'processing_mode',
        'merchant_account_id',
      ].forEach((k) => cleaned.searchParams.delete(k));
      const nextUrl = `${cleaned.pathname}${cleaned.search}${cleaned.hash}`;
      window.history.replaceState({}, '', nextUrl);
    };

    if (!currentUser) {
      if (handledMpReturnRef.current === 'anon') return;
      handledMpReturnRef.current = 'anon';
      if (mpStatus === 'success') {
        showToast(
          'Pagamento concluído! Faça login para acessar o painel liberado.',
          'success'
        );
      } else if (mpStatus === 'pending') {
        showToast(
          'Pagamento pendente no Mercado Pago. Assim que compensar, seu acesso será liberado.',
          'info'
        );
      } else if (mpStatus === 'failure') {
        showToast(
          'O pagamento no Mercado Pago não foi concluído.',
          'warning'
        );
      }
      return;
    }

    const canVerify =
      Boolean(targetEmpresaId) &&
      firebaseConfigured &&
      (currentUser.role === 'super_admin' ||
        (currentUser.role === 'admin' &&
          currentUser.empresaId === targetEmpresaId));

    const dedupeKey = `${currentUser.id}:${targetEmpresaId}:${paymentId}:${mpStatus}`;
    if (handledMpReturnRef.current === dedupeKey) return;
    handledMpReturnRef.current = dedupeKey;

    if (!canVerify) {
      cleanUrl();
      return;
    }

    if (mpStatus === 'failure') {
      showToast(
        'Pagamento não concluído no Mercado Pago. Tente novamente quando quiser.',
        'warning'
      );
      cleanUrl();
      return;
    }

    void verifyMercadoPagoPayment({
      empresaId: targetEmpresaId,
      ...(paymentId ? { paymentId } : {}),
    })
      .then((res) => {
        if (res.status === 'approved') {
          showToast(res.message || 'Pagamento aprovado! Plano liberado.');
        } else {
          showToast(
            res.message ||
              'Pagamento em processamento no Mercado Pago. A liberação ocorre automaticamente.',
            'info'
          );
        }
      })
      .catch(() => {
        if (mpStatus === 'pending') {
          showToast(
            'Pagamento Pix/Boleto aguardando confirmação do Mercado Pago.',
            'info'
          );
        }
      })
      .finally(() => {
        cleanUrl();
      });
  }, [currentUser, firebaseConfigured, showToast]);

  useEffect(() => {
    const route = resolveAppRoute(currentPath);
    if (currentUser) {
      wasAuthenticatedRef.current = true;
      if (route === 'login') {
        setCurrentPath(APP_ROUTES.HOME);
        window.history.replaceState({}, '', APP_ROUTES.HOME);
      }
    } else if (wasAuthenticatedRef.current) {
      wasAuthenticatedRef.current = false;
      if (route !== 'privacy' && route !== 'terms') {
        setCurrentPath(APP_ROUTES.LOGIN);
        if (normalizePathname(window.location.pathname) !== APP_ROUTES.LOGIN) {
          window.history.replaceState({}, '', APP_ROUTES.LOGIN);
        }
      }
    }
  }, [currentUser, currentPath]);

  const routeView = resolveAppRoute(currentPath);

  const visibleNavItems = useMemo(() => {
    if (isAdmin) return ADMIN_NAV_ITEMS;
    if (isCaixa) return CAIXA_NAV_ITEMS;
    return FUNCIONARIO_NAV_ITEMS;
  }, [isAdmin, isCaixa]);

  const lowStockCount = state.inventory.filter(
    (item) => item.quantity <= item.minQuantity
  ).length;

  const openAlertsCount = state.orders.filter(
    (o) =>
      o.status !== 'Concluído' &&
      o.status !== 'Estornado' &&
      o.status !== 'Cancelado'
  ).length;

  const renderActiveScreen = () => {
    if (isCaixa) {
      if (!planCapabilities.allowCaixa) {
        return (
          <ProUpgradeGate
            requiredTier="intermediario"
            featureName="Frente de Caixa Dedicada"
          />
        );
      }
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
  const shortRole = isAdmin
    ? 'Administrador'
    : isCaixa
    ? 'Caixa'
    : isRecepcionista
    ? 'Recepcionista'
    : 'Funcionário';

  const companyDisplayName =
    (state.shopSettings.name || activeEmpresa?.nomeFantasia || '').trim() ||
    'LavaFácil';

  const isEmpresaLocked =
    Boolean(currentUser) &&
    !isSuperAdmin &&
    (activeEmpresa
      ? activeEmpresa.status !== 'ativo' ||
        !activeEmpresa.ativo ||
        isEmpresaExpired(activeEmpresa)
      : !isInitialLoading);

  return (
    <>
      {routeView === 'privacy' ? (
        <PrivacyPolicyPage
          theme={theme}
          onToggleTheme={toggleTheme}
          isAuthenticated={Boolean(currentUser)}
          onNavigate={navigateTo}
        />
      ) : routeView === 'terms' ? (
        <TermsOfUsePage
          theme={theme}
          onToggleTheme={toggleTheme}
          isAuthenticated={Boolean(currentUser)}
          onNavigate={navigateTo}
        />
      ) : routeView === 'not_found' ? (
        <NotFoundPage
          theme={theme}
          onToggleTheme={toggleTheme}
          isAuthenticated={Boolean(currentUser)}
          invalidPath={currentPath}
          onNavigate={navigateTo}
        />
      ) : !currentUser ? (
        routeView === 'home' ? (
          <LandingPage
            onGoToLogin={() => navigateTo(APP_ROUTES.LOGIN)}
            onNavigate={navigateTo}
          />
        ) : (
          <LoginScreen
            onBackToLanding={() => navigateTo(APP_ROUTES.HOME)}
            onNavigate={navigateTo}
          />
        )
      ) : isEmpresaLocked ? (
        <EmpresaLockScreen
          key={`${currentUser.id}:${currentUser.empresaId}`}
          onNavigate={navigateTo}
        />
      ) : mustChangePassword ? (
        <ForcePasswordChangeScreen
          key={`${currentUser.id}:${currentUser.empresaId}:pw`}
        />
      ) : isSuperAdmin ? (
        <SuperAdminDashboard key={currentUser.id} />
      ) : (
        <div
          key={`${currentUser.id}:${currentUser.empresaId}`}
          className="print-shell-reset flex min-h-screen w-full flex-col bg-background luxury-glow-bg text-foreground transition-colors"
        >
          {/* Top App Bar */}
          <header className="no-print sticky top-0 z-30 w-full border-b border-border bg-surface-glass">
            <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-8">
              <div className="flex min-w-0 items-center gap-2.5">
                <CompanyLogo
                  logoDataUrl={state.shopSettings.logoDataUrl}
                  companyName={companyDisplayName}
                  size="md"
                  variant="header"
                />
                <div className="min-w-0 leading-tight">
                  <span
                    title={companyDisplayName}
                    className="block max-w-[145px] truncate whitespace-nowrap font-display text-sm font-extrabold tracking-tight text-foreground sm:max-w-[210px] sm:text-base lg:max-w-[260px] lg:text-lg"
                  >
                    {companyDisplayName}
                  </span>
                  <span
                    title={
                      cloudStatus === 'connected'
                        ? 'Sincronizado em tempo real com a nuvem'
                        : cloudStatus === 'connecting'
                        ? 'Conectando à nuvem...'
                        : 'Operando em modo local/offline'
                    }
                    className="inline-flex items-center gap-1.5 whitespace-nowrap text-[10px] font-semibold text-muted-foreground"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        cloudStatus === 'connected'
                          ? 'bg-emerald-400'
                          : cloudStatus === 'connecting'
                          ? 'bg-primary'
                          : 'bg-accent'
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
                          ? 'text-primary'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span>{item.label}</span>
                      {isLockedEstoque ? (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-accent/40 bg-accent/15 px-1.5 py-0.5 text-[10px] font-extrabold text-accent">
                          <Lock className="h-2.5 w-2.5" />
                          PRO
                        </span>
                      ) : (
                        item.id === 'estoque' &&
                        lowStockCount > 0 && (
                          <span className="font-kpi text-xs font-bold text-accent">
                            ({lowStockCount})
                          </span>
                        )
                      )}
                      {active && (
                        <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-primary shadow-[0_0_10px_var(--primary)]" />
                      )}
                    </button>
                  );
                })}
                {!isAdmin && !isCaixa && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <span>Meu Perfil</span>
                  </button>
                )}
              </nav>

              {/* Header actions: Plan Badge + Admin Alerts + Profile / Settings + Theme toggle */}
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {isAdmin && activeEmpresa && (
                  <button
                    type="button"
                    onClick={() => setPlansModalOpen(true)}
                    title="Ver planos e comparativo"
                    className={`hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold whitespace-nowrap transition-colors ${
                      currentPlanTier === 'completo'
                        ? 'border-primary/40 bg-primary/12 text-sky-800 hover:bg-primary/20 dark:text-primary'
                        : currentPlanTier === 'intermediario'
                        ? 'border-accent/45 bg-accent/15 text-amber-800 hover:bg-accent/25 dark:text-accent'
                        : 'border-border bg-surface/80 text-foreground hover:border-primary/40'
                    }`}
                  >
                    {currentPlanTier !== 'basico' && (
                      <Crown className="h-3.5 w-3.5 text-accent" />
                    )}
                    <span>Plano {TIER_CATALOG[currentPlanTier].title}</span>
                    {trialInfo.isTrial && (
                      <span className="font-kpi tabular-nums rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        {trialInfo.daysRemaining}d grátis
                      </span>
                    )}
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setAlertsOpen(true)}
                    aria-label="Abrir painel de alertas da equipe"
                    className={`relative flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                      openAlertsCount > 0
                        ? 'border-accent/45 bg-accent/15 text-accent hover:bg-accent/20'
                        : 'border-border bg-surface/70 text-foreground hover:border-primary/40 hover:bg-surface'
                    }`}
                  >
                    <BellRing className="h-4 w-4 shrink-0 text-accent" />
                    <span className="hidden sm:inline">Alertas</span>
                    <span
                      className={`font-kpi inline-flex h-5 min-w-[20px] items-center justify-center rounded-md px-1 text-[11px] font-extrabold ${
                        openAlertsCount > 0
                          ? 'bg-accent text-slate-950'
                          : 'bg-background/70 text-muted-foreground'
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
                  className="flex min-h-[44px] max-w-[104px] items-center gap-1.5 rounded-xl border border-border bg-surface/70 px-2.5 text-left transition-colors hover:border-primary/40 hover:bg-surface sm:max-w-[190px] sm:gap-2 sm:px-3"
                >
                  <Settings className="h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0 leading-tight">
                    <p className="truncate text-xs font-bold text-foreground">
                      {firstName}
                    </p>
                    <p className="truncate text-[10px] font-medium text-muted-foreground">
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
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border bg-surface/70 text-foreground transition-colors hover:border-primary/40 hover:bg-surface"
                >
                  {theme === 'light' ? (
                    <Moon className="h-4 w-4" />
                  ) : (
                    <Sun className="h-4 w-4 text-accent" />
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
                !isEmpresaExpired(activeEmpresa) &&
                dismissedAnnouncementAt !== platformAnnouncement.updatedAt && (
                  <div
                    role="status"
                    className={`no-print mb-3 flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs backdrop-blur-md ${
                      platformAnnouncement.tipo === 'warning'
                        ? 'border-accent/40 bg-accent/10 text-foreground'
                        : 'border-primary/35 bg-primary/10 text-foreground'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      {platformAnnouncement.tipo === 'warning' ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      ) : (
                        <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      )}
                      <div className="min-w-0">
                        <span className="font-bold text-foreground">Comunicado LavaFácil: </span>
                        <span className="break-words text-muted-foreground">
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
                      className="shrink-0 rounded-lg p-1 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

              {isAdmin && activeEmpresa && trialInfo.isTrial && (
                <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <Sparkles className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-foreground">
                      <strong>Teste grátis de 7 dias ativo</strong> ·{' '}
                      <span className="font-kpi tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                        {trialInfo.daysRemaining}{' '}
                        {trialInfo.daysRemaining === 1
                          ? 'dia restante'
                          : 'dias restantes'}
                      </span>
                      {trialInfo.trialEndsAt ? (
                        <span className="text-muted-foreground">
                          {' '}
                          (até{' '}
                          {trialInfo.trialEndsAt.split('-').reverse().join('/')})
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlansModalOpen(true)}
                    className="min-h-[32px] rounded-lg border border-emerald-500/40 bg-emerald-600 px-3 text-[11px] font-extrabold text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                  >
                    Ver planos e assinar
                  </button>
                </div>
              )}

              {isAdmin && activeEmpresa && (
                <button
                  type="button"
                  onClick={() => setPlansModalOpen(true)}
                  className="no-print mb-3 flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface-glass px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 sm:hidden"
                >
                  <span>
                    Plano {TIER_CATALOG[currentPlanTier].title} ·{' '}
                    {currentBillingCycle === 'anual' ? 'Anual' : 'Mensal'}
                  </span>
                  <span className="font-kpi text-[11px] font-bold text-sky-700 dark:text-primary">
                    Comparar planos
                  </span>
                </button>
              )}
              {isAdmin && !firebaseConfigured && !dismissConfigNotice && (
                <div className="no-print mb-3 flex items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2.5 text-xs text-foreground">
                  <span>
                    Firebase não configurado nas variáveis de ambiente (VITE_FIREBASE_*). O sistema está operando em modo local até a configuração das chaves.
                  </span>
                  <button
                    type="button"
                    onClick={() => setDismissConfigNotice(true)}
                    aria-label="Dispensar aviso"
                    className="shrink-0 rounded-lg p-1 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {isInitialLoading ? (
                <div className="no-print space-y-4 py-2" aria-busy="true" aria-label="Carregando dados da nuvem">
                  <div className="h-14 animate-pulse rounded-2xl bg-surface/80 border border-border" />
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="h-24 animate-pulse rounded-2xl bg-surface/80 border border-border" />
                    <div className="h-24 animate-pulse rounded-2xl bg-surface/80 border border-border" />
                    <div className="hidden sm:block h-24 animate-pulse rounded-2xl bg-surface/80 border border-border" />
                  </div>
                  <div className="h-44 animate-pulse rounded-2xl bg-surface/80 border border-border" />
                </div>
              ) : (
                renderActiveScreen()
              )}

              {/* Admin-only subtle footer to reset demo data (apenas na empresa modelo quando modo demo está ativo) */}
              {IS_DEMO_MODE_ENABLED &&
                isAdmin &&
                currentUser?.empresaId === SEED_EMPRESA_A_ID && (
                <footer className="no-print mt-8 border-t border-border pt-4 text-center">
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restaurar dados iniciais de exemplo</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface-glass px-3 py-1.5 text-xs">
                      <span className="text-foreground">
                        Apagar edições e voltar ao início?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          resetDemoData();
                          setConfirmReset(false);
                        }}
                        className="font-bold text-rose-400 hover:underline"
                      >
                        Sim, restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="font-semibold text-muted-foreground hover:underline"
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
            className="no-print sticky bottom-0 z-30 border-t border-border bg-surface-glass md:hidden"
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
                        ? 'text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <div className="relative">
                      <Icon
                        className="h-5 w-5"
                        strokeWidth={active ? 2.4 : 2}
                      />
                      {isLockedEstoque ? (
                        <span className="absolute -top-1.5 -right-3 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-slate-950">
                          <Lock className="h-2.5 w-2.5" />
                        </span>
                      ) : (
                        item.id === 'estoque' &&
                        lowStockCount > 0 && (
                          <span className="font-kpi absolute -top-1.5 -right-3 text-[10px] font-bold text-accent">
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
                      ? 'text-primary'
                      : 'text-muted-foreground hover:text-foreground'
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

          <PlansComparisonModal
            open={plansModalOpen}
            onClose={() => setPlansModalOpen(false)}
          />
        </div>
      )}

      {/* Global In-app Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 left-4 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-primary/35 bg-surface-glass px-4 py-3 text-sm font-semibold text-foreground shadow-[0_16px_40px_-10px_rgba(0,0,0,0.65)]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2
              className={`h-4.5 w-4.5 shrink-0 ${
                toast.tone === 'warning'
                  ? 'text-accent'
                  : toast.tone === 'info'
                  ? 'text-primary'
                  : 'text-emerald-400'
              }`}
            />
            <span className="truncate">{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Fechar aviso"
            className="shrink-0 text-muted-foreground hover:text-foreground"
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
