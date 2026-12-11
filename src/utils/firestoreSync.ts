import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Customer,
  Employee,
  FinancialTransaction,
  OrderStatus,
  PartItem,
  PaymentMethod,
  PayrollEntry,
  ServiceCatalogItem,
  ServiceOrder,
  WorkshopDatabase,
  WorkshopSettings,
} from '../types/workshop';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now()}`;
}

function clampStr(val: string | undefined, maxLen: number): string {
  return (val ?? '').slice(0, maxLen);
}

export function getWorkshopIdForUser(uid: string): string {
  return sanitizeId(`ws-${uid}`);
}

export async function ensureUserAndWorkshop(
  user: User,
  defaultSettings: WorkshopSettings
): Promise<string> {
  const uid = sanitizeId(user.uid);
  const workshopId = getWorkshopIdForUser(uid);

  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid,
        email: clampStr(user.email ?? `${uid}@workshop.local`, 180),
        displayName: clampStr(user.displayName ?? 'Equipe Oficina', 120),
        defaultWorkshopId: workshopId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  const wsPath = `workshops/${workshopId}`;
  try {
    const wsRef = doc(db, 'workshops', workshopId);
    const wsSnap = await getDoc(wsRef);
    if (!wsSnap.exists()) {
      await setDoc(wsRef, {
        id: workshopId,
        ownerId: uid,
        name: clampStr(defaultSettings.name || 'Minha Oficina', 120),
        cnpj: clampStr(defaultSettings.cnpj, 32),
        phone: clampStr(defaultSettings.phone, 32),
        email: clampStr(defaultSettings.email, 160),
        address: clampStr(defaultSettings.address, 240),
        warrantyDays: Math.max(0, Math.min(3650, defaultSettings.warrantyDays ?? 90)),
        logoDataUrl: clampStr(defaultSettings.logoDataUrl, 300000),
        logoDisplayMode: defaultSettings.logoDisplayMode ?? 'name_only',
        receiptFooterNote: clampStr(defaultSettings.receiptFooterNote, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }

  return workshopId;
}

export async function saveWorkshopSettingsToFirestore(
  workshopId: string,
  settings: WorkshopSettings
) {
  const wsPath = `workshops/${workshopId}`;
  try {
    await updateDoc(doc(db, 'workshops', workshopId), {
      name: clampStr(settings.name || 'Minha Oficina', 120),
      cnpj: clampStr(settings.cnpj, 32),
      phone: clampStr(settings.phone, 32),
      email: clampStr(settings.email, 160),
      address: clampStr(settings.address, 240),
      warrantyDays: Math.max(0, Math.min(3650, Number(settings.warrantyDays) || 0)),
      logoDataUrl: clampStr(settings.logoDataUrl, 300000),
      logoDisplayMode: settings.logoDisplayMode ?? 'name_only',
      receiptFooterNote: clampStr(settings.receiptFooterNote, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, wsPath);
  }
}

export async function fetchWorkshopDatabaseFromFirestore(
  workshopId: string,
  fallbackSettings: WorkshopSettings,
  fallbackServices: ServiceCatalogItem[]
): Promise<{ db: WorkshopDatabase; isEmpty: boolean }> {
  const wsPath = `workshops/${workshopId}`;
  let settings = fallbackSettings;
  try {
    const wsSnap = await getDoc(doc(db, 'workshops', workshopId));
    if (wsSnap.exists()) {
      const d = wsSnap.data();
      settings = {
        name: String(d.name ?? fallbackSettings.name),
        cnpj: String(d.cnpj ?? fallbackSettings.cnpj),
        phone: String(d.phone ?? fallbackSettings.phone),
        email: String(d.email ?? fallbackSettings.email ?? ''),
        address: String(d.address ?? fallbackSettings.address),
        warrantyDays: Number(d.warrantyDays ?? fallbackSettings.warrantyDays),
        logoDataUrl: String(d.logoDataUrl ?? fallbackSettings.logoDataUrl ?? ''),
        logoDisplayMode:
          (d.logoDisplayMode as WorkshopSettings['logoDisplayMode']) ??
          fallbackSettings.logoDisplayMode ??
          'name_only',
        receiptFooterNote: String(
          d.receiptFooterNote ?? fallbackSettings.receiptFooterNote ?? ''
        ),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, wsPath);
  }

  const loadCol = async <T,>(colName: string): Promise<T[]> => {
    const colPath = `workshops/${workshopId}/${colName}`;
    try {
      const q = query(collection(db, 'workshops', workshopId, colName), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  };

  const toDateStr = (rawDate: unknown, rawTimestamp: unknown): string => {
    if (typeof rawDate === 'string' && rawDate.length > 0) return rawDate;
    if (
      rawTimestamp &&
      typeof rawTimestamp === 'object' &&
      'toDate' in rawTimestamp &&
      typeof (rawTimestamp as { toDate: () => Date }).toDate === 'function'
    ) {
      return (rawTimestamp as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
    }
    return new Date().toISOString().slice(0, 10);
  };

  const [rawCustomers, parts, services, rawOrders, employees, payrollEntries, rawTransactions] =
    await Promise.all([
      loadCol<Record<string, unknown>>('customers'),
      loadCol<PartItem>('parts'),
      loadCol<ServiceCatalogItem>('services'),
      loadCol<Record<string, unknown>>('orders'),
      loadCol<Employee>('employees'),
      loadCol<PayrollEntry>('payrollEntries'),
      loadCol<Record<string, unknown>>('transactions'),
    ]);

  const customers: Customer[] = rawCustomers.map((c) => ({
    id: String(c.id ?? ''),
    name: String(c.name ?? ''),
    phone: String(c.phone ?? ''),
    cpf: String(c.cpf ?? ''),
    email: String(c.email ?? ''),
    notes: String(c.notes ?? ''),
    address: (c.address as Customer['address']) ?? {
      cep: '',
      street: '',
      number: '',
      complement: '',
      neighborhood: '',
      city: '',
      state: '',
    },
    vehicles: Array.isArray(c.vehicles) ? (c.vehicles as Customer['vehicles']) : [],
    createdAt: toDateStr(c.createdDate, c.createdAt),
    isQuickRegistration: Boolean(c.isQuickRegistration),
    deletedAt: typeof c.deletedAt === 'string' && c.deletedAt.length > 0 ? c.deletedAt : undefined,
  }));

  const orders: ServiceOrder[] = rawOrders.map((o) => ({
    id: String(o.id ?? ''),
    orderNumber: String(o.orderNumber ?? ''),
    customerId: String(o.customerId ?? ''),
    customerName: String(o.customerName ?? ''),
    customerPhone: String(o.customerPhone ?? ''),
    vehicleId: typeof o.vehicleId === 'string' && o.vehicleId.length > 0 ? o.vehicleId : undefined,
    vehiclePlate: String(o.vehiclePlate ?? ''),
    vehicleModel: String(o.vehicleModel ?? ''),
    vehicleKm: String(o.vehicleKm ?? ''),
    status: (o.status as OrderStatus) ?? 'agendado',
    scheduledDate: String(o.scheduledDate ?? ''),
    scheduledTime: String(o.scheduledTime ?? ''),
    mechanicName: String(o.mechanicName ?? ''),
    paymentMethod: (o.paymentMethod as PaymentMethod) ?? 'pendente',
    paid: Boolean(o.paid),
    discount: Number(o.discount ?? 0),
    notes: String(o.notes ?? ''),
    items: Array.isArray(o.items) ? (o.items as ServiceOrder['items']) : [],
    createdAt: toDateStr(o.createdDate, o.createdAt),
    completedAt:
      typeof o.completedAt === 'string' && o.completedAt.length > 0 ? o.completedAt : undefined,
    deletedAt: typeof o.deletedAt === 'string' && o.deletedAt.length > 0 ? o.deletedAt : undefined,
  }));

  const transactions: FinancialTransaction[] = rawTransactions.map((tx) => ({
    id: String(tx.id ?? ''),
    kind: (tx.kind as FinancialTransaction['kind']) ?? 'receita',
    category: String(tx.category ?? ''),
    description: String(tx.description ?? ''),
    amount: Number(tx.amount ?? 0),
    date: String(tx.date ?? ''),
    orderId: typeof tx.orderId === 'string' && tx.orderId.length > 0 ? tx.orderId : undefined,
  }));

  const isEmpty =
    customers.length === 0 &&
    parts.length === 0 &&
    orders.length === 0 &&
    employees.length === 0;

  return {
    isEmpty,
    db: {
      settings,
      customers,
      parts,
      services: services.length > 0 ? services : fallbackServices,
      orders,
      employees,
      payrollEntries,
      transactions,
    },
  };
}

function buildCustomerDocPayload(customer: Customer, ownerId: string, isCreate: boolean) {
  const base = {
    id: sanitizeId(customer.id),
    ownerId,
    name: clampStr(customer.name, 120),
    phone: clampStr(customer.phone, 32),
    cpf: clampStr(customer.cpf, 20),
    email: clampStr(customer.email, 160),
    notes: clampStr(customer.notes, 500),
    address: {
      cep: clampStr(customer.address.cep, 16),
      street: clampStr(customer.address.street, 140),
      number: clampStr(customer.address.number, 24),
      complement: clampStr(customer.address.complement, 100),
      neighborhood: clampStr(customer.address.neighborhood, 80),
      city: clampStr(customer.address.city, 80),
      state: clampStr(customer.address.state, 4),
    },
    vehicles: customer.vehicles.slice(0, 20),
    isQuickRegistration: Boolean(customer.isQuickRegistration),
    createdDate: clampStr(customer.createdAt, 20),
    deletedAt: clampStr(customer.deletedAt, 40),
    updatedAt: serverTimestamp(),
  };
  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

export async function saveCustomerToFirestore(
  workshopId: string,
  ownerId: string,
  customer: Customer
) {
  const id = sanitizeId(customer.id);
  const path = `workshops/${workshopId}/customers/${id}`;
  try {
    const ref = doc(db, 'workshops', workshopId, 'customers', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: clampStr(customer.name, 120),
        phone: clampStr(customer.phone, 32),
        cpf: clampStr(customer.cpf, 20),
        email: clampStr(customer.email, 160),
        notes: clampStr(customer.notes, 500),
        address: {
          cep: clampStr(customer.address.cep, 16),
          street: clampStr(customer.address.street, 140),
          number: clampStr(customer.address.number, 24),
          complement: clampStr(customer.address.complement, 100),
          neighborhood: clampStr(customer.address.neighborhood, 80),
          city: clampStr(customer.address.city, 80),
          state: clampStr(customer.address.state, 4),
        },
        vehicles: customer.vehicles.slice(0, 20),
        isQuickRegistration: Boolean(customer.isQuickRegistration),
        deletedAt: clampStr(customer.deletedAt, 40),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, buildCustomerDocPayload(customer, ownerId, true));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setCustomerDeletedAtInFirestore(
  workshopId: string,
  customerId: string,
  deletedAt?: string
) {
  const id = sanitizeId(customerId);
  const path = `workshops/${workshopId}/customers/${id}`;
  try {
    await updateDoc(doc(db, 'workshops', workshopId, 'customers', id), {
      deletedAt: clampStr(deletedAt, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function permanentlyDeleteCustomerInFirestore(
  workshopId: string,
  customerId: string
) {
  const id = sanitizeId(customerId);
  const path = `workshops/${workshopId}/customers/${id}`;
  try {
    await deleteDoc(doc(db, 'workshops', workshopId, 'customers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveOrderToFirestore(
  workshopId: string,
  ownerId: string,
  order: ServiceOrder
) {
  const id = sanitizeId(order.id);
  const path = `workshops/${workshopId}/orders/${id}`;
  try {
    await setDoc(doc(db, 'workshops', workshopId, 'orders', id), {
      id,
      ownerId,
      orderNumber: clampStr(order.orderNumber, 32),
      customerId: sanitizeId(order.customerId),
      customerName: clampStr(order.customerName, 120),
      customerPhone: clampStr(order.customerPhone, 32),
      vehicleId: clampStr(order.vehicleId ?? '', 128),
      vehiclePlate: clampStr(order.vehiclePlate, 16),
      vehicleModel: clampStr(order.vehicleModel, 120),
      vehicleKm: clampStr(order.vehicleKm, 24),
      status: order.status,
      scheduledDate: clampStr(order.scheduledDate, 20),
      scheduledTime: clampStr(order.scheduledTime, 10),
      mechanicName: clampStr(order.mechanicName, 100),
      paymentMethod: order.paymentMethod,
      paid: Boolean(order.paid),
      discount: Math.max(0, Number(order.discount) || 0),
      notes: clampStr(order.notes, 500),
      items: order.items.slice(0, 80),
      createdDate: clampStr(order.createdAt, 20),
      completedAt: clampStr(order.completedAt ?? '', 20),
      deletedAt: clampStr(order.deletedAt, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function setOrderDeletedAtInFirestore(
  workshopId: string,
  orderId: string,
  deletedAt?: string
) {
  const id = sanitizeId(orderId);
  const path = `workshops/${workshopId}/orders/${id}`;
  try {
    await updateDoc(doc(db, 'workshops', workshopId, 'orders', id), {
      deletedAt: clampStr(deletedAt, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function permanentlyDeleteOrderInFirestore(
  workshopId: string,
  orderId: string
) {
  const id = sanitizeId(orderId);
  const path = `workshops/${workshopId}/orders/${id}`;
  try {
    await deleteDoc(doc(db, 'workshops', workshopId, 'orders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateOrderStatusInFirestore(
  workshopId: string,
  orderId: string,
  status: OrderStatus,
  completedAt?: string
) {
  const id = sanitizeId(orderId);
  const path = `workshops/${workshopId}/orders/${id}`;
  try {
    await updateDoc(doc(db, 'workshops', workshopId, 'orders', id), {
      status,
      completedAt: clampStr(completedAt ?? '', 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markOrderPaidInFirestore(
  workshopId: string,
  orderId: string,
  paymentMethod: PaymentMethod,
  completedAt: string
) {
  const id = sanitizeId(orderId);
  const path = `workshops/${workshopId}/orders/${id}`;
  try {
    await updateDoc(doc(db, 'workshops', workshopId, 'orders', id), {
      paid: true,
      paymentMethod,
      completedAt: clampStr(completedAt, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function savePartToFirestore(
  workshopId: string,
  ownerId: string,
  part: PartItem
) {
  const id = sanitizeId(part.id);
  const path = `workshops/${workshopId}/parts/${id}`;
  try {
    const ref = doc(db, 'workshops', workshopId, 'parts', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        sku: clampStr(part.sku, 48),
        name: clampStr(part.name, 140),
        category: clampStr(part.category, 60),
        costPrice: Math.max(0, part.costPrice),
        salePrice: Math.max(0, part.salePrice),
        stock: Math.max(0, part.stock),
        minStock: Math.max(0, part.minStock),
        supplier: clampStr(part.supplier, 120),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        ownerId,
        sku: clampStr(part.sku, 48),
        name: clampStr(part.name, 140),
        category: clampStr(part.category, 60),
        costPrice: Math.max(0, part.costPrice),
        salePrice: Math.max(0, part.salePrice),
        stock: Math.max(0, part.stock),
        minStock: Math.max(0, part.minStock),
        supplier: clampStr(part.supplier, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePartStockInFirestore(
  workshopId: string,
  partId: string,
  nextStock: number
) {
  const id = sanitizeId(partId);
  const path = `workshops/${workshopId}/parts/${id}`;
  try {
    await updateDoc(doc(db, 'workshops', workshopId, 'parts', id), {
      stock: Math.max(0, nextStock),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveEmployeeToFirestore(
  workshopId: string,
  ownerId: string,
  emp: Employee
) {
  const id = sanitizeId(emp.id);
  const path = `workshops/${workshopId}/employees/${id}`;
  try {
    await setDoc(doc(db, 'workshops', workshopId, 'employees', id), {
      id,
      ownerId,
      name: clampStr(emp.name, 120),
      role: clampStr(emp.role, 80),
      phone: clampStr(emp.phone, 32),
      baseSalary: Math.max(0, emp.baseSalary),
      commissionRate: Math.max(0, Math.min(100, emp.commissionRate)),
      active: Boolean(emp.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function savePayrollEntryToFirestore(
  workshopId: string,
  ownerId: string,
  entry: PayrollEntry
) {
  const id = sanitizeId(entry.id);
  const path = `workshops/${workshopId}/payrollEntries/${id}`;
  try {
    await setDoc(doc(db, 'workshops', workshopId, 'payrollEntries', id), {
      id,
      ownerId,
      employeeId: sanitizeId(entry.employeeId),
      employeeName: clampStr(entry.employeeName, 120),
      type: entry.type,
      amount: Math.max(0.01, entry.amount),
      date: clampStr(entry.date, 20),
      monthKey: clampStr(entry.monthKey, 10),
      description: clampStr(entry.description, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveTransactionToFirestore(
  workshopId: string,
  ownerId: string,
  tx: FinancialTransaction
) {
  const id = sanitizeId(tx.id);
  const path = `workshops/${workshopId}/transactions/${id}`;
  try {
    await setDoc(doc(db, 'workshops', workshopId, 'transactions', id), {
      id,
      ownerId,
      kind: tx.kind,
      category: clampStr(tx.category, 80),
      description: clampStr(tx.description, 240),
      amount: Math.max(0.01, tx.amount),
      date: clampStr(tx.date, 20),
      orderId: clampStr(tx.orderId ?? '', 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function uploadLocalDatabaseToCloud(
  workshopId: string,
  ownerId: string,
  localDb: WorkshopDatabase
) {
  const path = `workshops/${workshopId}/batch-seed`;
  try {
    const batch = writeBatch(db);

    for (const c of localDb.customers.slice(0, 20)) {
      const id = sanitizeId(c.id);
      batch.set(
        doc(db, 'workshops', workshopId, 'customers', id),
        buildCustomerDocPayload(c, ownerId, true)
      );
    }

    for (const p of localDb.parts.slice(0, 30)) {
      const id = sanitizeId(p.id);
      batch.set(doc(db, 'workshops', workshopId, 'parts', id), {
        id,
        ownerId,
        sku: clampStr(p.sku, 48),
        name: clampStr(p.name, 140),
        category: clampStr(p.category, 60),
        costPrice: Math.max(0, p.costPrice),
        salePrice: Math.max(0, p.salePrice),
        stock: Math.max(0, p.stock),
        minStock: Math.max(0, p.minStock),
        supplier: clampStr(p.supplier, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const s of localDb.services.slice(0, 20)) {
      const id = sanitizeId(s.id);
      batch.set(doc(db, 'workshops', workshopId, 'services', id), {
        id,
        ownerId,
        name: clampStr(s.name, 140),
        category: clampStr(s.category, 60),
        price: Math.max(0, s.price),
        estimatedMinutes: Math.max(0, s.estimatedMinutes),
        iconKey: s.iconKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const o of localDb.orders.slice(0, 20)) {
      const id = sanitizeId(o.id);
      batch.set(doc(db, 'workshops', workshopId, 'orders', id), {
        id,
        ownerId,
        orderNumber: clampStr(o.orderNumber, 32),
        customerId: sanitizeId(o.customerId),
        customerName: clampStr(o.customerName, 120),
        customerPhone: clampStr(o.customerPhone, 32),
        vehicleId: clampStr(o.vehicleId ?? '', 128),
        vehiclePlate: clampStr(o.vehiclePlate, 16),
        vehicleModel: clampStr(o.vehicleModel, 120),
        vehicleKm: clampStr(o.vehicleKm, 24),
        status: o.status,
        scheduledDate: clampStr(o.scheduledDate, 20),
        scheduledTime: clampStr(o.scheduledTime, 10),
        mechanicName: clampStr(o.mechanicName, 100),
        paymentMethod: o.paymentMethod,
        paid: Boolean(o.paid),
        discount: Math.max(0, o.discount),
        notes: clampStr(o.notes, 500),
        items: o.items.slice(0, 80),
        createdDate: clampStr(o.createdAt, 20),
        completedAt: clampStr(o.completedAt ?? '', 20),
        deletedAt: clampStr(o.deletedAt, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const e of localDb.employees.slice(0, 20)) {
      const id = sanitizeId(e.id);
      batch.set(doc(db, 'workshops', workshopId, 'employees', id), {
        id,
        ownerId,
        name: clampStr(e.name, 120),
        role: clampStr(e.role, 80),
        phone: clampStr(e.phone, 32),
        baseSalary: Math.max(0, e.baseSalary),
        commissionRate: Math.max(0, Math.min(100, e.commissionRate)),
        active: Boolean(e.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const pe of localDb.payrollEntries.slice(0, 30)) {
      const id = sanitizeId(pe.id);
      batch.set(doc(db, 'workshops', workshopId, 'payrollEntries', id), {
        id,
        ownerId,
        employeeId: sanitizeId(pe.employeeId),
        employeeName: clampStr(pe.employeeName, 120),
        type: pe.type,
        amount: Math.max(0.01, pe.amount),
        date: clampStr(pe.date, 20),
        monthKey: clampStr(pe.monthKey, 10),
        description: clampStr(pe.description, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const tx of localDb.transactions.slice(0, 30)) {
      const id = sanitizeId(tx.id);
      batch.set(doc(db, 'workshops', workshopId, 'transactions', id), {
        id,
        ownerId,
        kind: tx.kind,
        category: clampStr(tx.category, 80),
        description: clampStr(tx.description, 240),
        amount: Math.max(0.01, tx.amount),
        date: clampStr(tx.date, 20),
        orderId: clampStr(tx.orderId ?? '', 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
