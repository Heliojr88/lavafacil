import crypto from 'node:crypto';
import type { Request } from 'express';
import { Timestamp } from 'firebase-admin/firestore';
import { getFirebaseAdminServices } from './firebaseAdmin.ts';

export type ServerPlanId = 'patio_organizado' | 'gestao_total';
export type ServerPlanTier = 'basico' | 'intermediario' | 'completo';
export type ServerBillingCycle = 'mensal' | 'anual';
export type ServerMetodoId = 'pix' | 'cartao_credito' | 'boleto' | 'manual';

export interface ServerPlanInfo {
  id: ServerPlanId;
  shortTitle: string;
  checkoutTitle: string;
  unitPrice: number;
  priceLabel: string;
}

export interface ServerTierInfo {
  tier: ServerPlanTier;
  basePlan: ServerPlanId;
  shortTitle: string;
  monthlyPrice: number;
  annualPrice: number;
}

export const SERVER_TIER_CATALOG: Record<ServerPlanTier, ServerTierInfo> = {
  basico: {
    tier: 'basico',
    basePlan: 'patio_organizado',
    shortTitle: 'Básico',
    monthlyPrice: 59.9,
    annualPrice: 599,
  },
  intermediario: {
    tier: 'intermediario',
    basePlan: 'patio_organizado',
    shortTitle: 'Intermediário',
    monthlyPrice: 89.9,
    annualPrice: 899,
  },
  completo: {
    tier: 'completo',
    basePlan: 'gestao_total',
    shortTitle: 'Completo',
    monthlyPrice: 129.9,
    annualPrice: 1299,
  },
};

export const SERVER_PLAN_CATALOG: Record<ServerPlanId, ServerPlanInfo> = {
  patio_organizado: {
    id: 'patio_organizado',
    shortTitle: 'Básico / Intermediário',
    checkoutTitle: 'LavaFácil — Plano Básico (30 dias)',
    unitPrice: 59.9,
    priceLabel: 'A partir de R$ 59,90/mês',
  },
  gestao_total: {
    id: 'gestao_total',
    shortTitle: 'Completo',
    checkoutTitle: 'LavaFácil — Plano Completo (30 dias)',
    unitPrice: 129.9,
    priceLabel: 'R$ 129,90/mês',
  },
};

const OPERATOR_CNPJ = '59.242.686/0001-70';
const MP_API_BASE = 'https://api.mercadopago.com';
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_PAYMENT_ID_RE = /^\d{1,30}$/;

export function parseStrictPlanId(raw: unknown): ServerPlanId | null {
  if (raw === 'patio_organizado' || raw === 'gestao_total') {
    return raw;
  }
  return null;
}

export function parseStrictPlanTier(raw: unknown): ServerPlanTier | null {
  if (raw === 'basico' || raw === 'intermediario' || raw === 'completo') {
    return raw;
  }
  if (raw === 'patio_organizado') return 'basico';
  if (raw === 'gestao_total') return 'completo';
  return null;
}

export function parseStrictBillingCycle(raw: unknown): ServerBillingCycle {
  return raw === 'anual' ? 'anual' : 'mensal';
}

export function tierToBasePlanId(tier: ServerPlanTier): ServerPlanId {
  return tier === 'completo' ? 'gestao_total' : 'patio_organizado';
}

function resolveTierPricing(tier: ServerPlanTier, cycle: ServerBillingCycle) {
  const meta = SERVER_TIER_CATALOG[tier];
  const isAnual = cycle === 'anual';
  const daysAdded = isAnual ? 365 : 30;
  const unitPrice = isAnual ? meta.annualPrice : meta.monthlyPrice;
  const cycleLabel = isAnual ? 'Anual' : 'Mensal';
  const checkoutTitle = `LavaFácil — Plano ${meta.shortTitle} ${cycleLabel} (${daysAdded} dias)`;
  return {
    meta,
    tier,
    cycle,
    basePlan: meta.basePlan,
    daysAdded,
    unitPrice,
    cycleLabel,
    checkoutTitle,
  };
}

