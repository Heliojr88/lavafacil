import { auth } from '../lib/firebase';
import {
  AssinaturaMetodo,
  BillingCycle,
  EmpresaPlan,
  PlanTierId,
} from '../types/lavafacil';

export interface MercadoPagoStatusResponse {
  configured: boolean;
  sandbox: boolean;
}

export interface CreateMercadoPagoCheckoutResponse {
  preferenceId: string;
  checkoutUrl: string;
  initPoint: string;
  sandboxInitPoint: string;
  sandbox: boolean;
  planId: EmpresaPlan;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
  planTitle: string;
  amount: number;
}

export interface VerifyMercadoPagoPaymentResponse {
  ok: boolean;
  processed: boolean;
  alreadyProcessed?: boolean;
  status: string;
  statusDetail?: string;
  empresaId?: string;
  planId?: EmpresaPlan;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
  newDueDate?: string;
  method?: AssinaturaMetodo;
  amount?: number;
  message: string;
}

async function getBearerToken(): Promise<string> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error(
      'Sessão Firebase não autenticada. Faça login novamente para iniciar o pagamento.'
    );
  }
  return user.getIdToken();
}

export async function fetchMercadoPagoStatus(): Promise<MercadoPagoStatusResponse> {
  const res = await fetch('/api/mercadopago/status', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    return { configured: false, sandbox: true };
  }
  const data = (await res.json()) as Partial<MercadoPagoStatusResponse>;
  return {
    configured: Boolean(data.configured),
    sandbox: Boolean(data.sandbox),
  };
}

export async function createMercadoPagoCheckout(params: {
  empresaId: string;
  planId: EmpresaPlan;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
}): Promise<CreateMercadoPagoCheckoutResponse> {
  const token = await getBearerToken();
  const res = await fetch('/api/mercadopago/create-preference', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      empresaId: params.empresaId,
      planId: params.planId,
      ...(params.planTier ? { planTier: params.planTier } : {}),
      ...(params.billingCycle ? { billingCycle: params.billingCycle } : {}),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<
    CreateMercadoPagoCheckoutResponse & { error?: string }
  >;

  if (!res.ok || !data.checkoutUrl) {
    throw new Error(
      data.error ||
        'Não foi possível gerar o checkout do Mercado Pago no momento.'
    );
  }

  return data as CreateMercadoPagoCheckoutResponse;
}

export async function verifyMercadoPagoPayment(params: {
  empresaId: string;
  paymentId?: string;
}): Promise<VerifyMercadoPagoPaymentResponse> {
  const token = await getBearerToken();
  const res = await fetch('/api/mercadopago/verify-payment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      empresaId: params.empresaId,
      ...(params.paymentId ? { paymentId: params.paymentId } : {}),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<
    VerifyMercadoPagoPaymentResponse & { error?: string }
  >;

  if (!res.ok) {
    throw new Error(
      data.error || 'Falha ao consultar o pagamento no Mercado Pago.'
    );
  }

  return data as VerifyMercadoPagoPaymentResponse;
}
