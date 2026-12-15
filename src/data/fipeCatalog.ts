import { PaymentFeesConfig, ServiceCatalogItem } from '../types/lavafacil';

export const DEFAULT_PAYMENT_FEES: PaymentFeesConfig = {
  cashEnabled: true,
  pixEnabled: true,
  pixFeePercent: 0,
  debitEnabled: true,
  debitFeePercent: 1.99,
  creditEnabled: true,
  creditInstallmentFees: {
    1: 3.49,
    2: 4.99,
    3: 5.99,
    4: 6.99,
    5: 7.99,
    6: 8.99,
    7: 9.99,
    8: 10.99,
    9: 11.99,
    10: 12.99,
    11: 13.99,
    12: 14.99,
  },
};

export const SERVICE_CATALOG: ServiceCatalogItem[] = [
  {
    id: 'svc-1',
    name: 'Lavagem Simples',
    defaultPrice: 50,
    active: true,
    estimatedMinutes: 35,
    shortDesc: 'Externa + aspiração interna básica',
  },
  {
    id: 'svc-2',
    name: 'Lavagem Americana',
    defaultPrice: 80,
    active: true,
    estimatedMinutes: 55,
    shortDesc: 'Completa com caixa de roda, motor e pretinho',
  },
  {
    id: 'svc-3',
    name: 'Cera',
    defaultPrice: 65,
    active: true,
    estimatedMinutes: 30,
    shortDesc: 'Aplicação de cera protetora de brilho intenso',
  },
  {
    id: 'svc-4',
    name: 'Polimento',
    defaultPrice: 280,
    active: true,
    estimatedMinutes: 150,
    shortDesc: 'Remoção de riscos leves e espelhamento',
  },
  {
    id: 'svc-5',
    name: 'Higienização',
    defaultPrice: 180,
    active: true,
    estimatedMinutes: 110,
    shortDesc: 'Limpeza profunda de bancos, teto e carpete',
  },
  {
    id: 'svc-6',
    name: 'Pintura / Retoque',
    defaultPrice: 220,
    active: true,
    estimatedMinutes: 120,
    shortDesc: 'Pequenos reparos, para-choque e micropintura',
  },
];

interface FipeCatalogEntry {
  keywords: string[];
  canonicalModel: string;
  value: number;
  code: string;
}

const FIPE_CATALOG: FipeCatalogEntry[] = [
  { keywords: ['onix'], canonicalModel: 'Chevrolet Onix 1.0 Turbo LT', value: 78900, code: '004524-1' },
  { keywords: ['hb20'], canonicalModel: 'Hyundai HB20 1.0 Comfort', value: 72400, code: '015210-2' },
  { keywords: ['corolla'], canonicalModel: 'Toyota Corolla 2.0 XEi Flex', value: 138500, code: '002111-3' },
  { keywords: ['strada'], canonicalModel: 'Fiat Strada Freedom 1.3 Cabine Plus', value: 98700, code: '001530-0' },
  { keywords: ['compass'], canonicalModel: 'Jeep Compass Longitude 1.3 Turbo', value: 154200, code: '017076-3' },
  { keywords: ['renegade'], canonicalModel: 'Jeep Renegade Sport 1.3 Turbo', value: 112600, code: '017088-7' },
  { keywords: ['polo'], canonicalModel: 'Volkswagen Polo Track 1.0', value: 81300, code: '005540-9' },
  { keywords: ['gol'], canonicalModel: 'Volkswagen Gol 1.6 MSI', value: 54800, code: '005478-0' },
  { keywords: ['t-cross', 'tcross'], canonicalModel: 'Volkswagen T-Cross 200 TSI', value: 124900, code: '005510-7' },
  { keywords: ['nivus'], canonicalModel: 'Volkswagen Nivus Highline 200 TSI', value: 129400, code: '005525-5' },
  { keywords: ['civic'], canonicalModel: 'Honda Civic Touring 1.5 Turbo', value: 149200, code: '014093-7' },
  { keywords: ['hr-v', 'hrv'], canonicalModel: 'Honda HR-V EXL 1.5', value: 141800, code: '014102-0' },
  { keywords: ['hilux'], canonicalModel: 'Toyota Hilux SRX 2.8 4x4 Diesel', value: 268400, code: '002145-8' },
  { keywords: ['creta'], canonicalModel: 'Hyundai Creta Comfort Plus 1.0 TGDI', value: 126500, code: '015218-8' },
  { keywords: ['mobi'], canonicalModel: 'Fiat Mobi Like 1.0', value: 58900, code: '001461-3' },
  { keywords: ['argo'], canonicalModel: 'Fiat Argo Drive 1.0', value: 74200, code: '001494-0' },
  { keywords: ['toro'], canonicalModel: 'Fiat Toro Volcano 1.3 Turbo', value: 146300, code: '001475-3' },
  { keywords: ['kwid'], canonicalModel: 'Renault Kwid Zen 1.0', value: 56400, code: '025266-2' },
  { keywords: ['tracker'], canonicalModel: 'Chevrolet Tracker Premier 1.2 Turbo', value: 135600, code: '004528-4' },
  { keywords: ['kicks'], canonicalModel: 'Nissan Kicks Advance 1.6 CVT', value: 114200, code: '023180-0' },
];

