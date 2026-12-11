import type { WorkshopDatabase, WorkshopSettings } from '../types/workshop';
import { createSeedDatabase } from '../data/seedData';

const STORAGE_KEY = 'oficina_gestor_pro_db_v2';

export function loadWorkshopDatabase(): WorkshopDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<WorkshopDatabase>;
    const fresh = createSeedDatabase();
    return {
      settings: parsed.settings
        ? { ...fresh.settings, ...parsed.settings }
        : fresh.settings,
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      parts: Array.isArray(parsed.parts) ? parsed.parts : [],
      services: Array.isArray(parsed.services) ? parsed.services : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      employees: Array.isArray(parsed.employees) ? parsed.employees : [],
      payrollEntries: Array.isArray(parsed.payrollEntries) ? parsed.payrollEntries : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    };
  } catch {
    return createSeedDatabase();
  }
}

export function saveWorkshopDatabase(db: WorkshopDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.error('Erro ao salvar dados localmente:', err);
  }
}

export function resetWorkshopDatabase(keepSettings?: WorkshopSettings): WorkshopDatabase {
  const fresh = createSeedDatabase(keepSettings);
  saveWorkshopDatabase(fresh);
  return fresh;
}