const PLAN_NOTES_TAG_RE = /\[Plano:\s*([^\]|]+)(?:\s*\|\s*Ciclo:\s*([^\]]+))?\]/i;
const TRIAL_NOTES_TAG_RE = /\[Trial:\s*(\d{4}-\d{2}-\d{2})\]/i;

function buildCleanInternalNotesWithPlan(
  existingNotes: unknown,
  tier: ServerPlanTier,
  cycle: ServerBillingCycle
): string {
  const raw = typeof existingNotes === 'string' ? existingNotes : '';
  const cleaned = raw
    .replace(PLAN_NOTES_TAG_RE, '')
    .replace(TRIAL_NOTES_TAG_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const tierTitle = SERVER_TIER_CATALOG[tier].shortTitle;
  const cycleLabel = cycle === 'anual' ? 'Anual' : 'Mensal';
  const tag = `[Plano: ${tierTitle} | Ciclo: ${cycleLabel}]`;
  return (cleaned ? `${cleaned} ${tag}` : tag).slice(0, 490);
}

export function isValidTenantId(raw: unknown): raw is string {
  return typeof raw === 'string' && VALID_ID_RE.test(raw);
}

export function getMercadoPagoConfig() {
  const accessToken = (process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  const webhookSecret = (process.env.MERCADOPAGO_WEBHOOK_SECRET || '').trim();
  const configuredWebhookUrl = (
    process.env.MERCADOPAGO_WEBHOOK_URL || ''
  ).trim();
  const sandboxEnv = (process.env.MERCADOPAGO_SANDBOX || '').trim().toLowerCase();
  const isSandbox =
    sandboxEnv === 'true' ||
    (sandboxEnv !== 'false' && accessToken.startsWith('TEST-'));

  return {
    isConfigured: Boolean(accessToken),
    accessToken,
    webhookSecret,
    configuredWebhookUrl,
    isSandbox,
  };
}

export function resolveAppBaseUrl(req?: Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/\s]+/i.test(envUrl)) {
    return envUrl;
  }
  if (req) {
    const forwardedProto = req
      .header('x-forwarded-proto')
      ?.split(',')[0]
      ?.trim();
    const proto =
      forwardedProto === 'https' || forwardedProto === 'http'
        ? forwardedProto
        : req.protocol || 'http';
    const host = (req.header('x-forwarded-host') || req.get('host') || '')
      .split(',')[0]
      ?.trim();
    if (host && /^[a-zA-Z0-9.:-]+$/.test(host)) {
      return `${proto}://${host}`;
    }
  }
  return 'http://localhost:3000';
}

function getTodayYmdBrazil(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function computeRenewedDueDateYmdServer(
  currentDueYmd?: string | null,
  daysToAdd = 30
): string {
  const todayYmd = getTodayYmdBrazil();
  let baseYmd = todayYmd;

  const clean = (currentDueYmd || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean) && clean >= todayYmd) {
    baseYmd = clean;
  }

  const [y, m, d] = baseYmd.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d + daysToAdd));
  const yyyy = utcDate.getUTCFullYear();
  const mm = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function computeDueAtTimestampFromYmd(ymd: string): Timestamp {
  const isoEndOfDayBrt = `${ymd}T23:59:59.999-03:00`;
  const date = new Date(isoEndOfDayBrt);
  return Timestamp.fromDate(date);
}

function mapMpPaymentMethod(
  paymentTypeId?: string,
  paymentMethodId?: string
): ServerMetodoId {
  const pType = (paymentTypeId || '').toLowerCase();
  const pMethod = (paymentMethodId || '').toLowerCase();

  if (pMethod === 'pix' || pType === 'bank_transfer') {
    return 'pix';
  }
  if (
    pType === 'ticket' ||
    pType === 'atm' ||
    pMethod.includes('bolbradesco') ||
    pMethod.includes('pec')
  ) {
    return 'boleto';
  }
  if (
    pType === 'credit_card' ||
    pType === 'debit_card' ||
    pType === 'prepaid_card'
  ) {
    return 'cartao_credito';
  }
  return 'manual';
}

