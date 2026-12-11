export type OrderStatus =
  | 'agendado'
  | 'na_rampa'
  | 'aguardando_peca'
  | 'pronto'
  | 'entregue';

export type PaymentMethod =
  | 'dinheiro'
  | 'pix'
  | 'cartao_credito'
  | 'cartao_debito'
  | 'pendente';

export type RevenueGranularity = 'weekly' | 'monthly' | 'annual';

export interface Address {
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface Vehicle {
  id: string;
  plate: string;
  brandModel: string;
  year: string;
  color: string;
  km: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  cpf: string;
  email: string;
  notes: string;
  address: Address;
  vehicles: Vehicle[];
  createdAt: string;
  isQuickRegistration: boolean;
  deletedAt?: string;
}

export interface PartItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStock: number;
  supplier: string;
}

export interface ServiceCatalogItem {
  id: string;
  name: string;
  category: string;
  price: number;
  estimatedMinutes: number;
  iconKey: 'oil' | 'brake' | 'engine' | 'tire' | 'battery' | 'wrench';
}

export interface OrderLineItem {
  id: string;
  kind: 'service' | 'part';
  refId?: string;
  description: string;
  qty: number;
  unitPrice: number;
  unitCost?: number;
}

export interface ServiceOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  vehicleId?: string;
  vehiclePlate: string;
  vehicleModel: string;
  vehicleKm: string;
  status: OrderStatus;
  scheduledDate: string;
  scheduledTime: string;
  mechanicName: string;
  paymentMethod: PaymentMethod;
  paid: boolean;
  discount: number;
  notes: string;
  items: OrderLineItem[];
  createdAt: string;
  completedAt?: string;
  deletedAt?: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  phone: string;
  baseSalary: number;
  commissionRate: number;
  active: boolean;
}

export type PayrollEntryType = 'adiantamento' | 'salario' | 'comissao' | 'desconto';

export interface PayrollEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  type: PayrollEntryType;
  amount: number;
  date: string;
  monthKey: string; // YYYY-MM
  description: string;
}

export interface FinancialTransaction {
  id: string;
  kind: 'receita' | 'despesa';
  category: string;
  description: string;
  amount: number;
  date: string; // YYYY-MM-DD
  orderId?: string;
}

export type WorkshopLogoDisplayMode = 'name_only' | 'logo_and_name' | 'logo_only';

export interface WorkshopSettings {
  name: string;
  cnpj: string;
  phone: string;
  email?: string;
  address: string;
  warrantyDays: number;
  logoDataUrl?: string;
  logoDisplayMode?: WorkshopLogoDisplayMode;
  receiptFooterNote?: string;
}

export interface WorkshopDatabase {
  settings: WorkshopSettings;
  customers: Customer[];
  parts: PartItem[];
  services: ServiceCatalogItem[];
  orders: ServiceOrder[];
  employees: Employee[];
  payrollEntries: PayrollEntry[];
  transactions: FinancialTransaction[];
}
