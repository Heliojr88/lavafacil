import {
  AssinaturaGateway,
  AssinaturaMetodo,
  AssinaturaStatusPagamento,
  EmpresaPlan,
  EmpresaRecord,
} from '../types/lavafacil';

export interface PlanDefinition {
  id: EmpresaPlan;
  title: string;
  priceLabel: string;
  fullLabel: string;
  shortDesc: string;
}

export const PLAN_CATALOG: Record<EmpresaPlan, PlanDefinition> = {
  patio_organizado: {
    id: 'patio_organizado',
    title: 'Pátio Organizado',
    priceLabel: 'R$ 49,90/mês',
    fullLabel: 'Pátio Organizado - R$ 49,90/mês',
    shortDesc: 'Pátio por placa, equipe, comissões, alertas e financeiro simples.',
  },
  gestao_total: {
    id: 'gestao_total',
    title: 'Gestão Total Pro',
    priceLabel: 'R$ 79,90/mês',
    fullLabel: 'Gestão Total Pro - R$ 79,90/mês',
    shortDesc:
      'Tudo do Pátio + Estoque, Taxas de Maquininha, Previsão Mês a Mês e PDF.',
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
    normalized.includes('gestão total') ||
    normalized.includes('gestao total') ||
    normalized.includes('pro')
  ) {
    return 'gestao_total';
  }
  return 'patio_organizado';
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
    return dueStr < todayStr;
  }
  if (empresa.dueAt) {
    const dueAtMs = new Date(empresa.dueAt).getTime();
    if (!Number.isNaN(dueAtMs)) {
      return Date.now() > dueAtMs;
    }
  }
  return false;
}

export function getEmpresaPlanTitle(raw?: string | null): string {
  return PLAN_CATALOG[normalizeEmpresaPlan(raw)].title;
}

export function getEmpresaPlanPrice(raw?: string | null): string {
  return PLAN_CATALOG[normalizeEmpresaPlan(raw)].priceLabel;
}

export function getEmpresaPlanNumericPrice(raw?: string | null): number {
  return normalizeEmpresaPlan(raw) === 'gestao_total' ? 79.9 : 49.9;
}

export function getEmpresaPlanFullLabel(raw?: string | null): string {
  return PLAN_CATALOG[normalizeEmpresaPlan(raw)].fullLabel;
}

export function buildUpgradeWhatsAppUrl(params?: {
  empresaName?: string;
  userName?: string;
  featureName?: string;
}): string {
  const supportPhone = '5511999990000';
  const empresaPart = params?.empresaName
    ? ` do lava-jato "${params.empresaName}"`
    : '';
  const featurePart = params?.featureName
    ? ` para liberar "${params.featureName}" e todos os recursos Pro`
    : '';
  const userPart = params?.userName ? ` Sou ${params.userName}.` : '';
  const msg = encodeURIComponent(
    `Olá! Gostaria de fazer upgrade para o plano Gestão Total Pro (R$ 79,90/mês)${empresaPart}${featurePart}.${userPart}`
  );
  return `https://wa.me/${supportPhone}?text=${msg}`;
}