function parseExternalReference(ref?: string | null): {
  empresaId: string | null;
  planId: ServerPlanId | null;
  planTier: ServerPlanTier | null;
  billingCycle: ServerBillingCycle;
} {
  if (!ref || typeof ref !== 'string') {
    return {
      empresaId: null,
      planId: null,
      planTier: null,
      billingCycle: 'mensal',
    };
  }
  if (ref.startsWith('lf:')) {
    const parts = ref.split(':');
    const emp = parts[1] || '';
    const third = parts[2] || '';
    const fourth = parts[3] || '';
    const tier = parseStrictPlanTier(third);
    const planId = parseStrictPlanId(third) || (tier ? tierToBasePlanId(tier) : null);
    const billingCycle = parseStrictBillingCycle(fourth);
    return {
      empresaId: isValidTenantId(emp) ? emp : null,
      planId,
      planTier: tier,
      billingCycle,
    };
  }
  return {
    empresaId: null,
    planId: null,
    planTier: null,
    billingCycle: 'mensal',
  };
}

export function verifyMercadoPagoWebhookSignature(params: {
  xSignature?: string;
  xRequestId?: string;
  dataId?: string;
  secret: string;
}): boolean {
  const { xSignature, xRequestId, dataId, secret } = params;
  if (!xSignature || !secret) return false;

  let ts = '';
  let v1 = '';
  for (const part of xSignature.split(',')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 'ts') ts = val;
    if (key === 'v1') v1 = val;
  }

  if (!/^\d+$/.test(ts) || !/^[a-fA-F0-9]{64}$/.test(v1)) {
    return false;
  }

  const normalizedDataId = (dataId || '').trim().toLowerCase();
  let manifest = '';
  if (normalizedDataId) {
    manifest += `id:${normalizedDataId};`;
  }
  if (xRequestId && xRequestId.trim()) {
    manifest += `request-id:${xRequestId.trim()};`;
  }
  manifest += `ts:${ts};`;

  const computedHex = crypto
    .createHmac('sha256', secret)
    .update(manifest)
    .digest('hex');

  const expectedBuf = Buffer.from(computedHex, 'hex');
  const receivedBuf = Buffer.from(v1.toLowerCase(), 'hex');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export interface CreatePreferenceInput {
  empresaId: string;
  empresaNome: string;
  empresaEmail?: string;
  nomeDono?: string;
  planId: ServerPlanId;
  planTier?: ServerPlanTier;
  billingCycle?: ServerBillingCycle;
  initiatedByUid: string;
  appBaseUrl: string;
}

export interface CreatePreferenceResult {
  preferenceId: string;
  checkoutUrl: string;
  initPoint: string;
  sandboxInitPoint: string;
  sandbox: boolean;
  planId: ServerPlanId;
  planTier: ServerPlanTier;
  billingCycle: ServerBillingCycle;
  planTitle: string;
  amount: number;
}

