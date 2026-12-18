import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { getFirebaseAdminServices } from './server/firebaseAdmin.ts';
import {
  createMercadoPagoPreference,
  getMercadoPagoConfig,
  isValidTenantId,
  parseStrictBillingCycle,
  parseStrictPlanId,
  parseStrictPlanTier,
  processMercadoPagoPaymentById,
  resolveAppBaseUrl,
  SERVER_PLAN_CATALOG,
  SERVER_TIER_CATALOG,
  tierToBasePlanId,
  verifyEmpresaMercadoPagoPayment,
  verifyMercadoPagoWebhookSignature,
} from './server/mercadopago.ts';

interface VerifiedCaller {
  uid: string;
  email: string;
  perfil: string;
  empresaId: string;
  ativo: boolean;
  mustChangePassword: boolean;
}

async function authenticateCaller(
  req: Request
): Promise<{ caller?: VerifiedCaller; status?: number; error?: string }> {
  const authHeader = req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { status: 401, error: 'Token de autenticação ausente.' };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return { status: 401, error: 'Token de autenticação inválido.' };
  }

  const { auth, db } = getFirebaseAdminServices();
  let decoded;
  try {
    decoded = await auth.verifyIdToken(token);
  } catch {
    return { status: 401, error: 'Sessão expirada ou inválida. Faça login novamente.' };
  }

  const userSnap = await db.collection('usuarios').doc(decoded.uid).get();
  if (!userSnap.exists) {
    return { status: 403, error: 'Perfil de usuário não encontrado.' };
  }

  const u = userSnap.data() || {};
  return {
    caller: {
      uid: decoded.uid,
      email: decoded.email || String(u.email || ''),
      perfil: String(u.perfil || ''),
      empresaId: String(u.empresaId || ''),
      ativo: u.ativo === true,
      mustChangePassword: u.mustChangePassword === true,
    },
  };
}

