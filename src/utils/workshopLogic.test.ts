import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateRevenueReport,
  applyStockDeduction,
  calculateEmployeePayrollSummary,
  calculateOrderTotals,
  formatCpfOrCnpjBR,
  getTrashRetentionStatus,
  isCustomerProfileComplete,
  TRASH_RETENTION_DAYS,
  validateQuickCustomerInput,
} from './workshopLogic';
import { parseViaCepPayload } from './viacep';
import type {
  Employee,
  FinancialTransaction,
  PartItem,
  PayrollEntry,
  ServiceOrder,
} from '../types/workshop';

test('quick customer registration requires only name and phone (CPF and plate optional)', () => {
  const valid = validateQuickCustomerInput({
    name: 'João da Silva',
    phone: '(11) 98888-7777',
  });
  assert.equal(valid.valid, true);

  const missingName = validateQuickCustomerInput({
    name: ' ',
    phone: '11988887777',
  });
  assert.equal(missingName.valid, false);
  assert.ok(missingName.errors.name);

  const shortPhone = validateQuickCustomerInput({
    name: 'Maria Oliveira',
    phone: '11988',
  });
  assert.equal(shortPhone.valid, false);
  assert.ok(shortPhone.errors.phone);
});

test('ViaCEP parser maps valid response and handles erro: true', () => {
  const ok = parseViaCepPayload({
    cep: '01001-000',
    logradouro: 'Praça da Sé',
    complemento: 'lado ímpar',
    bairro: 'Sé',
    localidade: 'São Paulo',
    uf: 'SP',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.address?.street, 'Praça da Sé');
  assert.equal(ok.address?.city, 'São Paulo');
  assert.equal(ok.address?.state, 'SP');

  const notFound = parseViaCepPayload({ erro: true });
  assert.equal(notFound.ok, false);
  assert.ok(notFound.error);
});

test('calculateOrderTotals computes services, parts, discount, and net total accurately for 15+ lines', () => {
  const items = [
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `s-${i}`,
      kind: 'service' as const,
      description: `Serviço ${i + 1}`,
      qty: 1,
      unitPrice: 100,
    })),
    ...Array.from({ length: 10 }, (_, i) => ({
      id: `p-${i}`,
      kind: 'part' as const,
      description: `Peça ${i + 1}`,
      qty: 2,
      unitPrice: 50,
    })),
  ];

  const totals = calculateOrderTotals(items, 150);
  assert.equal(totals.servicesSubtotal, 800);
  assert.equal(totals.partsSubtotal, 1000);
  assert.equal(totals.grossTotal, 1800);
  assert.equal(totals.discount, 150);
  assert.equal(totals.netTotal, 1650);
  assert.equal(totals.totalItemsCount, 18);
  assert.equal(totals.totalUnitsCount, 28);
});

test('applyStockDeduction subtracts sold part quantities without going negative', () => {
  const parts: PartItem[] = [
    {
      id: 'p1',
      sku: 'FO-101',
      name: 'Filtro de Óleo',
      category: 'Filtros',
      costPrice: 20,
      salePrice: 45,
      stock: 10,
      minStock: 3,
      supplier: 'Distribuidora Auto',
    },
    {
      id: 'p2',
      sku: 'OL-5W30',
      name: 'Óleo 5W30',
      category: 'Lubrificantes',
      costPrice: 30,
      salePrice: 65,
      stock: 2,
      minStock: 5,
      supplier: 'LubriMax',
    },
  ];

  const updated = applyStockDeduction(parts, [
    { id: '1', kind: 'part', refId: 'p1', description: 'Filtro', qty: 3, unitPrice: 45 },
    { id: '2', kind: 'part', refId: 'p2', description: 'Óleo', qty: 4, unitPrice: 65 },
  ]);

  assert.equal(updated[0].stock, 7);
  assert.equal(updated[1].stock, 0);
});

test('aggregateRevenueReport builds weekly, monthly, and annual buckets correctly', () => {
  const orders: ServiceOrder[] = [
    {
      id: 'os1',
      orderNumber: 'OS-1001',
      customerId: 'c1',
      customerName: 'Carlos',
      customerPhone: '11999998888',
      vehiclePlate: 'ABC1D23',
      vehicleModel: 'Gol 1.6',
      vehicleKm: '85000',
      status: 'entregue',
      scheduledDate: '2026-12-11',
      scheduledTime: '09:00',
      mechanicName: 'Marcos',
      paymentMethod: 'pix',
      paid: true,
      discount: 0,
      notes: '',
      items: [
        { id: 'i1', kind: 'service', description: 'Revisão', qty: 1, unitPrice: 300 },
        { id: 'i2', kind: 'part', description: 'Kit', qty: 1, unitPrice: 200 },
      ],
      createdAt: '2026-12-11T09:00:00',
      completedAt: '2026-12-11',
    },
  ];
  const tx: FinancialTransaction[] = [
    {
      id: 't1',
      kind: 'despesa',
      category: 'Aluguel',
      description: 'Aluguel galpão',
      amount: 150,
      date: '2026-12-11',
    },
  ];
  const payroll: PayrollEntry[] = [
    {
      id: 'pr1',
      employeeId: 'e1',
      employeeName: 'Marcos',
      type: 'adiantamento',
      amount: 100,
      date: '2026-12-11',
      monthKey: '2026-12',
      description: 'Vale semanal',
    },
  ];

  const weekly = aggregateRevenueReport(orders, tx, payroll, 'weekly', '2026-12-11');
  assert.equal(weekly.buckets.length, 7);
  assert.equal(weekly.totalRevenue, 500);
  assert.equal(weekly.totalExpenses, 250);
  assert.equal(weekly.netProfit, 250);

  const monthly = aggregateRevenueReport(orders, tx, payroll, 'monthly', '2026-12-11');
  assert.equal(monthly.buckets.length, 6);
  assert.equal(monthly.totalRevenue, 500);

  const annual = aggregateRevenueReport(orders, tx, payroll, 'annual', '2026-12-11');
  assert.equal(annual.buckets.length, 4);
  assert.equal(annual.totalRevenue, 500);
});

