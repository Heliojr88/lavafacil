import {
  AssinaturaGateway,
  AssinaturaMetodo,
  AssinaturaStatusPagamento,
  BillingCycle,
  EmpresaPlan,
  EmpresaRecord,
  PlanTierId,
  ShopSettings,
} from '../types/lavafacil';
import { buildSupportWhatsAppUrl } from '../data/legalInfo';

export interface PlanDefinition {
  id: EmpresaPlan;
  title: string;
  priceLabel: string;
  fullLabel: string;
  shortDesc: string;
}

export interface PlanTierDefinition {
  id: PlanTierId;
  basePlan: EmpresaPlan;
  title: string;
  audienceLabel: string;
  shortDesc: string;
  monthlyPrice: number;
  annualPrice: number;
  annualMonthlyEquivalent: number;
  monthlyPriceLabel: string;
  annualPriceLabel: string;
  annualMonthlyEquivalentLabel: string;
  annualSavingsLabel: string;
  userLimit: number | null;
  userLimitLabel: string;
  allowCaixa: boolean;
  allowRecepcionista: boolean;
  allowProModules: boolean;
  recommended: boolean;
  highlights: string[];
}

export interface PlanCapabilities {
  tier: PlanTierId;
  billingCycle: BillingCycle;
  maxActiveUsers: number | null;
  allowCaixa: boolean;
  allowRecepcionista: boolean;
  allowProFinanceiroEstoque: boolean;
}

export interface PlanComparisonRow {
  label: string;
  values: Record<
    PlanTierId,
    {
      text: string;
      included: boolean;
    }
  >;
}

export interface PlanComparisonCategory {
  id:
    | 'patio_os'
    | 'equipe_usuarios'
    | 'caixa_cobranca'
    | 'financeiro_estoque';
  title: string;
  rows: PlanComparisonRow[];
}

export const TRIAL_DAYS_DURATION = 7;

export const TIER_CATALOG: Record<PlanTierId, PlanTierDefinition> = {
  basico: {
    id: 'basico',
    basePlan: 'patio_organizado',
    title: 'Básico',
    audienceLabel: 'Entrada / Pátio enxuto',
    shortDesc:
      'Operação essencial de pátio por placa, controle da equipe e resumo do dia.',
    monthlyPrice: 59.9,
    annualPrice: 599,
    annualMonthlyEquivalent: 49.92,
    monthlyPriceLabel: 'R$ 59,90',
    annualPriceLabel: 'R$ 599,00',
    annualMonthlyEquivalentLabel: 'R$ 49,92',
    annualSavingsLabel: 'Economize R$ 119,80 (2 meses grátis)',
    userLimit: 2,
    userLimitLabel: 'Até 2 usuários',
    allowCaixa: false,
    allowRecepcionista: false,
    allowProModules: false,
    recommended: false,
    highlights: [
      'Até 2 usuários ativos (ex.: 1 Admin + 1 Lavador)',
      'Pátio ao vivo (Aguardando, Lavando, Pronto)',
      'Busca rápida pela placa e múltiplos serviços',
      'Alertas com cronômetro e comissões da equipe',
      'Resumo simples de entradas do dia',
    ],
  },
  intermediario: {
    id: 'intermediario',
    basePlan: 'patio_organizado',
    title: 'Intermediário',
    audienceLabel: 'Operação estruturada com Caixa',
    shortDesc:
      'Tudo do Básico + Frente de Caixa dedicada, turno de gaveta e aviso no WhatsApp.',
    monthlyPrice: 89.9,
    annualPrice: 899,
    annualMonthlyEquivalent: 74.92,
    monthlyPriceLabel: 'R$ 89,90',
    annualPriceLabel: 'R$ 899,00',
    annualMonthlyEquivalentLabel: 'R$ 74,92',
    annualSavingsLabel: 'Economize R$ 179,80 (2 meses grátis)',
    userLimit: 3,
    userLimitLabel: 'Até 3 usuários',
    allowCaixa: true,
    allowRecepcionista: false,
    allowProModules: false,
    recommended: true,
    highlights: [
      'Tudo do plano Básico incluído',
      'Até 3 usuários ativos (Admin + Lavador + Caixa)',
      'Frente de Caixa com abertura e fechamento de turno',
      'Recebimentos (Pix, Cartão e Dinheiro com troco)',
      'Senha do dono para autorizar desconto no balcão',
      'Aviso de veículo pronto para o cliente no WhatsApp',
    ],
  },
  completo: {
    id: 'completo',
    basePlan: 'gestao_total',
    title: 'Completo',
    audienceLabel: 'Escala / Multi-equipe sem gargalo',
    shortDesc:
      'Usuários ilimitados, Recepcionista, taxas de maquininha, Financeiro Completo, Estoque e PDF.',
    monthlyPrice: 129.9,
    annualPrice: 1299,
    annualMonthlyEquivalent: 108.25,
    monthlyPriceLabel: 'R$ 129,90',
    annualPriceLabel: 'R$ 1.299,00',
    annualMonthlyEquivalentLabel: 'R$ 108,25',
    annualSavingsLabel: 'Economize R$ 259,80 (2 meses grátis)',
    userLimit: null,
    userLimitLabel: 'Usuários ilimitados',
    allowCaixa: true,
    allowRecepcionista: true,
    allowProModules: true,
    recommended: false,
    highlights: [
      'Tudo do plano Intermediário incluído',
      'Usuários ilimitados (lavadores, recepção e caixas)',
      'Perfil Recepcionista com fila, direcionamento e alertas',
      'Taxas da maquininha (Pix, Débito e Crédito 1x–12x)',
      'Financeiro Completo com despesas e previsão mensal',
      'Controle de Estoque e Relatórios em PDF com CNPJ',
    ],
  },
};