function canManageEmpresaBilling(
  caller: VerifiedCaller,
  targetEmpresaId: string
): boolean {
  if (!caller.ativo) return false;
  if (caller.perfil === 'super_admin') {
    return !caller.mustChangePassword;
  }
  return caller.perfil === 'admin' && caller.empresaId === targetEmpresaId;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Status público seguro (não expõe segredos)
  app.get('/api/mercadopago/status', (_req: Request, res: Response) => {
    const cfg = getMercadoPagoConfig();
    res.json({
      configured: cfg.isConfigured,
      sandbox: cfg.isSandbox,
      plans: Object.values(SERVER_PLAN_CATALOG),
      tiers: Object.values(SERVER_TIER_CATALOG),
    });
  });

  // Criação de preferência Checkout Pro autenticada e autorizada por tenant
  app.post(
    '/api/mercadopago/create-preference',
    async (req: Request, res: Response) => {
      try {
        const authCheck = await authenticateCaller(req);
        if (!authCheck.caller) {
          res.status(authCheck.status || 401).json({ error: authCheck.error });
          return;
        }

        const { empresaId, planId, planTier, billingCycle } = (req.body || {}) as {
          empresaId?: unknown;
          planId?: unknown;
          planTier?: unknown;
          billingCycle?: unknown;
        };

        if (!isValidTenantId(empresaId)) {
          res.status(400).json({ error: 'Identificador de empresa inválido.' });
          return;
        }

        const parsedTier = parseStrictPlanTier(planTier ?? planId);
        const strictPlan =
          parseStrictPlanId(planId) ||
          (parsedTier ? tierToBasePlanId(parsedTier) : null);

        if (!strictPlan) {
          res.status(400).json({
            error:
              'Plano inválido. Escolha Básico, Intermediário ou Completo.',
          });
          return;
        }

        const resolvedTier =
          parsedTier ||
          (strictPlan === 'gestao_total' ? 'completo' : 'basico');
        const resolvedCycle = parseStrictBillingCycle(billingCycle);

        if (!canManageEmpresaBilling(authCheck.caller, empresaId)) {
          res.status(403).json({
            error:
              'Apenas o administrador da loja ou o Super Admin pode iniciar pagamentos desta assinatura.',
          });
          return;
        }

        const { db } = getFirebaseAdminServices();
        const empSnap = await db.collection('empresas').doc(empresaId).get();
        if (!empSnap.exists) {
          res.status(404).json({ error: 'Empresa não encontrada.' });
          return;
        }

        const emp = empSnap.data() || {};
        const result = await createMercadoPagoPreference({
          empresaId,
          empresaNome: String(emp.nomeFantasia || 'Lava-Jato'),
          empresaEmail: String(emp.email || authCheck.caller.email || ''),
          nomeDono: String(emp.nomeDono || 'Proprietário'),
          planId: strictPlan,
          planTier: resolvedTier,
          billingCycle: resolvedCycle,
          initiatedByUid: authCheck.caller.uid,
          appBaseUrl: resolveAppBaseUrl(req),
        });

        res.json(result);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erro interno ao gerar link de pagamento.';
        console.error('[MercadoPago create-preference]', message);
        res.status(500).json({ error: message });
      }
    }
  );

  // Conferência autenticada (retorno do Checkout Pro ou botão "Já paguei")
  app.post(
    '/api/mercadopago/verify-payment',
    async (req: Request, res: Response) => {
      try {
        const authCheck = await authenticateCaller(req);
        if (!authCheck.caller) {
          res.status(authCheck.status || 401).json({ error: authCheck.error });
          return;
        }

        const { empresaId, paymentId } = (req.body || {}) as {
          empresaId?: unknown;
          paymentId?: unknown;
        };

        if (!isValidTenantId(empresaId)) {
          res.status(400).json({ error: 'Identificador de empresa inválido.' });
          return;
        }

        if (!canManageEmpresaBilling(authCheck.caller, empresaId)) {
          res.status(403).json({
            error: 'Sem permissão para verificar pagamentos desta empresa.',
          });
          return;
        }

        const result = await verifyEmpresaMercadoPagoPayment({
          empresaId,
          paymentId:
            typeof paymentId === 'string' || typeof paymentId === 'number'
              ? String(paymentId)
              : undefined,
        });

        res.json(result);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Erro ao verificar pagamento no Mercado Pago.';
        console.error('[MercadoPago verify-payment]', message);
        res.status(500).json({ error: message });
      }
    }
  );

  // Webhook oficial do Mercado Pago (validação de x-signature + consulta GET /v1/payments/{id})
  app.post(
    '/api/mercadopago/webhook',
    async (req: Request, res: Response) => {
      try {
        const cfg = getMercadoPagoConfig();
        if (!cfg.isConfigured) {
          res.status(503).json({ error: 'Mercado Pago não configurado.' });
          return;
        }

        const queryDataId =
          typeof req.query['data.id'] === 'string'
            ? req.query['data.id']
            : typeof req.query.id === 'string'
            ? req.query.id
            : '';
        const body = (req.body || {}) as {
          type?: string;
          topic?: string;
          action?: string;
          data?: { id?: string | number };
        };
        const bodyDataId =
          body.data?.id !== undefined ? String(body.data.id) : '';
        const dataId = (queryDataId || bodyDataId).trim();

        if (cfg.webhookSecret) {
          const isValidSig = verifyMercadoPagoWebhookSignature({
            xSignature: req.header('x-signature'),
            xRequestId: req.header('x-request-id'),
            dataId,
            secret: cfg.webhookSecret,
          });
          if (!isValidSig) {
            res.status(401).json({ error: 'Assinatura de webhook inválida.' });
            return;
          }
        } else {
          console.warn(
            '[MercadoPago webhook] MERCADOPAGO_WEBHOOK_SECRET não definido; validando via consulta direta à API /v1/payments.'
          );
        }

        const eventType = String(
          req.query.type || req.query.topic || body.type || body.topic || ''
        ).toLowerCase();

        if (eventType && eventType !== 'payment') {
          res.status(200).json({ ignored: true, eventType });
          return;
        }

        if (!dataId) {
          res.status(200).json({ ignored: true, reason: 'missing_data_id' });
          return;
        }

        const result = await processMercadoPagoPaymentById(dataId);
        res.status(200).json(result);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Erro interno no webhook.';
        console.error('[MercadoPago webhook]', message);
        res.status(500).json({ error: 'Falha ao processar notificação.' });
      }
    }
  );

  // Rejeita métodos desconhecidos em /api/*
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint de API não encontrado.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response, next: NextFunction) => {
      if (!fs.existsSync(indexPath)) {
        next();
        return;
      }
      res.sendFile(indexPath);
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`LavaFácil servidor rodando na porta ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Erro fatal ao iniciar servidor LavaFácil:', err);
  process.exit(1);
});
