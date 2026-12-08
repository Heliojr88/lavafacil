import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Edit3,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Plus,
  ShieldCheck,
  Tag,
  Unlock,
  User,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { ProUpgradeGate } from './ProUpgradeGate';
import { useLavaFacil } from '../context/LavaFacilContext';
import {
  BRAZIL_STATES,
  formatCepMask,
  formatCnpjMask,
  formatCurrencyBRL,
  formatPhoneMask,
} from '../data/fipeCatalog';
import { PaymentFeesConfig } from '../types/lavafacil';
import { getEmpresaPlanFullLabel } from '../utils/plans';

interface ProfileSettingsSheetProps {
  open: boolean;
  onClose: () => void;
}

type SettingsSection = 'perfil' | 'senha' | 'servicos' | 'admin';

export function ProfileSettingsSheet({
  open,
  onClose,
}: ProfileSettingsSheetProps) {
  const {
    state,
    activeEmpresa,
    currentUser,
    isAdmin,
    isCaixa,
    isPro,
    updateOwnProfile,
    changeOwnPassword,
    updateShopSettings,
    toggleStaffAccess,
    addServiceCatalogItem,
    updateServiceCatalogItem,
    toggleServiceCatalogItem,
    updatePaymentFees,
    logout,
    showToast,
  } = useLavaFacil();

  const [section, setSection] = useState<SettingsSection>('perfil');

  // Own profile state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // Own password state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [isChangingPwd, setIsChangingPwd] = useState(false);

  // Admin shop settings state
  const [shopName, setShopName] = useState('');
  const [shopCnpj, setShopCnpj] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopEmail, setShopEmail] = useState('');
  const [shopCep, setShopCep] = useState('');
  const [shopStreet, setShopStreet] = useState('');
  const [shopNumber, setShopNumber] = useState('');
  const [shopComplement, setShopComplement] = useState('');
  const [shopNeighborhood, setShopNeighborhood] = useState('');
  const [shopCity, setShopCity] = useState('');
  const [shopState, setShopState] = useState('');
  const [companySavedFeedback, setCompanySavedFeedback] = useState(false);

  // Admin Service Catalog management
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcPrice, setNewSvcPrice] = useState('');
  const [editingSvcId, setEditingSvcId] = useState<string | null>(null);
  const [editSvcName, setEditSvcName] = useState('');
  const [editSvcPrice, setEditSvcPrice] = useState('');

  // Admin Payment Fees management
  const [feesDraft, setFeesDraft] = useState<PaymentFeesConfig>(
    state.paymentFees
  );
  const [showFeesUpgradeGate, setShowFeesUpgradeGate] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (currentUser && !wasOpenRef.current) {
      wasOpenRef.current = true;
      setSection('perfil');
      setName(currentUser.name);
      setPhone(currentUser.phone);
      setEmail(currentUser.email);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setPwdError('');
      setShopName(state.shopSettings.name || '');
      setShopCnpj(formatCnpjMask(state.shopSettings.cnpj || ''));
      setShopPhone(formatPhoneMask(state.shopSettings.phone || ''));
      setShopEmail(state.shopSettings.email || '');
      setShopCep(formatCepMask(state.shopSettings.cep || ''));
      setShopStreet(state.shopSettings.street || '');
      setShopNumber(state.shopSettings.number || '');
      setShopComplement(state.shopSettings.complement || '');
      setShopNeighborhood(state.shopSettings.neighborhood || '');
      setShopCity(state.shopSettings.city || '');
      setShopState(state.shopSettings.state || '');
      setCompanySavedFeedback(false);
      setNewSvcName('');
      setNewSvcPrice('');
      setEditingSvcId(null);
      setShowFeesUpgradeGate(false);
      setFeesDraft({
        ...state.paymentFees,
        creditInstallmentFees: { ...state.paymentFees.creditInstallmentFees },
      });
    }
  }, [open, currentUser]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!currentUser) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('O nome não pode ficar em branco.', 'warning');
      return;
    }
    updateOwnProfile({ name, phone, email });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isChangingPwd) return;
    setPwdError('');
    if (newPwd.trim().length < 6) {
      setPwdError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('A confirmação da nova senha não confere.');
      return;
    }
    setIsChangingPwd(true);
    try {
      const res = await changeOwnPassword(currentPwd, newPwd);
      if (!res.ok && res.error) {
        setPwdError(res.error);
        return;
      }
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } finally {
      setIsChangingPwd(false);
    }
  };

  const handleSaveShop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) {
      showToast('Informe o nome do estabelecimento.', 'warning');
      return;
    }
    updateShopSettings({
      name: shopName,
      cnpj: shopCnpj,
      phone: shopPhone,
      email: shopEmail,
      cep: shopCep,
      street: shopStreet,
      number: shopNumber,
      complement: shopComplement,
      neighborhood: shopNeighborhood,
      city: shopCity,
      state: shopState,
    });
    setCompanySavedFeedback(true);
  };

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(newSvcPrice.replace(',', '.'));
    if (!newSvcName.trim() || isNaN(numeric) || numeric < 0) {
      showToast('Informe o nome do serviço e um valor válido.', 'warning');
      return;
    }
    addServiceCatalogItem(newSvcName, numeric);
    setNewSvcName('');
    setNewSvcPrice('');
  };

  const startEditService = (id: string, currentName: string, currentPrice: number) => {
    setEditingSvcId(id);
    setEditSvcName(currentName);
    setEditSvcPrice(String(currentPrice));
  };

  const handleSaveServiceEdit = (id: string) => {
    const numeric = Number(editSvcPrice.replace(',', '.'));
    if (!editSvcName.trim() || isNaN(numeric) || numeric < 0) {
      showToast('Informe um nome e valor válido.', 'warning');
      return;
    }
    updateServiceCatalogItem(id, editSvcName, numeric);
    setEditingSvcId(null);
  };

  const handleSavePaymentFees = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !feesDraft.cashEnabled &&
      !feesDraft.pixEnabled &&
      !feesDraft.debitEnabled &&
      !feesDraft.creditEnabled
    ) {
      showToast('Mantenha pelo menos um meio de pagamento ativo.', 'warning');
      return;
    }
    const cleanCredit: Record<number, number> = {};
    for (let i = 1; i <= 12; i++) {
      cleanCredit[i] = Math.max(
        0,
        Math.min(50, Number(feesDraft.creditInstallmentFees[i]) || 0)
      );
    }
    updatePaymentFees({
      ...feesDraft,
      pixFeePercent: Math.max(0, Math.min(50, Number(feesDraft.pixFeePercent) || 0)),
      debitFeePercent: Math.max(0, Math.min(50, Number(feesDraft.debitFeePercent) || 0)),
      creditInstallmentFees: cleanCredit,
    });
  };

  const handleLogout = () => {
    onClose();
    logout();
  };

  const roleLabel = isAdmin ? 'Administrador' : isCaixa ? 'Caixa' : 'Funcionário';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Meu Perfil e Configurações"
      subtitle={`${currentUser.name} · ${roleLabel} (@${currentUser.username})`}
    >
      <div className="space-y-5">
        {/* Section Tabs */}
        <div
          className={`grid gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800 ${
            isAdmin ? 'grid-cols-4' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={() => setSection('perfil')}
            className={`min-h-[42px] rounded-lg px-1.5 text-xs font-bold transition-colors ${
              section === 'perfil'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Meus Dados
          </button>
          <button
            type="button"
            onClick={() => setSection('senha')}
            className={`min-h-[42px] rounded-lg px-1.5 text-xs font-bold transition-colors ${
              section === 'senha'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Senha
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setSection('servicos')}
                className={`min-h-[42px] rounded-lg px-1.5 text-xs font-bold transition-colors ${
                  section === 'servicos'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Serviços
              </button>
              <button
                type="button"
                onClick={() => setSection('admin')}
                className={`min-h-[42px] rounded-lg px-1.5 text-xs font-bold transition-colors ${
                  section === 'admin'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Lava-Jato
              </button>
            </>
          )}
        </div>

        {/* Section 1: Own Profile */}
        {section === 'perfil' && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950">
                {isAdmin ? (
                  <ShieldCheck className="h-5 w-5" />
                ) : (
                  <User className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {currentUser.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Perfil: {roleLabel}
                  {currentUser.staffRoleLabel
                    ? ` (${currentUser.staffRoleLabel})`
                    : ''}{' '}
                  · Usuário: @{currentUser.username}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Seu nome *
              </label>
              <input
                type="text"
                required
                disabled={isCaixa}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Telefone
              </label>
              <input
                type="tel"
                disabled={isCaixa}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                E-mail
              </label>
              <input
                type="email"
                disabled={isCaixa}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
            </div>

            {isCaixa ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                Os dados cadastrais do perfil Caixa são gerenciados pelo Administrador da empresa. Você pode alterar sua senha na aba <strong>Senha</strong>.
              </p>
            ) : (
              <button
                type="submit"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
              >
                <Check className="h-4 w-4" />
                <span>Salvar Meus Dados</span>
              </button>
            )}
          </form>
        )}

        {/* Section 2: Change Own Password */}
        {section === 'senha' && (
          <form onSubmit={handleChangePassword} className="space-y-4">
            {pwdError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
                {pwdError}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Senha atual *
              </label>
              <input
                type="password"
                required
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                placeholder="Digite a senha atual"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nova senha *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Repetir nova senha *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                placeholder="Digite novamente"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={isChangingPwd}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950"
            >
              <KeyRound className="h-4 w-4" />
              <span>
                {isChangingPwd ? 'Atualizando...' : 'Atualizar Minha Senha'}
              </span>
            </button>
          </form>
        )}

        {/* Section 3: Admin Service & Price Catalog */}
        {section === 'servicos' && isAdmin && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Tag className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Tabela de Serviços e Preços</span>
            </div>

            {/* Add new service form */}
            <form
              onSubmit={handleAddService}
              className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/60"
            >
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Adicionar novo serviço
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={newSvcName}
                  onChange={(e) => setNewSvcName(e.target.value)}
                  placeholder="Nome (ex: Vitrificação)"
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={newSvcPrice}
                  onChange={(e) => setNewSvcPrice(e.target.value)}
                  placeholder="R$"
                  className="font-mono-num min-h-[44px] w-24 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
              >
                <Plus className="h-4 w-4" />
                <span>Adicionar à Tabela</span>
              </button>
            </form>

            {/* Existing services list */}
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {state.serviceCatalog.map((svc) => {
                const isEditing = editingSvcId === svc.id;
                return (
                  <div key={svc.id} className="space-y-2 p-3">
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editSvcName}
                            onChange={(e) => setEditSvcName(e.target.value)}
                            className="min-h-[40px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                          <input
                            type="number"
                            min={0}
                            step="1"
                            value={editSvcPrice}
                            onChange={(e) => setEditSvcPrice(e.target.value)}
                            className="font-mono-num min-h-[40px] w-24 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveServiceEdit(svc.id)}
                            className="min-h-[38px] flex-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSvcId(null)}
                            className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className={`truncate text-sm font-bold ${
                              svc.active
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-400 line-through dark:text-slate-500'
                            }`}
                          >
                            {svc.name}
                          </p>
                          <p className="font-mono-num text-xs font-semibold text-sky-700 dark:text-sky-400">
                            {formatCurrencyBRL(svc.defaultPrice)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              startEditService(svc.id, svc.name, svc.defaultPrice)
                            }
                            aria-label={`Editar ${svc.name}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleServiceCatalogItem(svc.id)}
                            className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-bold ${
                              svc.active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {svc.active ? 'Ativo' : 'Desativado'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Meios de Pagamento e Taxas da Maquininha */}
            {!isPro ? (
              <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowFeesUpgradeGate((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-left transition-colors hover:bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30 dark:hover:bg-amber-950/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
                      <Lock className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          Taxas de Maquininha
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                          PRO
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Pix, Débito e Crédito (1x a 12x) · Toque para liberar no Gestão Total Pro
                      </p>
                    </div>
                  </div>
                </button>

                {showFeesUpgradeGate && (
                  <ProUpgradeGate
                    compact
                    featureName="Configuração de Taxas de Maquininha"
                  />
                )}
              </div>
            ) : (
            <form
              onSubmit={handleSavePaymentFees}
              className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <CreditCard className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Meios de Pagamento e Taxas da Maquininha</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ative ou desative opções de recebimento e informe a taxa (%) cobrada em cada uma.
              </p>

              {/* Dinheiro */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Dinheiro
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Taxa fixa: 0%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFeesDraft((prev) => ({
                      ...prev,
                      cashEnabled: !prev.cashEnabled,
                    }))
                  }
                  className={`min-h-[36px] rounded-lg border px-3 text-xs font-bold ${
                    feesDraft.cashEnabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {feesDraft.cashEnabled ? 'Ativo' : 'Desativado'}
                </button>
              </div>

              {/* Pix */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Pix
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    0% padrão ou taxa se passar na maquininha
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.01"
                      value={feesDraft.pixFeePercent}
                      onChange={(e) =>
                        setFeesDraft((prev) => ({
                          ...prev,
                          pixFeePercent: Number(e.target.value) || 0,
                        }))
                      }
                      aria-label="Taxa Pix em porcentagem"
                      className="font-mono-num min-h-[36px] w-20 rounded-lg border border-slate-300 bg-slate-50 px-2 text-center text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <span className="text-xs font-semibold text-slate-500">%</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFeesDraft((prev) => ({
                        ...prev,
                        pixEnabled: !prev.pixEnabled,
                      }))
                    }
                    className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-bold ${
                      feesDraft.pixEnabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {feesDraft.pixEnabled ? 'Ativo' : 'Off'}
                  </button>
                </div>
              </div>

              {/* Cartão de Débito */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Cartão de Débito
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Taxa descontada pela maquininha
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.01"
                      value={feesDraft.debitFeePercent}
                      onChange={(e) =>
                        setFeesDraft((prev) => ({
                          ...prev,
                          debitFeePercent: Number(e.target.value) || 0,
                        }))
                      }
                      aria-label="Taxa Cartão de Débito em porcentagem"
                      className="font-mono-num min-h-[36px] w-20 rounded-lg border border-slate-300 bg-slate-50 px-2 text-center text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <span className="text-xs font-semibold text-slate-500">%</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFeesDraft((prev) => ({
                        ...prev,
                        debitEnabled: !prev.debitEnabled,
                      }))
                    }
                    className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-bold ${
                      feesDraft.debitEnabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {feesDraft.debitEnabled ? 'Ativo' : 'Off'}
                  </button>
                </div>
              </div>

              {/* Cartão de Crédito (1x até 12x) */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Cartão de Crédito (1x até 12x)
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Informe a taxa (%) para cada quantidade de parcelas
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFeesDraft((prev) => ({
                        ...prev,
                        creditEnabled: !prev.creditEnabled,
                      }))
                    }
                    className={`min-h-[36px] shrink-0 rounded-lg border px-2.5 text-xs font-bold ${
                      feesDraft.creditEnabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {feesDraft.creditEnabled ? 'Ativo' : 'Desativado'}
                  </button>
                </div>

                {feesDraft.creditEnabled && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((parcel) => (
                      <div
                        key={parcel}
                        className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                      >
                        <span className="font-mono-num text-xs font-bold text-slate-700 dark:text-slate-200">
                          {parcel}x
                        </span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step="0.01"
                            value={feesDraft.creditInstallmentFees[parcel] ?? 0}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              setFeesDraft((prev) => ({
                                ...prev,
                                creditInstallmentFees: {
                                  ...prev.creditInstallmentFees,
                                  [parcel]: val,
                                },
                              }));
                            }}
                            aria-label={`Taxa crédito ${parcel}x`}
                            className="font-mono-num min-h-[32px] w-16 rounded-md border border-slate-300 bg-white px-1.5 text-right text-xs font-bold text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                          />
                          <span className="text-[11px] text-slate-500">%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950"
              >
                <Check className="h-4 w-4" />
                <span>Salvar Taxas da Maquininha</span>
              </button>
            </form>
            )}
          </div>
        )}

        {/* Section 4: Admin Shop Settings & Quick Staff Access */}
        {section === 'admin' && isAdmin && (
          <div className="space-y-5">
            {activeEmpresa && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isPro && <Crown className="h-4 w-4 text-amber-500" />}
                  <span>Plano Atual</span>
                </div>
                <span className="text-xs font-extrabold text-sky-700 dark:text-sky-400">
                  {getEmpresaPlanFullLabel(activeEmpresa.plano)}
                </span>
              </div>
            )}

            <form onSubmit={handleSaveShop} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Building2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Dados da Empresa</span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Nome do estabelecimento <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => {
                      setShopName(e.target.value);
                      setCompanySavedFeedback(false);
                    }}
                    placeholder="Ex.: LavaFácil Auto Spa"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      CNPJ
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={shopCnpj}
                      onChange={(e) => {
                        setShopCnpj(formatCnpjMask(e.target.value));
                        setCompanySavedFeedback(false);
                      }}
                      placeholder="00.000.000/0000-00"
                      className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Telefone / WhatsApp da empresa
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={shopPhone}
                      onChange={(e) => {
                        setShopPhone(formatPhoneMask(e.target.value));
                        setCompanySavedFeedback(false);
                      }}
                      placeholder="(11) 98765-4321"
                      className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    E-mail de contato
                  </label>
                  <input
                    type="email"
                    value={shopEmail}
                    onChange={(e) => {
                      setShopEmail(e.target.value);
                      setCompanySavedFeedback(false);
                    }}
                    placeholder="contato@sualavajato.com.br"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Endereço simples */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <MapPin className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Endereço completo</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      CEP
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={shopCep}
                      onChange={(e) => {
                        setShopCep(formatCepMask(e.target.value));
                        setCompanySavedFeedback(false);
                      }}
                      placeholder="00000-000"
                      className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Logradouro / Rua
                    </label>
                    <input
                      type="text"
                      value={shopStreet}
                      onChange={(e) => {
                        setShopStreet(e.target.value);
                        setCompanySavedFeedback(false);
                      }}
                      placeholder="Ex.: Av. Brasil"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Número
                    </label>
                    <input
                      type="text"
                      value={shopNumber}
                      onChange={(e) => {
                        setShopNumber(e.target.value);
                        setCompanySavedFeedback(false);
                      }}
                      placeholder="Ex.: 1420"
                      className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Complemento <span className="font-normal text-slate-400">(opcional)</span>
                    </label>
                    <input
                      type="text"
                      value={shopComplement}
                      onChange={(e) => {
                        setShopComplement(e.target.value);
                        setCompanySavedFeedback(false);
                      }}
                      placeholder="Galpão, Lote, Sala"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Bairro
                    </label>
                    <input
                      type="text"
                      value={shopNeighborhood}
                      onChange={(e) => {
                        setShopNeighborhood(e.target.value);
                        setCompanySavedFeedback(false);
                      }}
                      placeholder="Ex.: Centro"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Cidade
                    </label>
                    <input
                      type="text"
                      value={shopCity}
                      onChange={(e) => {
                        setShopCity(e.target.value);
                        setCompanySavedFeedback(false);
                      }}
                      placeholder="Ex.: São Paulo"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      UF
                    </label>
                    <select
                      value={shopState}
                      onChange={(e) => {
                        setShopState(e.target.value);
                        setCompanySavedFeedback(false);
                      }}
                      aria-label="Estado (UF)"
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="">--</option>
                      {BRAZIL_STATES.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {companySavedFeedback && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>Dados salvos com sucesso!</span>
                </div>
              )}

              <button
                type="submit"
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950"
              >
                <Check className="h-4 w-4" />
                <span>Salvar dados da empresa</span>
              </button>
            </form>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">
                Controle de acesso da equipe
              </h3>
              <p className="mb-2.5 text-xs text-slate-500 dark:text-slate-400">
                Libere ou bloqueie o login dos funcionários no sistema. Cada usuário altera sua própria senha na aba Senha.
              </p>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {state.staff.map((m) => (
                  <div key={m.id} className="space-y-2 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {m.name}
                        </p>
                        <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                          @{m.username} · {m.role}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleStaffAccess(m.id)}
                          className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-bold ${
                            m.accessEnabled
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                          }`}
                        >
                          {m.accessEnabled ? (
                            <>
                              <Unlock className="h-3 w-3" />
                              <span>Ativo</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" />
                              <span>Bloqueado</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Logout Action */}
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
          >
            <LogOut className="h-4.5 w-4.5" />
            <span>Sair do Sistema (Logout)</span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
