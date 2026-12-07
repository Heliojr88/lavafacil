export type AppTab = 'inicio' | 'financeiro' | 'estoque' | 'equipe';

export type UserRole = 'admin' | 'funcionario';

export type WashStatus = 'Aguardando' | 'Lavando' | 'Pronto' | 'Concluído';

export type ServiceType = string;

export type PaymentMethod = string;

export type StaffRole = 'Lavador' | 'Polidor' | 'Atendimento / Caixa';

export type StaffStatus = 'Ativo' | 'Folga';

export type TransactionType = 'entrada' | 'saida';

export type TransactionCategory =
  | 'Lavagem'
  | 'Produtos'
  | 'Água e Luz'
  | 'Comissão / Equipe'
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
  name: string;
  username: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: 'admin';
}

export interface AuthSession {
  userId: string;
  role: UserRole;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  staffRoleLabel?: StaffRole;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  cpf: string;
  email: string;
  createdAt: string;
}

export interface Vehicle {
  id: string;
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
  notes?: string;
  createdAt: string; // ISO string
  statusChangedAt?: string; // ISO string of last status change
  completedAt?: string; // ISO string
  createdByName?: string;
  completedByName?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  category: TransactionCategory;
  description: string;
  amount: number;
  grossAmount?: number;
  feePercent?: number;
  feeAmount?: number;
  netAmount?: number;
  installments?: number;
  paymentMethod: PaymentMethod;
  date: string; // ISO string
  orderId?: string;
  createdByName?: string;
  createdAtRef?: string;
  completedByName?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  unit: InventoryUnit;
  quantity: number;
  minQuantity: number;
  lastCost?: number;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  phone: string;
  email: string;
  username: string;
  passwordHash: string;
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
  recipientId: string;
  senderName: string;
  text: string;
  createdAt: string;
  readAt?: string;
  lida?: boolean;
}

export interface LavaFacilState {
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
