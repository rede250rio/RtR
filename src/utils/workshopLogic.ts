import type {
  Customer,
  Employee,
  FinancialTransaction,
  OrderLineItem,
  PartItem,
  PayrollEntry,
  RevenueGranularity,
  ServiceOrder,
} from '../types/workshop';

export interface QuickCustomerValidation {
  valid: boolean;
  errors: {
    name?: string;
    phone?: string;
  };
}

export function validateQuickCustomerInput(input: {
  name: string;
  phone: string;
}): QuickCustomerValidation {
  const errors: { name?: string; phone?: string } = {};
  const trimmedName = input.name.trim();
  const phoneDigits = input.phone.replace(/\D/g, '');

  if (trimmedName.length < 2) {
    errors.name = 'Informe o nome do cliente (mínimo 2 caracteres).';
  }
  if (phoneDigits.length < 10) {
    errors.phone = 'Informe um telefone válido com DDD (10 ou 11 dígitos).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function formatCpfOrCnpjBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 11) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function formatCpfBR(raw: string): string {
  return formatCpfOrCnpjBR(raw);
}

export function formatCnpjBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function formatPlateBR(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 8);
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function isCustomerProfileComplete(customer: Customer): boolean {
  const docDigits = customer.cpf.replace(/\D/g, '').length;
  const hasDocument = docDigits === 11 || docDigits === 14;
  const hasAddress = Boolean(
    customer.address.cep.trim() &&
      customer.address.street.trim() &&
      customer.address.city.trim()
  );
  const hasVehicle = customer.vehicles.length > 0 && Boolean(customer.vehicles[0].plate.trim());
  return hasDocument && hasAddress && hasVehicle;
}

export interface OrderTotals {
  servicesSubtotal: number;
  partsSubtotal: number;
  grossTotal: number;
  discount: number;
  netTotal: number;
  totalItemsCount: number;
  totalUnitsCount: number;
}

export function calculateOrderTotals(
  items: OrderLineItem[],
  discount = 0
): OrderTotals {
  let servicesSubtotal = 0;
  let partsSubtotal = 0;
  let totalUnitsCount = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.qty) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const lineTotal = qty * price;
    totalUnitsCount += qty;
    if (item.kind === 'service') {
      servicesSubtotal += lineTotal;
    } else {
      partsSubtotal += lineTotal;
    }
  }

  const grossTotal = servicesSubtotal + partsSubtotal;
  const safeDiscount = Math.min(Math.max(0, Number(discount) || 0), grossTotal);
  const netTotal = Math.max(0, grossTotal - safeDiscount);

  return {
    servicesSubtotal,
    partsSubtotal,
    grossTotal,
    discount: safeDiscount,
    netTotal,
    totalItemsCount: items.length,
    totalUnitsCount,
  };
}

export function applyStockDeduction(
  parts: PartItem[],
  orderItems: OrderLineItem[]
): PartItem[] {
  const deductionByPartId = new Map<string, number>();
  for (const item of orderItems) {
    if (item.kind === 'part' && item.refId) {
      deductionByPartId.set(
        item.refId,
        (deductionByPartId.get(item.refId) ?? 0) + Math.max(0, item.qty)
      );
    }
  }
  if (deductionByPartId.size === 0) return parts;

  return parts.map((part) => {
    const used = deductionByPartId.get(part.id);
    if (!used) return part;
    return {
      ...part,
      stock: Math.max(0, part.stock - used),
    };
  });
}

export interface RevenueBucket {
  key: string;
  label: string;
  revenue: number;
  expenses: number;
  profit: number;
  orderCount: number;
}

export interface RevenueReportSummary {
  granularity: RevenueGranularity;
  buckets: RevenueBucket[];
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  averageTicket: number;
  completedOrders: number;
}

function getOrderRevenueDate(order: ServiceOrder): string {
  return (order.completedAt || order.scheduledDate || order.createdAt).slice(0, 10);
}