export async function createMercadoPagoPreference(
  input: CreatePreferenceInput
): Promise<CreatePreferenceResult> {
  const cfg = getMercadoPagoConfig();
  if (!cfg.isConfigured) {
    throw new Error(
      'Mercado Pago não configurado no servidor (defina MERCADOPAGO_ACCESS_TOKEN nas variáveis de ambiente).'
    );
  }

  const resolvedTier: ServerPlanTier =
    input.planTier ||
    (input.planId === 'gestao_total' ? 'completo' : 'basico');
  const resolvedCycle: ServerBillingCycle = input.billingCycle || 'mensal';
  const pricing = resolveTierPricing(resolvedTier, resolvedCycle);

  const baseUrl = input.appBaseUrl.replace(/\/+$/, '');
  const isHttps = baseUrl.startsWith('https://');
  const webhookUrl =
    cfg.configuredWebhookUrl || (isHttps ? `${baseUrl}/api/mercadopago/webhook` : '');

  const backQuery = `empresaId=${encodeURIComponent(
    input.empresaId
  )}&plan=${encodeURIComponent(pricing.basePlan)}&tier=${encodeURIComponent(
    pricing.tier
  )}&cycle=${encodeURIComponent(pricing.cycle)}`;

  const payerEmail =
    input.empresaEmail && input.empresaEmail.includes('@')
      ? input.empresaEmail.trim()
      : undefined;

  const payload: Record<string, unknown> = {
    items: [
      {
        id: `${pricing.tier}_${pricing.cycle}`,
        title: pricing.checkoutTitle,
        description: `Assinatura ${pricing.cycleLabel.toLowerCase()} LavaFácil (${pricing.meta.shortTitle}) para ${input.empresaNome}`.slice(
          0,
          250
        ),
        category_id: 'services',
        quantity: 1,
        currency_id: 'BRL',
        unit_price: pricing.unitPrice,
      },
    ],
    payer: {
      name: (input.nomeDono || input.empresaNome || 'Proprietário').slice(
        0,
        120
      ),
      ...(payerEmail ? { email: payerEmail } : {}),
    },
    external_reference: `lf:${input.empresaId}:${pricing.tier}:${pricing.cycle}`,
    metadata: {
      empresa_id: input.empresaId,
      plan: pricing.basePlan,
      plan_tier: pricing.tier,
      billing_cycle: pricing.cycle,
      initiated_by_uid: input.initiatedByUid,
      operator_cnpj: OPERATOR_CNPJ,
    },
    back_urls: {
      success: `${baseUrl}/?mp_status=success&${backQuery}`,
      pending: `${baseUrl}/?mp_status=pending&${backQuery}`,
      failure: `${baseUrl}/?mp_status=failure&${backQuery}`,
    },
    ...(isHttps ? { auto_return: 'approved' } : {}),
    ...(webhookUrl.startsWith('https://')
      ? { notification_url: webhookUrl }
      : {}),
    statement_descriptor: 'LAVAFACIL',
  };

  const response = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    init_point?: string;
    sandbox_init_point?: string;
    message?: string;
    error?: string;
  };

  if (!response.ok || !data.id) {
    throw new Error(
      data.message ||
        data.error ||
        `Erro ao criar preferência no Mercado Pago (HTTP ${response.status}).`
    );
  }

  const initPoint = data.init_point || '';
  const sandboxInitPoint = data.sandbox_init_point || initPoint;
  const checkoutUrl = cfg.isSandbox ? sandboxInitPoint : initPoint;

  if (!checkoutUrl) {
    throw new Error(
      'Mercado Pago não retornou URL de checkout (init_point).'
    );
  }

  return {
    preferenceId: data.id,
    checkoutUrl,
    initPoint,
    sandboxInitPoint,
    sandbox: cfg.isSandbox,
    planId: pricing.basePlan,
    planTier: pricing.tier,
    billingCycle: pricing.cycle,
    planTitle: `${pricing.meta.shortTitle} (${pricing.cycleLabel})`,
    amount: pricing.unitPrice,
  };
}

interface MercadoPagoPaymentApiResponse {
  id?: number | string;
  status?: string;
  status_detail?: string;
  currency_id?: string;
  transaction_amount?: number;
  payment_type_id?: string;
  payment_method_id?: string;
  date_approved?: string | null;
  date_created?: string | null;
  external_reference?: string | null;
  metadata?: {
    empresa_id?: string;
    plan?: string;
    plan_tier?: string;
    billing_cycle?: string;
  };
}

export interface ProcessPaymentResult {
  ok: boolean;
  processed: boolean;
  alreadyProcessed?: boolean;
  status: string;
  statusDetail?: string;
  empresaId?: string;
  planId?: ServerPlanId;
  planTier?: ServerPlanTier;
  billingCycle?: ServerBillingCycle;
  newDueDate?: string;
  method?: ServerMetodoId;
  amount?: number;
  message: string;
}

