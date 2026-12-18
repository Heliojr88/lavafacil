export type AppTab = 'inicio' | 'caixa' | 'financeiro' | 'estoque' | 'equipe';

export type UserRole = 'super_admin' | 'admin' | 'caixa' | 'funcionario';

export type EmpresaStatus = 'aguardando_aprovacao' | 'ativo' | 'bloqueado';

export type EmpresaPlan = 'patio_organizado' | 'gestao_total';

export type PlanTierId = 'basico' | 'intermediario' | 'completo';

export type BillingCycle = 'mensal' | 'anual';

export interface EmpresaPaymentRecord {
  id: string;
  paidAt: string;
  plan: EmpresaPlan;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
  amount: number;
  daysAdded: number;
  newDueDate: string;
  note?: string;
}

export interface PlatformAnnouncement {
  id: string;
  ativo: boolean;
  mensagem: string;
  tipo: 'info' | 'warning';
  updatedAt: string;
  updatedBy?: string;
}

export interface SuperAdminCompanyProfile {
  id: string;
  cnpj: string;
  tipoEstabelecimento: string;
  razaoSocial: string;
  nomeFantasia: string;
  dataAbertura: string;
  porte: string;
  naturezaJuridica: string;
  situacaoCadastral: string;
  situacaoDesde: string;
  cnaePrincipal: string;
  cnaesSecundarios: string[];
  enderecoLogradouro: string;
  enderecoBairro: string;
  enderecoMunicipio: string;
  enderecoUf: string;
  enderecoCep: string;
  empresaEmail: string;
  empresaTelefone: string;
  responsavelNome: string;
  responsavelCpf: string;
  responsavelEmail: string;
  responsavelTelefone: string;
  updatedAt: string;
  updatedBy?: string;
}

export type AssinaturaStatusPagamento = 'pago' | 'pendente' | 'atrasado' | 'isento';
export type AssinaturaMetodo = 'pix' | 'cartao_credito' | 'boleto' | 'manual' | '';
export type AssinaturaGateway = 'manual' | 'asaas' | 'mercadopago' | 'stripe';

export interface AssinaturaHistoricoItem {
  id: string;
  dataPagamento: string;
  valor: number;
  metodo: AssinaturaMetodo;
  idExterno?: string;
  plano: EmpresaPlan;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
  observacao?: string;
  registradoPor?: string;
}

export interface EmpresaRecord {
  id: string;
  nomeFantasia: string;
  cnpj: string;
  nomeDono: string;
  email: string;
  telefone: string;
  cidade?: string;
  uf?: string;
  plano: EmpresaPlan;
  status: EmpresaStatus;
  ativo: boolean;
  ownerUid: string;
  createdAt: string;
  approvedAt?: string;
  dueDate?: string;
  dueAt?: string | null;
  internalNotes?: string;
  paymentHistory?: EmpresaPaymentRecord[];
  assinaturaStatusPagamento?: AssinaturaStatusPagamento;
  assinaturaMetodo?: AssinaturaMetodo;
  assinaturaGateway?: AssinaturaGateway;
  assinaturaIdExterno?: string;
  assinaturaUltimoPagamentoEm?: string;
  assinaturaProximoVencimento?: string;
  historicoAssinatura?: AssinaturaHistoricoItem[];
}

export type WhatsAppLeadStatus = 'aguardando' | 'em_andamento' | 'convertido';

export interface WhatsAppLeadRecord {
  id: string;
  nomeLavaJato: string;
  cnpj: string | null;
  whatsapp: string;
  email: string;
  plano: EmpresaPlan;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
  wantsFreeTrial?: boolean;
  aceitouTermosPrivacidade: boolean;
  dataAceite: string;
  origem: 'whatsapp_landing';
  statusLead: WhatsAppLeadStatus;
  criadoEm: string;
  atualizadoEm?: string;
  empresaConvertidaId?: string;
}

export type WashStatus =
  | 'Aguardando'
  | 'Lavando'
  | 'Pronto'
  | 'Concluído'
  | 'Cancelado'
  | 'Estornado';

export type ServiceType = string;

export type PaymentMethod = string;

export type StaffRole =
  | 'Lavador'
  | 'Polidor'
  | 'Recepcionista'
  | 'Atendimento / Caixa';

export type StaffStatus = 'Ativo' | 'Folga';

export type TransactionType = 'entrada' | 'saida';

export type TransactionCategory =
  | 'Lavagem'
  | 'Produtos'
  | 'Água e Luz'
  | 'Comissão / Equipe'
  | 'Estorno'
  | 'Outros';