export interface FipeLookupResult {
  foundExact: boolean;
  canonicalModel: string;
  value: number;
  code: string;
  reference: string;
}

export function lookupFipeByModel(modelInput: string): FipeLookupResult {
  const clean = modelInput.trim().toLowerCase();
  const reference = 'Dezembro / 2026';

  if (!clean) {
    return {
      foundExact: false,
      canonicalModel: 'Veículo de passeio',
      value: 75000,
      code: '000100-0',
      reference,
    };
  }

  const matched = FIPE_CATALOG.find((entry) =>
    entry.keywords.some((kw) => clean.includes(kw))
  );

  if (matched) {
    return {
      foundExact: true,
      canonicalModel: matched.canonicalModel,
      value: matched.value,
      code: matched.code,
      reference,
    };
  }

  // Deterministic realistic fallback estimate based on model name hash
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 95000;
  }
  const estimated = Math.round((48000 + hash) / 100) * 100;

  return {
    foundExact: false,
    canonicalModel: modelInput.trim(),
    value: estimated,
    code: `${String(100 + (hash % 899)).padStart(3, '0')}${String(100 + (hash % 799)).padStart(3, '0')}-9`,
    reference,
  };
}

export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
}

export function formatPlateDisplay(raw: string): string {
  const clean = normalizePlate(raw);
  if (clean.length !== 7) return clean;
  // Old Brazilian format ABC1234 -> ABC-1234; Mercosul ABC1D23 -> ABC1D23
  const isOldFormat = /^[A-Z]{3}[0-9]{4}$/.test(clean);
  if (isOldFormat) {
    return `${clean.slice(0, 3)}-${clean.slice(3)}`;
  }
  return clean;
}

export function isMercosulPlate(raw: string): boolean {
  const clean = normalizePlate(raw);
  return /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(clean);
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatPercentBR(value: number): string {
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}%`;
}

export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '').slice(0, 11);
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return phone;
}

export function formatPhoneMask(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function formatCnpjMask(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  }
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function formatCpfOrCnpjMask(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 11) {
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
    if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }
  return formatCnpjMask(d);
}

export function formatCepMask(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

export const BRAZIL_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export function buildWhatsAppMessage(params: {
  customerName: string;
  vehicleModel: string;
  plate: string;
  serviceType: string;
  price: number;
  paymentMethod?: string;
  shopName?: string;
}): string {
  const firstName = params.customerName.trim().split(' ')[0] || 'Cliente';
  const cleanShop = (params.shopName || '').trim() || 'LavaFácil';
  const plateFmt = formatPlateDisplay(params.plate);
  const priceFmt = formatCurrencyBRL(params.price);
  const paymentNote = params.paymentMethod ? ` (${params.paymentMethod})` : '';
  return [
    `Olá, *${firstName}*! Aqui é do *${cleanShop}*. \u{1F44B}`,
    ``,
    `\u{1F697} Seu *${params.vehicleModel}* (placa *${plateFmt}*) já está prontinho! \u{2728}`,
    `\u{1F9FC} *Serviço:* ${params.serviceType}`,
    `\u{2705} *Valor:* ${priceFmt}${paymentNote}`,
    ``,
    `Pode vir retirar quando quiser!`,
  ].join('\n');
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const rawDigits = (phone || '').replace(/\D/g, '');
  const localDigits =
    rawDigits.startsWith('55') && rawDigits.length >= 12
      ? rawDigits.slice(2)
      : rawDigits;
  if (localDigits.length < 10 || !message.trim()) return '';
  return `https://api.whatsapp.com/send?phone=55${localDigits}&text=${encodeURIComponent(
    message
  )}`;
}