export const TIER_LIST: PlanTierDefinition[] = [
  TIER_CATALOG.basico,
  TIER_CATALOG.intermediario,
  TIER_CATALOG.completo,
];

export const PLAN_COMPARISON_CATEGORIES: PlanComparisonCategory[] = [
  {
    id: 'patio_os',
    title: 'Pátio e Ordens de Serviço',
    rows: [
      {
        label: 'Fila do pátio (Aguardando, Lavando, Pronto)',
        values: {
          basico: { text: 'Incluído', included: true },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Busca por placa, cadastro rápido e múltiplos serviços',
        values: {
          basico: { text: 'Incluído', included: true },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Cronômetro ao vivo e alertas operacionais no pátio',
        values: {
          basico: { text: 'Incluído', included: true },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Direcionamento rápido de lavadores na entrada',
        values: {
          basico: { text: 'Pelo Admin', included: true },
          intermediario: { text: 'Pelo Admin', included: true },
          completo: { text: 'Admin + Recepção', included: true },
        },
      },
    ],
  },
  {
    id: 'equipe_usuarios',
    title: 'Equipe e Limite de Usuários',
    rows: [
      {
        label: 'Limite de usuários ativos por empresa',
        values: {
          basico: { text: 'Até 2 usuários', included: true },
          intermediario: { text: 'Até 3 usuários', included: true },
          completo: { text: 'Ilimitado', included: true },
        },
      },
      {
        label: 'Perfil Administrador e Lavador / Polidor',
        values: {
          basico: { text: 'Incluído', included: true },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Perfil Frente de Caixa dedicado',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Perfil Recepcionista (triagem, fila e WhatsApp lavadores)',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Não incluído', included: false },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Cálculo automático de comissões da equipe',
        values: {
          basico: { text: 'Incluído', included: true },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
    ],
  },
  {
    id: 'caixa_cobranca',
    title: 'Frente de Caixa e Cobrança',
    rows: [
      {
        label: 'Abertura e fechamento de turno de caixa',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Recebimentos (Pix, Cartão, Dinheiro e cálculo de troco)',
        values: {
          basico: { text: 'Simplificado', included: true },
          intermediario: { text: 'Caixa completo', included: true },
          completo: { text: 'Caixa + Taxas', included: true },
        },
      },
      {
        label: 'Senha do Administrador para autorizar descontos',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Aviso de veículo pronto para o cliente via WhatsApp',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Repasse de taxas de maquininha (Pix, Débito e 1x–12x)',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Não incluído', included: false },
          completo: { text: 'Incluído', included: true },
        },
      },
    ],
  },
  {
    id: 'financeiro_estoque',
    title: 'Financeiro e Estoque',
    rows: [
      {
        label: 'Entradas operacionais do dia e histórico básico',
        values: {
          basico: { text: 'Incluído', included: true },
          intermediario: { text: 'Incluído', included: true },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Lançamento de despesas, saídas e lucro líquido real',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Não incluído', included: false },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Previsão de recebimentos mês a mês no cartão',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Não incluído', included: false },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Controle de Estoque (mínimo/máximo e reposição)',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Não incluído', included: false },
          completo: { text: 'Incluído', included: true },
        },
      },
      {
        label: 'Relatórios executivos em PDF com CNPJ',
        values: {
          basico: { text: 'Não incluído', included: false },
          intermediario: { text: 'Não incluído', included: false },
          completo: { text: 'Incluído', included: true },
        },
      },
    ],
  },
];

// Mantém catálogo base para compatibilidade estrita com firestore.rules
export const PLAN_CATALOG: Record<EmpresaPlan, PlanDefinition> = {
  patio_organizado: {
    id: 'patio_organizado',
    title: 'Básico / Intermediário',
    priceLabel: 'A partir de R$ 59,90/mês',
    fullLabel: 'Básico (R$ 59,90/mês) ou Intermediário (R$ 89,90/mês)',
    shortDesc: 'Pátio por placa, equipe e Frente de Caixa (no Intermediário).',
  },
  gestao_total: {
    id: 'gestao_total',
    title: 'Completo',
    priceLabel: 'R$ 129,90/mês',
    fullLabel: 'Completo - R$ 129,90/mês',
    shortDesc:
      'Usuários ilimitados, Recepcionista, Estoque, Taxas 1x–12x, Financeiro Completo e PDF.',
  },
};

export const PLAN_LIST: PlanDefinition[] = [
  PLAN_CATALOG.patio_organizado,
  PLAN_CATALOG.gestao_total,
];

export const ASSINATURA_STATUS_OPTIONS: {
  id: AssinaturaStatusPagamento;
  label: string;
}[] = [
  { id: 'pago', label: 'Pago' },
  { id: 'pendente', label: 'Pendente' },
  { id: 'atrasado', label: 'Atrasado' },
  { id: 'isento', label: 'Isento' },
];

export const ASSINATURA_METODO_OPTIONS: {
  id: Exclude<AssinaturaMetodo, ''>;
  label: string;
}[] = [
  { id: 'pix', label: 'Pix' },
  { id: 'cartao_credito', label: 'Cartão de Crédito' },
  { id: 'boleto', label: 'Boleto' },
  { id: 'manual', label: 'Manual' },
];

export const ASSINATURA_GATEWAY_OPTIONS: {
  id: AssinaturaGateway;
  label: string;
}[] = [
  { id: 'manual', label: 'Manual' },
  { id: 'asaas', label: 'Asaas' },
  { id: 'mercadopago', label: 'Mercado Pago' },
  { id: 'stripe', label: 'Stripe' },
];

export function getAssinaturaStatusLabel(
  status?: AssinaturaStatusPagamento | string
): string {
  switch (status) {
    case 'pago':
      return 'Pago';
    case 'atrasado':
      return 'Atrasado';
    case 'isento':
      return 'Isento';
    default:
      return 'Pendente';
  }
}

export function getAssinaturaMetodoLabel(
  metodo?: AssinaturaMetodo | string
): string {
  switch (metodo) {
    case 'pix':
      return 'Pix';
    case 'cartao_credito':
      return 'Cartão de Crédito';
    case 'boleto':
      return 'Boleto';
    case 'manual':
      return 'Manual';
    default:
      return 'Não informado';
  }
}

export function getAssinaturaGatewayLabel(
  gateway?: AssinaturaGateway | string
): string {
  switch (gateway) {
    case 'asaas':
      return 'Asaas';
    case 'mercadopago':
      return 'Mercado Pago';
    case 'stripe':
      return 'Stripe';
    default:
      return 'Manual';
  }
}

export function normalizeEmpresaPlan(raw?: string | null): EmpresaPlan {
  if (!raw) return 'patio_organizado';
  const normalized = raw.trim().toLowerCase();
  if (
    normalized === 'gestao_total' ||
    normalized === 'completo' ||
    normalized.includes('gestão total') ||
    normalized.includes('gestao total') ||
    normalized.includes('pro')
  ) {
    return 'gestao_total';
  }
  return 'patio_organizado';
}

export function normalizePlanTier(raw?: string | null): PlanTierId {
  const norm = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (
    norm === 'completo' ||
    norm === 'gestao_total' ||
    norm.includes('gestao total') ||
    norm.includes('pro')
  ) {
    return 'completo';
  }
  if (norm === 'intermediario') {
    return 'intermediario';
  }
  return 'basico';
}

export function normalizeBillingCycle(raw?: string | null): BillingCycle {
  const norm = (raw || '').trim().toLowerCase();
  return norm === 'anual' ? 'anual' : 'mensal';
}

export function tierToBaseEmpresaPlan(tier: PlanTierId): EmpresaPlan {
  return tier === 'completo' ? 'gestao_total' : 'patio_organizado';
}

const PLAN_NOTES_TAG_RE = /\[Plano:\s*([^\]|]+)(?:\s*\|\s*Ciclo:\s*([^\]]+))?\]/i;
const TRIAL_NOTES_TAG_RE = /\[Trial:\s*(\d{4}-\d{2}-\d{2})\]/i;

