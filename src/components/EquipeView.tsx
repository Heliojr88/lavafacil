import React, { useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Edit3,
  KeyRound,
  Lock,
  Phone,
  Plus,
  Trash2,
  Unlock,
  User,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatCurrencyBRL, formatPhoneDisplay } from '../data/fipeCatalog';
import { StaffMember, StaffRole } from '../types/lavafacil';
import { normalizeUsername } from '../utils/auth';
import { BottomSheet } from './BottomSheet';

export function EquipeView() {
  const {
    state,
    isAdmin,
    addStaffMember,
    updateStaffMember,
    deleteStaffMember,
    toggleStaffStatus,
    toggleStaffAccess,
    showToast,
  } = useLavaFacil();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffRole>('Lavador');
  const [perfil, setPerfil] = useState<'funcionario' | 'caixa' | 'admin'>(
    'funcionario'
  );
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [accessEnabled, setAccessEnabled] = useState(true);
  const [paymentNote, setPaymentNote] = useState('');
  const [commissionPct, setCommissionPct] = useState('15');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  if (!isAdmin) return null;

  const openCreateSheet = () => {
    setEditingMember(null);
    setName('');
    setRole('Lavador');
    setPerfil('funcionario');
    setPhone('');
    setEmail('');
    setUsername('');
    setPassword('123456');
    setAccessEnabled(true);
    setPaymentNote('');
    setCommissionPct('15');
    setFormError('');
    setIsSaving(false);
    setSheetOpen(true);
  };

  const openEditSheet = (member: StaffMember) => {
    setEditingMember(member);
    setName(member.name);
    setRole(member.role);
    setPerfil(member.perfil || 'funcionario');
    setPhone(member.phone);
    setEmail(member.email);
    setUsername(member.username);
    setPassword('');
    setAccessEnabled(member.accessEnabled);
    setPaymentNote(member.paymentNote);
    setCommissionPct(String(member.defaultCommissionPercent));
    setFormError('');
    setIsSaving(false);
    setSheetOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError('');

    if (!name.trim() || !phone.trim()) {
      setFormError('Informe o nome e o telefone do funcionário.');
      return;
    }

    const comm = Math.max(0, Math.min(100, Number(commissionPct) || 0));
    setIsSaving(true);

    try {
      if (editingMember) {
        const res = await updateStaffMember({
          id: editingMember.id,
          name,
          role,
          perfil,
          phone,
          email,
          username,
          accessEnabled,
          paymentNote: paymentNote || 'A combinar',
          defaultCommissionPercent: comm,
        });
        if (!res.ok) {
          setFormError(res.error || 'Erro ao salvar.');
          return;
        }
        setSheetOpen(false);
      } else {
        if (!username.trim()) {
          setFormError('Defina o usuário de acesso para login.');
          return;
        }
        const res = await addStaffMember({
          name,
          role,
          perfil,
          phone,
          email,
          username,
          password,
          accessEnabled,
          paymentNote: paymentNote || 'A combinar',
          defaultCommissionPercent: comm,
        });
        if (!res.ok) {
          setFormError(res.error || 'Erro ao cadastrar.');
          return;
        }
        setSheetOpen(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingMember && !username) {
      const firstWord = normalizeUsername(val.split(' ')[0] || '');
      if (firstWord.length >= 2) {
        // Keep suggested username helpful only when user hasn't typed one manually
      }
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Equipe do Lava-Jato
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isAdmin
              ? 'Gerencie funções, acessos ao sistema e comissões'
              : 'Quem está trabalhando hoje no pátio'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateSheet}
            className="flex min-h-[46px] items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white transition-colors hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Funcionário</span>
          </button>
        )}
      </div>

      {/* Staff cards */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {state.staff.map((member) => {
          const isActive = member.status === 'Ativo';
          const memberOrders = state.orders.filter(
            (o) => o.staffId === member.id
          );
          const completedCount = memberOrders.filter(
            (o) => o.status === 'Concluído'
          ).length;
          const activeCount = memberOrders.filter(
            (o) => o.status !== 'Concluído'
          ).length;

          const totalCommission = memberOrders
            .filter((o) => o.status === 'Concluído' && o.commissionPaid)
            .reduce(
              (sum, o) =>
                sum +
                Math.round(o.price * (o.commissionPercent / 100) * 100) / 100,
              0
            );

          return (
            <article
              key={member.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <User className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                        {member.name}
                      </h3>
                      <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
                        {member.role}
                        {isAdmin ? ` · @${member.username}` : ''}
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          member.perfil === 'caixa'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : member.perfil === 'admin'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {member.perfil === 'caixa'
                          ? 'Acesso: Caixa'
                          : member.perfil === 'admin'
                          ? 'Acesso: Administrador'
                          : 'Acesso: Funcionário'}
                      </span>
                    </div>
                  </div>

                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => toggleStaffStatus(member.id)}
                      className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                        isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {isActive ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Coffee className="h-3.5 w-3.5" />
                      )}
                      <span>{member.status}</span>
                    </button>
                  ) : (
                    <span
                      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                        isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {isActive ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Coffee className="h-3.5 w-3.5" />
                      )}
                      <span>{member.status}</span>
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-mono-num">
                      {formatPhoneDisplay(member.phone)}
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <p>
                        Comissão:{' '}
                        <strong className="font-mono-num text-slate-800 dark:text-slate-200">
                          {member.defaultCommissionPercent > 0
                            ? `${member.defaultCommissionPercent}% por serviço`
                            : '0% (diária fixa)'}
                        </strong>
                      </p>
                      <p>
                        Combinado:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {member.paymentNote}
                        </strong>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Metrics row */}
              <div
                className={`grid gap-2 border-t border-slate-100 pt-3 text-center dark:border-slate-800 ${
                  isAdmin ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                <div>
                  <p className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                    {activeCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    No pátio
                  </p>
                </div>
                <div>
                  <p className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                    {completedCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Concluídos
                  </p>
                </div>
                {isAdmin && (
                  <div>
                    <p className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrencyBRL(totalCommission)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Comissões
                    </p>
                  </div>
                )}
              </div>

              {/* Admin-only controls: Access toggle, Edit, Delete */}
              {isAdmin && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => toggleStaffAccess(member.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                      member.accessEnabled
                        ? 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                        : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
                    }`}
                  >
                    {member.accessEnabled ? (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        <span>Acesso liberado</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>Acesso bloqueado</span>
                      </>
                    )}
                  </button>

                  {confirmDeleteId === member.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          deleteStaffMember(member.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[38px] rounded-xl bg-rose-600 px-3 text-xs font-bold text-white"
                      >
                        Confirmar exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[38px] rounded-xl border border-slate-300 px-2.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditSheet(member)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (state.staff.length <= 1) {
                            showToast(
                              'Mantenha pelo menos um funcionário na lista.',
                              'warning'
                            );
                            return;
                          }
                          setConfirmDeleteId(member.id);
                        }}
                        aria-label={`Excluir ${member.name}`}
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Add / Edit Staff BottomSheet (Admin Only) */}
      {isAdmin && (
        <BottomSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={editingMember ? 'Editar Funcionário' : 'Cadastrar Funcionário'}
          subtitle={
            editingMember
              ? `Atualize os dados e o acesso de ${editingMember.name}`
              : 'Defina dados da equipe, usuário de acesso e senha inicial'
          }
        >
          <form onSubmit={handleSaveStaff} className="space-y-4">
            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
                {formError}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nome completo *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ex: Marcos Vinícius"
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Função operacional
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  ['Lavador', 'Polidor', 'Atendimento / Caixa'] as StaffRole[]
                ).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRole(r);
                      if (r === 'Atendimento / Caixa' && !editingMember) {
                        setPerfil('caixa');
                        setCommissionPct('0');
                      }
                    }}
                    className={`min-h-[46px] rounded-xl border px-2 text-xs font-bold transition-colors ${
                      role === r
                        ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Perfil de acesso no sistema *
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'funcionario' as const,
                      label: 'Funcionário',
                      hint: 'Pátio e lavagens',
                    },
                    {
                      id: 'caixa' as const,
                      label: 'Caixa',
                      hint: 'Receber e resumo',
                    },
                    {
                      id: 'admin' as const,
                      label: 'Administrador',
                      hint: 'Acesso completo',
                    },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPerfil(opt.id)}
                    className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors ${
                      perfil === opt.id
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span className="text-xs font-bold">{opt.label}</span>
                    <span
                      className={`text-[10px] ${
                        perfil === opt.id
                          ? 'text-emerald-100 dark:text-slate-900'
                          : 'text-slate-400 dark:text-slate-400'
                      }`}
                    >
                      {opt.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Telefone *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-0000"
                  className="font-mono-num w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Comissão (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={commissionPct}
                  onChange={(e) => setCommissionPct(e.target.value)}
                  placeholder="Ex: 30 ou 0"
                  className="font-mono-num w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Use 0% se for diária fixa.
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Observação de diária ou pagamento
              </label>
              <input
                type="text"
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                placeholder="Ex: Diária R$ 90 + 15% por carro"
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {/* System Access Credentials */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/70">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  <KeyRound className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <span>Acesso ao Sistema</span>
                </span>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={accessEnabled}
                    onChange={(e) => setAccessEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-sky-600"
                  />
                  <span>Acesso liberado</span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Usuário de acesso *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingMember)}
                    value={username}
                    onChange={(e) =>
                      setUsername(normalizeUsername(e.target.value))
                    }
                    placeholder="Ex: marcos"
                    className="font-mono-num w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {editingMember
                      ? 'Login vinculado à conta Firebase Auth.'
                      : 'Login simples (sem precisar digitar e-mail).'}
                  </p>
                </div>

                {!editingMember ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Senha inicial *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="font-mono-num w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                ) : (
                  <div className="flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                    O funcionário altera a própria senha em Meu Perfil &gt; Senha.
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  E-mail de contato (opcional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="funcionario@lavafacil.app"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-sky-600 px-5 text-base font-bold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-500 dark:text-slate-950"
            >
              {isSaving
                ? 'Criando acesso...'
                : editingMember
                ? 'Salvar Alterações'
                : 'Cadastrar Funcionário'}
            </button>
          </form>
        </BottomSheet>
      )}
    </div>
  );
}