export type FinancePeriod = 'hoje' | 'semana' | 'mes' | 'anual';

export type InventoryUnit = 'litros' | 'frascos' | 'unidades' | 'kg';

export interface ShopSettings {
  name: string;
  cnpj?: string;
  phone: string;
  email?: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  logoDataUrl?: string;
  planTier?: PlanTierId;
  billingCycle?: BillingCycle;
  isTrial?: boolean;
  trialEndsAt?: string;
}

export interface PaymentFeesConfig {
  cashEnabled: boolean;
  pixEnabled: boolean;
  pixFeePercent: number;
  debitEnabled: boolean;
  debitFeePercent: number;
  creditEnabled: boolean;
  creditInstallmentFees: Record<number, number>;
}

export interface AdminProfile {
  id: string;
  empresaId?: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  passwordHash: string;
  mustChangePassword?: boolean;
  role: 'admin';
}

export interface AuthSession {
  userId: string;
  role: UserRole;
  empresaId?: string;
}

export interface AuthenticatedUser {
  id: string;
  empresaId: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  cpf?: string;
  role: UserRole;
  staffRoleLabel?: StaffRole;
  mustChangePassword?: boolean;
}

export interface Customer {
  id: string;
  empresaId?: string;
  name: string;
  phone: string;
  cpf: string;
  email: string;
  createdAt: string;
}

export interface Vehicle {
  id: string;
  empresaId?: string;
  plate: string; // Normalized uppercase e.g. ABC1D23 or KLM4820
  customerId: string;
  model: string;
  color: string;
  fipeValue: number;
  fipeCode?: string;
  fipeReference?: string;
}

export interface WashOrder {
  id: string;
  empresaId?: string;
  plate: string;
  vehicleId: string;
  customerId: string;
  serviceType: ServiceType;
  price: number;
  status: WashStatus;
  staffId?: string;
  commissionPercent: number;
  commissionPaid: boolean;
  commissionSettled?: boolean;
  paymentMethod?: PaymentMethod;
  grossAmount?: number;
  cardFeePercent?: number;
  cardFeeAmount?: number;
  netAmount?: number;
  installments?: number;
  discountAmount?: number;
  discountAuthorizedBy?: string;
  version?: number;
  updatedAt?: string;
  updatedByName?: string;
  refundedAt?: string;
  refundedByName?: string;
  refundReason?: string;
  canceledAt?: string;
  canceledByName?: string;
  cancelReason?: string;
  notes?: string;
  createdAt: string; // ISO string
  statusChangedAt?: string; // ISO string of last status change
  completedAt?: string; // ISO string
  createdByName?: string;
  completedByName?: string;
}

export interface Transaction {
  id: string;
  empresaId?: string;
  type: TransactionType;
  category: TransactionCategory;
  description: string;
  amount: number;
  grossAmount?: number;
  feePercent?: number;
  feeAmount?: number;
  netAmount?: number;
  installments?: number;
  discountAmount?: number;
  discountAuthorizedBy?: string;
  refundReason?: string;
  refundedByName?: string;
  paymentMethod: PaymentMethod;
  date: string; // ISO string
  orderId?: string;
  createdByName?: string;
  createdAtRef?: string;
  completedByName?: string;
}

export interface InventoryItem {
  id: string;
  empresaId?: string;
  name: string;
  unit: InventoryUnit;
  quantity: number;
  minQuantity: number;
  lastCost?: number;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  empresaId?: string;
  name: string;
  role: StaffRole;
  perfil?: 'funcionario' | 'recepcionista' | 'caixa' | 'admin';
  phone: string;
  email: string;
  username: string;
  passwordHash: string;
  mustChangePassword?: boolean;
  accessEnabled: boolean;
  status: StaffStatus;
  paymentNote: string;
  defaultCommissionPercent: number;
}

export interface ServiceCatalogItem {
  id: string;
  name: string;
  defaultPrice: number;
  active: boolean;
  estimatedMinutes?: number;
  shortDesc?: string;
}

export interface StaffMessage {
  id: string;
  empresaId?: string;
  recipientId: string;
  senderName: string;
  text: string;
  createdAt: string;
  readAt?: string;
  lida?: boolean;
}

export interface LavaFacilState {
  empresaId: string;
  shopSettings: ShopSettings;
  paymentFees: PaymentFeesConfig;
  adminProfile: AdminProfile;
  serviceCatalog: ServiceCatalogItem[];
  customers: Customer[];
  vehicles: Vehicle[];
  orders: WashOrder[];
  transactions: Transaction[];
  inventory: InventoryItem[];
  staff: StaffMember[];
  staffMessages: StaffMessage[];
}