async function fetchMercadoPagoPayment(
  paymentId: string,
  accessToken: string
): Promise<MercadoPagoPaymentApiResponse> {
  if (!VALID_PAYMENT_ID_RE.test(paymentId)) {
    throw new Error('Identificador de pagamento inválido.');
  }

  const res = await fetch(`${MP_API_BASE}/v1/payments/${paymentId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(
      errBody.message ||
        `Falha ao consultar pagamento ${paymentId} no Mercado Pago (HTTP ${res.status}).`
    );
  }

  return (await res.json()) as MercadoPagoPaymentApiResponse;
}

export async function processMercadoPagoPaymentById(
  paymentIdRaw: string,
  expectedEmpresaId?: string
): Promise<ProcessPaymentResult> {
  const paymentId = String(paymentIdRaw || '').trim();
  if (!VALID_PAYMENT_ID_RE.test(paymentId)) {
    return {
      ok: false,
      processed: false,
      status: 'invalid_id',
      message: 'ID de pagamento do Mercado Pago inválido.',
    };
  }

  const cfg = getMercadoPagoConfig();
  if (!cfg.isConfigured) {
    throw new Error('MERCADOPAGO_ACCESS_TOKEN não configurado.');
  }

  const payment = await fetchMercadoPagoPayment(paymentId, cfg.accessToken);
  const fromRef = parseExternalReference(payment.external_reference);
  const metaEmp = payment.metadata?.empresa_id;
  const metaPlan = payment.metadata?.plan;
  const metaTier = payment.metadata?.plan_tier;
  const metaCycle = payment.metadata?.billing_cycle;

  const empresaId = isValidTenantId(metaEmp)
    ? metaEmp
    : fromRef.empresaId;
  const planTier: ServerPlanTier =
    parseStrictPlanTier(metaTier) ||
    fromRef.planTier ||
    parseStrictPlanTier(metaPlan) ||
    'basico';
  const billingCycle: ServerBillingCycle =
    metaCycle !== undefined
      ? parseStrictBillingCycle(metaCycle)
      : fromRef.billingCycle;
  const planId: ServerPlanId =
    parseStrictPlanId(metaPlan) ||
    fromRef.planId ||
    tierToBasePlanId(planTier);

  if (!empresaId) {
    return {
      ok: false,
      processed: false,
      status: payment.status || 'missing_tenant',
      message: 'Pagamento sem vínculo de empresaId válido.',
    };
  }

  if (expectedEmpresaId && empresaId !== expectedEmpresaId) {
    return {
      ok: false,
      processed: false,
      status: 'forbidden_tenant',
      message: 'Pagamento não pertence à empresa informada.',
    };
  }

  const mpStatus = (payment.status || 'unknown').toLowerCase();
  if (mpStatus !== 'approved') {
    return {
      ok: true,
      processed: false,
      status: mpStatus,
      statusDetail: payment.status_detail,
      empresaId,
      planId,
      planTier,
      billingCycle,
      message:
        mpStatus === 'pending' || mpStatus === 'in_process'
          ? 'Pagamento ainda aguardando compensação no Mercado Pago.'
          : `Pagamento com status "${mpStatus}" no Mercado Pago.`,
    };
  }

  const pricing = resolveTierPricing(planTier, billingCycle);
  const paidAmount = Number(payment.transaction_amount || 0);
  if (
    payment.currency_id !== 'BRL' ||
    !Number.isFinite(paidAmount) ||
    paidAmount + 0.01 < pricing.unitPrice
  ) {
    return {
      ok: false,
      processed: false,
      status: 'amount_mismatch',
      empresaId,
      planId,
      planTier,
      billingCycle,
      amount: paidAmount,
      message: 'Valor ou moeda do pagamento não corresponde ao plano selecionado.',
    };
  }

  const mappedMethod = mapMpPaymentMethod(
    payment.payment_type_id,
    payment.payment_method_id
  );
  const paidAtIso = payment.date_approved || new Date().toISOString();

  const { db } = getFirebaseAdminServices();
  const paymentDocRef = db.collection('pagamentos_mp').doc(`mp_${paymentId}`);
  const empresaDocRef = db.collection('empresas').doc(empresaId);
  const configDocRef = db.collection('empresa_config').doc(empresaId);

  const txResult = await db.runTransaction(async (tx) => {
    const [paymentSnap, empresaSnap, configSnap] = await Promise.all([
      tx.get(paymentDocRef),
      tx.get(empresaDocRef),
      tx.get(configDocRef),
    ]);

    if (paymentSnap.exists && paymentSnap.data()?.processed === true) {
      const existingData = paymentSnap.data() || {};
      return {
        alreadyProcessed: true,
        newDueDate: String(existingData.newDueDate || ''),
        notFound: false,
      };
    }

    if (!empresaSnap.exists) {
      return {
        alreadyProcessed: false,
        newDueDate: '',
        notFound: true,
      };
    }

    const empresaData = empresaSnap.data() || {};
    const currentDueYmd = String(
      empresaData.assinaturaProximoVencimento || empresaData.dueDate || ''
    );
    const newDueDate = computeRenewedDueDateYmdServer(
      currentDueYmd,
      pricing.daysAdded
    );
    const newDueAt = computeDueAtTimestampFromYmd(newDueDate);
    const nowIso = new Date().toISOString();

    const prevPaymentHistory = Array.isArray(empresaData.paymentHistory)
      ? empresaData.paymentHistory
      : [];
    const prevAssinaturaHist = Array.isArray(empresaData.historicoAssinatura)
      ? empresaData.historicoAssinatura
      : [];

    const entryId = `mp-${paymentId}`;
    const alreadyInHist = prevAssinaturaHist.some(
      (item: Record<string, unknown>) => item?.id === entryId
    );

    const nextPaymentHistory = alreadyInHist
      ? prevPaymentHistory.slice(0, 50)
      : [
          {
            id: entryId,
            paidAt: paidAtIso,
            plan: pricing.basePlan,
            amount: paidAmount,
            daysAdded: pricing.daysAdded,
            newDueDate,
            note: `Mercado Pago (${mappedMethod.toUpperCase()}) · ${pricing.meta.shortTitle} ${pricing.cycleLabel} #${paymentId}`,
          },
          ...prevPaymentHistory,
        ].slice(0, 50);

    const nextAssinaturaHist = alreadyInHist
      ? prevAssinaturaHist.slice(0, 50)
      : [
          {
            id: entryId,
            dataPagamento: paidAtIso,
            valor: paidAmount,
            metodo: mappedMethod,
            idExterno: paymentId,
            plano: pricing.basePlan,
            observacao: `Checkout Pro ${pricing.meta.shortTitle} ${pricing.cycleLabel} (#${paymentId})`,
            registradoPor: 'Mercado Pago Webhook',
          },
          ...prevAssinaturaHist,
        ].slice(0, 50);

    const nextInternalNotes = buildCleanInternalNotesWithPlan(
      empresaData.internalNotes,
      pricing.tier,
      pricing.cycle
    );

    tx.update(empresaDocRef, {
      plano: pricing.basePlan,
      status: 'ativo',
      ativo: true,
      approvedAt: empresaData.approvedAt || nowIso,
      dueDate: newDueDate,
      dueAt: newDueAt,
      assinaturaProximoVencimento: newDueDate,
      assinaturaStatusPagamento: 'pago',
      assinaturaMetodo: mappedMethod,
      assinaturaGateway: 'mercadopago',
      assinaturaIdExterno: paymentId,
      assinaturaUltimoPagamentoEm: paidAtIso,
      internalNotes: nextInternalNotes,
      paymentHistory: nextPaymentHistory,
      historicoAssinatura: nextAssinaturaHist,
    });

    const existingConfigData = configSnap.exists ? configSnap.data() || {} : {};
    const existingShopSettings =
      existingConfigData.shopSettings &&
      typeof existingConfigData.shopSettings === 'object'
        ? (existingConfigData.shopSettings as Record<string, unknown>)
        : {};

    tx.set(
      configDocRef,
      {
        empresaId,
        updatedAt: nowIso,
        shopSettings: {
          ...existingShopSettings,
          planTier: pricing.tier,
          billingCycle: pricing.cycle,
          isTrial: false,
          trialEndsAt: '',
        },
      },
      { merge: true }
    );

    tx.set(paymentDocRef, {
      id: `mp_${paymentId}`,
      mpPaymentId: paymentId,
      empresaId,
      plan: pricing.basePlan,
      planTier: pricing.tier,
      billingCycle: pricing.cycle,
      amount: paidAmount,
      status: mpStatus,
      method: mappedMethod,
      processed: true,
      newDueDate,
      processedAt: nowIso,
    });

    return {
      alreadyProcessed: false,
      newDueDate,
      notFound: false,
    };
  });

  if (txResult.notFound) {
    return {
      ok: false,
      processed: false,
      status: 'empresa_not_found',
      empresaId,
      planId,
      planTier,
      billingCycle,
      message: 'Empresa não encontrada no banco de dados.',
    };
  }

  return {
    ok: true,
    processed: !txResult.alreadyProcessed,
    alreadyProcessed: txResult.alreadyProcessed,
    status: 'approved',
    empresaId,
    planId,
    planTier,
    billingCycle,
    newDueDate: txResult.newDueDate,
    method: mappedMethod,
    amount: paidAmount,
    message: txResult.alreadyProcessed
      ? 'Pagamento já confirmado anteriormente.'
      : `Pagamento aprovado! Plano ${pricing.meta.shortTitle} (${pricing.cycleLabel}) liberado até ${txResult.newDueDate}.`,
  };
}

