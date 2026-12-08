import { EmpresaPlan } from '../types/lavafacil';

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
