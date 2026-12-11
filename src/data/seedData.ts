import type { WorkshopDatabase, WorkshopSettings } from '../types/workshop';

export function createDefaultSettings(): WorkshopSettings {
  return {
    name: 'Minha Oficina Automotiva',
    cnpj: '',
    phone: '',
    email: '',
    address: '',
    warrantyDays: 90,
    logoDataUrl: '',
    logoDisplayMode: 'name_only',
    receiptFooterNote: '',
  };
}

export function createSeedDatabase(existingSettings?: WorkshopSettings): WorkshopDatabase {
  return {
    settings: existingSettings ?? createDefaultSettings(),
    customers: [],
    parts: [],
    services: [],
    orders: [],
    employees: [],
    payrollEntries: [],
    transactions: [],
  };
}