export async function verifyEmpresaMercadoPagoPayment(params: {
  empresaId: string;
  paymentId?: string;
}): Promise<ProcessPaymentResult> {
  if (params.paymentId && VALID_PAYMENT_ID_RE.test(params.paymentId.trim())) {
    return processMercadoPagoPaymentById(
      params.paymentId.trim(),
      params.empresaId
    );
  }

  const cfg = getMercadoPagoConfig();
  if (!cfg.isConfigured) {
    throw new Error('MERCADOPAGO_ACCESS_TOKEN não configurado no servidor.');
  }

  const refs = [
    `lf:${params.empresaId}:completo:anual`,
    `lf:${params.empresaId}:completo:mensal`,
    `lf:${params.empresaId}:intermediario:anual`,
    `lf:${params.empresaId}:intermediario:mensal`,
    `lf:${params.empresaId}:basico:anual`,
    `lf:${params.empresaId}:basico:mensal`,
    `lf:${params.empresaId}:gestao_total`,
    `lf:${params.empresaId}:patio_organizado`,
  ];

  const searchResponses = await Promise.all(
    refs.map(async (ref) => {
      const searchUrl = `${MP_API_BASE}/v1/payments/search?sort=date_created&criteria=desc&limit=5&external_reference=${encodeURIComponent(
        ref
      )}`;
      const res = await fetch(searchUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      if (!res.ok) return [];
      const body = (await res.json().catch(() => ({}))) as {
        results?: MercadoPagoPaymentApiResponse[];
      };
      return Array.isArray(body.results) ? body.results : [];
    })
  );

  const candidates = searchResponses.flat();

  if (candidates.length === 0) {
    return {
      ok: true,
      processed: false,
      status: 'not_found',
      empresaId: params.empresaId,
      message:
        'Nenhum pagamento encontrado ainda no Mercado Pago para esta loja. Se você acabou de pagar via Pix ou Boleto, aguarde alguns segundos e tente novamente.',
    };
  }

  candidates.sort((a, b) => {
    const da = new Date(a.date_approved || a.date_created || 0).getTime();
    const db = new Date(b.date_approved || b.date_created || 0).getTime();
    return db - da;
  });

  const approvedMatch = candidates.find(
    (c) => (c.status || '').toLowerCase() === 'approved' && c.id
  );
  const target = approvedMatch || candidates[0];
  if (!target?.id) {
    return {
      ok: true,
      processed: false,
      status: 'not_found',
      empresaId: params.empresaId,
      message: 'Nenhum pagamento válido localizado no momento.',
    };
  }

  return processMercadoPagoPaymentById(String(target.id), params.empresaId);
}