test('calculateEmployeePayrollSummary deducts advances and paid salary from base + bonuses', () => {
  const emp: Employee = {
    id: 'e1',
    name: 'Marcos Oliveira',
    role: 'Mecânico Chefe',
    phone: '(11) 97777-6666',
    baseSalary: 3800,
    commissionRate: 5,
    active: true,
  };
  const entries: PayrollEntry[] = [
    {
      id: '1',
      employeeId: 'e1',
      employeeName: 'Marcos Oliveira',
      type: 'adiantamento',
      amount: 800,
      date: '2026-12-05',
      monthKey: '2026-12',
      description: 'Vale quinzenal',
    },
    {
      id: '2',
      employeeId: 'e1',
      employeeName: 'Marcos Oliveira',
      type: 'comissao',
      amount: 450,
      date: '2026-12-10',
      monthKey: '2026-12',
      description: 'Comissão semana 1',
    },
  ];

  const summary = calculateEmployeePayrollSummary(emp, entries, '2026-12');
  assert.equal(summary.advances, 800);
  assert.equal(summary.bonuses, 450);
  assert.equal(summary.remainingBalance, 3450);
});

test('formatCpfOrCnpjBR formats both 11-digit CPF and 14-digit CNPJ and validates profile completion', () => {
  assert.equal(formatCpfOrCnpjBR('12345678901'), '123.456.789-01');
  assert.equal(formatCpfOrCnpjBR('12345678000199'), '12.345.678/0001-99');

  const completeWithCnpj = isCustomerProfileComplete({
    id: 'c1',
    name: 'Transportadora Teste LTDA',
    phone: '(11) 99999-0000',
    cpf: '12.345.678/0001-99',
    email: '',
    notes: '',
    address: {
      cep: '01001-000',
      street: 'Praça da Sé',
      number: '10',
      complement: '',
      neighborhood: 'Sé',
      city: 'São Paulo',
      state: 'SP',
    },
    vehicles: [
      { id: 'v1', plate: 'ABC1D23', brandModel: 'Fiorino', year: '2022', color: '', km: '' },
    ],
    createdAt: '2026-12-11',
    isQuickRegistration: false,
  });
  assert.equal(completeWithCnpj, true);
});

test('getTrashRetentionStatus locks permanent deletion until 90 days have elapsed', () => {
  const now = new Date('2026-12-11T12:00:00.000Z');

  const active = getTrashRetentionStatus(undefined, now);
  assert.equal(active.isDeleted, false);
  assert.equal(active.canPermanentlyDelete, false);

  const day0 = getTrashRetentionStatus('2026-12-11T10:00:00.000Z', now);
  assert.equal(day0.isDeleted, true);
  assert.equal(day0.daysElapsed, 0);
  assert.equal(day0.daysRemaining, TRASH_RETENTION_DAYS);
  assert.equal(day0.canPermanentlyDelete, false);

  // 89 days before 2026-12-11 is 2026-09-13
  const day89 = getTrashRetentionStatus('2026-09-13T12:00:00.000Z', now);
  assert.equal(day89.daysElapsed, 89);
  assert.equal(day89.daysRemaining, 1);
  assert.equal(day89.canPermanentlyDelete, false);

  // 90 days before 2026-12-11 is 2026-09-12
  const day90 = getTrashRetentionStatus('2026-09-12T12:00:00.000Z', now);
  assert.equal(day90.daysElapsed, 90);
  assert.equal(day90.daysRemaining, 0);
  assert.equal(day90.canPermanentlyDelete, true);
});

test('aggregateRevenueReport ignores soft-deleted orders', () => {
  const activeOrder: ServiceOrder = {
    id: 'os-active',
    orderNumber: 'OS-2001',
    customerId: 'c1',
    customerName: 'Ativo',
    customerPhone: '11999998888',
    vehiclePlate: 'ABC1D23',
    vehicleModel: 'Onix',
    vehicleKm: '20000',
    status: 'entregue',
    scheduledDate: '2026-12-11',
    scheduledTime: '09:00',
    mechanicName: 'Equipe',
    paymentMethod: 'pix',
    paid: true,
    discount: 0,
    notes: '',
    items: [{ id: 'i1', kind: 'service', description: 'Troca de óleo', qty: 1, unitPrice: 200 }],
    createdAt: '2026-12-11',
    completedAt: '2026-12-11',
  };
  const trashedOrder: ServiceOrder = {
    ...activeOrder,
    id: 'os-trashed',
    orderNumber: 'OS-2002',
    deletedAt: '2026-12-11T10:00:00.000Z',
  };

  const report = aggregateRevenueReport([activeOrder, trashedOrder], [], [], 'weekly', '2026-12-11');
  assert.equal(report.totalRevenue, 200);
  assert.equal(report.completedOrders, 1);
});