export function aggregateRevenueReport(
  orders: ServiceOrder[],
  transactions: FinancialTransaction[],
  payrollEntries: PayrollEntry[],
  granularity: RevenueGranularity,
  referenceDateStr: string
): RevenueReportSummary {
  const refDate = new Date(`${referenceDateStr.slice(0, 10)}T12:00:00`);
  const validOrders = orders.filter(
    (o) => !o.deletedAt && (o.paid || o.status === 'entregue' || o.status === 'pronto')
  );

  // Combine expenses from financial transactions + payroll disbursements
  const expenseItems: Array<{ date: string; amount: number }> = [
    ...transactions
      .filter((t) => t.kind === 'despesa')
      .map((t) => ({ date: t.date.slice(0, 10), amount: t.amount })),
    ...payrollEntries
      .filter((p) => p.type !== 'desconto')
      .map((p) => ({ date: p.date.slice(0, 10), amount: p.amount })),
  ];

  // Standalone manual revenues not linked to an OS
  const extraRevenues = transactions
    .filter((t) => t.kind === 'receita' && !t.orderId)
    .map((t) => ({ date: t.date.slice(0, 10), amount: t.amount }));

  const buckets: RevenueBucket[] = [];

  if (granularity === 'weekly') {
    // Last 7 days ending on referenceDate
    const weekdayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(refDate);
      d.setDate(d.getDate() - offset);
      const iso = d.toISOString().slice(0, 10);
      const dayLabel = `${weekdayNames[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}`;
      buckets.push({
        key: iso,
        label: dayLabel,
        revenue: 0,
        expenses: 0,
        profit: 0,
        orderCount: 0,
      });
    }

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const order of validOrders) {
      const key = getOrderRevenueDate(order);
      const b = bucketMap.get(key);
      if (b) {
        b.revenue += calculateOrderTotals(order.items, order.discount).netTotal;
        b.orderCount += 1;
      }
    }
    for (const rev of extraRevenues) {
      const b = bucketMap.get(rev.date);
      if (b) b.revenue += rev.amount;
    }
    for (const exp of expenseItems) {
      const b = bucketMap.get(exp.date);
      if (b) b.expenses += exp.amount;
    }
  } else if (granularity === 'monthly') {
    // Last 6 months up to referenceDate's month
    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(refDate.getFullYear(), refDate.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`;
      buckets.push({
        key,
        label,
        revenue: 0,
        expenses: 0,
        profit: 0,
        orderCount: 0,
      });
    }

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const order of validOrders) {
      const key = getOrderRevenueDate(order).slice(0, 7);
      const b = bucketMap.get(key);
      if (b) {
        b.revenue += calculateOrderTotals(order.items, order.discount).netTotal;
        b.orderCount += 1;
      }
    }
    for (const rev of extraRevenues) {
      const b = bucketMap.get(rev.date.slice(0, 7));
      if (b) b.revenue += rev.amount;
    }
    for (const exp of expenseItems) {
      const b = bucketMap.get(exp.date.slice(0, 7));
      if (b) b.expenses += exp.amount;
    }
  } else {
    // Annual: last 4 years ending on referenceDate year
    const currentYear = refDate.getFullYear();
    for (let year = currentYear - 3; year <= currentYear; year++) {
      const key = String(year);
      buckets.push({
        key,
        label: key,
        revenue: 0,
        expenses: 0,
        profit: 0,
        orderCount: 0,
      });
    }

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const order of validOrders) {
      const key = getOrderRevenueDate(order).slice(0, 4);
      const b = bucketMap.get(key);
      if (b) {
        b.revenue += calculateOrderTotals(order.items, order.discount).netTotal;
        b.orderCount += 1;
      }
    }
    for (const rev of extraRevenues) {
      const b = bucketMap.get(rev.date.slice(0, 4));
      if (b) b.revenue += rev.amount;
    }
    for (const exp of expenseItems) {
      const b = bucketMap.get(exp.date.slice(0, 4));
      if (b) b.expenses += exp.amount;
    }
  }

  let totalRevenue = 0;
  let totalExpenses = 0;
  let completedOrders = 0;

  for (const b of buckets) {
    b.profit = b.revenue - b.expenses;
    totalRevenue += b.revenue;
    totalExpenses += b.expenses;
    completedOrders += b.orderCount;
  }

  return {
    granularity,
    buckets,
    totalRevenue,
    totalExpenses,
    netProfit: totalRevenue - totalExpenses,
    averageTicket: completedOrders > 0 ? totalRevenue / completedOrders : 0,
    completedOrders,
  };
}

export interface EmployeePayrollSummary {
  employee: Employee;
  advances: number;
  bonuses: number;
  paidSalary: number;
  discounts: number;
  remainingBalance: number;
}

export function calculateEmployeePayrollSummary(
  employee: Employee,
  entries: PayrollEntry[],
  monthKey: string
): EmployeePayrollSummary {
  const monthEntries = entries.filter(
    (e) => e.employeeId === employee.id && e.monthKey === monthKey
  );

  let advances = 0;
  let bonuses = 0;
  let paidSalary = 0;
  let discounts = 0;

  for (const entry of monthEntries) {
    if (entry.type === 'adiantamento') advances += entry.amount;
    else if (entry.type === 'comissao') bonuses += entry.amount;
    else if (entry.type === 'salario') paidSalary += entry.amount;
    else if (entry.type === 'desconto') discounts += entry.amount;
  }

  const remainingBalance =
    employee.baseSalary + bonuses - advances - paidSalary - discounts;

  return {
    employee,
    advances,
    bonuses,
    paidSalary,
    discounts,
    remainingBalance,
  };
}

export const TRASH_RETENTION_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface TrashRetentionStatus {
  isDeleted: boolean;
  daysElapsed: number;
  daysRemaining: number;
  canPermanentlyDelete: boolean;
  deletedDateISO: string;
  unlockDateISO: string;
}

export function getTrashRetentionStatus(
  deletedAt?: string,
  now: Date = new Date()
): TrashRetentionStatus {
  const trimmed = (deletedAt ?? '').trim();
  if (!trimmed) {
    return {
      isDeleted: false,
      daysElapsed: 0,
      daysRemaining: TRASH_RETENTION_DAYS,
      canPermanentlyDelete: false,
      deletedDateISO: '',
      unlockDateISO: '',
    };
  }

  const normalizedInput = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T00:00:00.000Z`
    : trimmed;
  const deletedMs = Date.parse(normalizedInput);
  if (!Number.isFinite(deletedMs)) {
    return {
      isDeleted: true,
      daysElapsed: 0,
      daysRemaining: TRASH_RETENTION_DAYS,
      canPermanentlyDelete: false,
      deletedDateISO: trimmed.slice(0, 10),
      unlockDateISO: '',
    };
  }

  const diffMs = Math.max(0, now.getTime() - deletedMs);
  const daysElapsed = Math.floor(diffMs / MS_PER_DAY);
  const daysRemaining = Math.max(0, TRASH_RETENTION_DAYS - daysElapsed);
  const unlockMs = deletedMs + TRASH_RETENTION_DAYS * MS_PER_DAY;

  return {
    isDeleted: true,
    daysElapsed,
    daysRemaining,
    canPermanentlyDelete: daysElapsed >= TRASH_RETENTION_DAYS,
    deletedDateISO: new Date(deletedMs).toISOString().slice(0, 10),
    unlockDateISO: new Date(unlockMs).toISOString().slice(0, 10),
  };
}

export function formatIsoDateBR(isoDate: string): string {
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