export function parsePlanMetadataFromNotes(notes?: string | null): {
  tier?: PlanTierId;
  cycle?: BillingCycle;
  trialEndsAt?: string;
} {
  if (!notes) return {};
  const planMatch = notes.match(PLAN_NOTES_TAG_RE);
  const trialMatch = notes.match(TRIAL_NOTES_TAG_RE);
  return {
    tier: planMatch?.[1] ? normalizePlanTier(planMatch[1]) : undefined,
    cycle: planMatch?.[2] ? normalizeBillingCycle(planMatch[2]) : undefined,
    trialEndsAt: trialMatch?.[1] || undefined,
  };
}

export function stripPlanMetadataFromNotes(notes?: string | null): string {
  if (!notes) return '';
  return notes
    .replace(PLAN_NOTES_TAG_RE, '')
    .replace(TRIAL_NOTES_TAG_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildNotesWithPlanMetadata(params: {
  existingNotes?: string | null;
  tier: PlanTierId;
  cycle: BillingCycle;
  isTrial?: boolean;
  trialEndsAt?: string;
}): string {
  const baseClean = stripPlanMetadataFromNotes(params.existingNotes);
  const tierLabel = TIER_CATALOG[params.tier].title;
  const cycleLabel = params.cycle === 'anual' ? 'Anual' : 'Mensal';
  const parts: string[] = [];
  if (baseClean) parts.push(baseClean);
  parts.push(`[Plano: ${tierLabel} | Ciclo: ${cycleLabel}]`);
  if (params.isTrial && params.trialEndsAt && /^\d{4}-\d{2}-\d{2}$/.test(params.trialEndsAt)) {
    parts.push(`[Trial: ${params.trialEndsAt}]`);
  }
  return parts.join(' ').slice(0, 490);
}

export function resolveEmpresaPlanTier(
  empresa?: Pick<EmpresaRecord, 'plano' | 'internalNotes'> | null,
  shopSettings?: Pick<ShopSettings, 'planTier'> | null
): PlanTierId {
  if (empresa?.plano === 'gestao_total') {
    return 'completo';
  }
  const fromNotes = parsePlanMetadataFromNotes(empresa?.internalNotes);
  if (fromNotes.tier === 'basico' || fromNotes.tier === 'intermediario') {
    return fromNotes.tier;
  }
  if (
    shopSettings?.planTier === 'basico' ||
    shopSettings?.planTier === 'intermediario'
  ) {
    return shopSettings.planTier;
  }
  return 'basico';
}

export function resolveEmpresaBillingCycle(
  empresa?: Pick<EmpresaRecord, 'internalNotes'> | null,
  shopSettings?: Pick<ShopSettings, 'billingCycle'> | null
): BillingCycle {
  const fromNotes = parsePlanMetadataFromNotes(empresa?.internalNotes);
  if (fromNotes.cycle) return fromNotes.cycle;
  if (shopSettings?.billingCycle) return normalizeBillingCycle(shopSettings.billingCycle);
  return 'mensal';
}

export function resolveEmpresaTrialInfo(
  empresa?: Pick<EmpresaRecord, 'internalNotes' | 'dueDate' | 'assinaturaProximoVencimento'> | null,
  shopSettings?: Pick<ShopSettings, 'isTrial' | 'trialEndsAt'> | null
): {
  isTrial: boolean;
  trialEndsAt?: string;
  daysRemaining: number | null;
} {
  const fromNotes = parsePlanMetadataFromNotes(empresa?.internalNotes);
  const trialEndsAt =
    fromNotes.trialEndsAt ||
    (shopSettings?.isTrial && shopSettings?.trialEndsAt
      ? shopSettings.trialEndsAt
      : undefined);
  const isTrial = Boolean(fromNotes.trialEndsAt || shopSettings?.isTrial);
  if (!isTrial || !trialEndsAt || !/^\d{4}-\d{2}-\d{2}$/.test(trialEndsAt)) {
    return { isTrial: false, daysRemaining: null };
  }
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = trialEndsAt.split('-').map(Number);
  const endDate = new Date(y, m - 1, d);
  const diffDays = Math.ceil(
    (endDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );
  return {
    isTrial: true,
    trialEndsAt,
    daysRemaining: Math.max(0, diffDays),
  };
}

export function getPlanCapabilities(
  tier: PlanTierId,
  billingCycle: BillingCycle = 'mensal'
): PlanCapabilities {
  const def = TIER_CATALOG[tier];
  return {
    tier,
    billingCycle,
    maxActiveUsers: def.userLimit,
    allowCaixa: def.allowCaixa,
    allowRecepcionista: def.allowRecepcionista,
    allowProFinanceiroEstoque: def.allowProModules,
  };
}

export function getTierNumericPrice(
  tier: PlanTierId,
  cycle: BillingCycle = 'mensal'
): number {
  const def = TIER_CATALOG[tier];
  return cycle === 'anual' ? def.annualPrice : def.monthlyPrice;
}

export function getTierPriceLabel(
  tier: PlanTierId,
  cycle: BillingCycle = 'mensal'
): string {
  const def = TIER_CATALOG[tier];
  return cycle === 'anual'
    ? `${def.annualPriceLabel}/ano`
    : `${def.monthlyPriceLabel}/mês`;
}

export function isProPlan(raw?: string | null): boolean {
  return normalizeEmpresaPlan(raw) === 'gestao_total';
}

export function computeDueAtIsoFromYmd(ymd?: string | null): string | undefined {
  const clean = (ymd || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return undefined;
  const [y, m, d] = clean.split('-').map(Number);
  const endOfDay = new Date(y, m - 1, d, 23, 59, 59, 999);
  if (Number.isNaN(endOfDay.getTime())) return undefined;
  return endOfDay.toISOString();
}

export function computeRenewedDueDateYmd(
  currentDueYmd?: string | null,
  daysToAdd = 30
): string {
  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  let baseDate = new Date(todayMidnight.getTime());

  const clean = (currentDueYmd || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    if (!Number.isNaN(parsed.getTime()) && parsed >= todayMidnight) {
      baseDate = parsed;
    }
  }

  baseDate.setDate(baseDate.getDate() + daysToAdd);
  const yyyy = baseDate.getFullYear();
  const mm = String(baseDate.getMonth() + 1).padStart(2, '0');
  const dd = String(baseDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function isEmpresaExpired(empresa?: EmpresaRecord | null): boolean {
  if (!empresa) return false;
  if (empresa.assinaturaStatusPagamento === 'isento') return false;
  const dueStr = (
    empresa.assinaturaProximoVencimento ||
    empresa.dueDate ||
    ''
  ).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dueStr)) {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    if (dueStr < todayStr) return true;
  }
  if (empresa.dueAt) {
    const dueAtMs = new Date(empresa.dueAt).getTime();
    if (!Number.isNaN(dueAtMs)) {
      return Date.now() > dueAtMs;
    }
  }
  return false;
}

export function getEmpresaPlanTitle(
  raw?: string | null,
  empresa?: Pick<EmpresaRecord, 'plano' | 'internalNotes'> | null,
  shopSettings?: Pick<ShopSettings, 'planTier'> | null
): string {
  if (empresa || shopSettings) {
    const tier = resolveEmpresaPlanTier(
      empresa ?? (raw ? { plano: normalizeEmpresaPlan(raw) } : null),
      shopSettings
    );
    return TIER_CATALOG[tier].title;
  }
  const tier = normalizePlanTier(raw);
  return TIER_CATALOG[tier].title;
}

export function getEmpresaPlanPrice(
  raw?: string | null,
  empresa?: Pick<EmpresaRecord, 'plano' | 'internalNotes'> | null,
  shopSettings?: Pick<ShopSettings, 'planTier' | 'billingCycle'> | null
): string {
  const tier = empresa || shopSettings
    ? resolveEmpresaPlanTier(
        empresa ?? (raw ? { plano: normalizeEmpresaPlan(raw) } : null),
        shopSettings
      )
    : normalizePlanTier(raw);
  const cycle = resolveEmpresaBillingCycle(empresa, shopSettings);
  return getTierPriceLabel(tier, cycle);
}

export function getEmpresaPlanNumericPrice(
  raw?: string | null,
  empresa?: Pick<EmpresaRecord, 'plano' | 'internalNotes'> | null,
  shopSettings?: Pick<ShopSettings, 'planTier' | 'billingCycle'> | null
): number {
  const tier = empresa || shopSettings
    ? resolveEmpresaPlanTier(
        empresa ?? (raw ? { plano: normalizeEmpresaPlan(raw) } : null),
        shopSettings
      )
    : normalizePlanTier(raw);
  const cycle = resolveEmpresaBillingCycle(empresa, shopSettings);
  return getTierNumericPrice(tier, cycle);
}

export function getEmpresaPlanFullLabel(
  raw?: string | null,
  empresa?: Pick<EmpresaRecord, 'plano' | 'internalNotes'> | null,
  shopSettings?: Pick<ShopSettings, 'planTier' | 'billingCycle'> | null
): string {
  const tier = empresa || shopSettings
    ? resolveEmpresaPlanTier(
        empresa ?? (raw ? { plano: normalizeEmpresaPlan(raw) } : null),
        shopSettings
      )
    : normalizePlanTier(raw);
  const cycle = resolveEmpresaBillingCycle(empresa, shopSettings);
  return `${TIER_CATALOG[tier].title} — ${getTierPriceLabel(tier, cycle)}`;
}

export function buildUpgradeWhatsAppUrl(params?: {
  empresaName?: string;
  userName?: string;
  featureName?: string;
  targetTier?: PlanTierId;
  billingCycle?: BillingCycle;
}): string {
  const tier = params?.targetTier || 'completo';
  const cycle = params?.billingCycle || 'mensal';
  const tierDef = TIER_CATALOG[tier];
  const priceLabel = getTierPriceLabel(tier, cycle);
  const cycleNote = cycle === 'anual' ? ' (ciclo Anual — 2 meses grátis)' : '';
  const empresaPart = params?.empresaName
    ? ` do lava-jato "${params.empresaName}"`
    : '';
  const featurePart = params?.featureName
    ? ` para liberar "${params.featureName}"`
    : '';
  const userPart = params?.userName ? ` Sou ${params.userName}.` : '';
  return buildSupportWhatsAppUrl(
    `Olá! Gostaria de migrar para o plano ${tierDef.title} (${priceLabel}${cycleNote})${empresaPart}${featurePart}.${userPart}`
  );
}
