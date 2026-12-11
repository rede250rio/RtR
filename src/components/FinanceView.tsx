import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Plus,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Employee,
  FinancialTransaction,
  PayrollEntry,
  PayrollEntryType,
  RevenueGranularity,
  ServiceOrder,
} from '../types/workshop';
import {
  aggregateRevenueReport,
  calculateEmployeePayrollSummary,
  formatCurrencyBRL,
  formatPhoneBR,
} from '../utils/workshopLogic';

interface FinanceViewProps {
  orders: ServiceOrder[];
  transactions: FinancialTransaction[];
  employees: Employee[];
  payrollEntries: PayrollEntry[];
  onAddTransaction: (tx: FinancialTransaction) => void;
  onAddPayrollEntry: (entry: PayrollEntry) => void;
  onAddEmployee: (employee: Employee) => void;
}

const PAYROLL_TYPE_LABEL: Record<PayrollEntryType, string> = {
  adiantamento: 'Adiantamento (Vale)',
  salario: 'Pagamento de Salário',
  comissao: 'Comissão / Bônus',
  desconto: 'Desconto',
};

export function FinanceView({
  orders,
  transactions,
  employees,
  payrollEntries,
  onAddTransaction,
  onAddPayrollEntry,
  onAddEmployee,
}: FinanceViewProps) {
  const today = new Date().toISOString().slice(0, 10);
  const currentMonthKey = today.slice(0, 7);

  const [granularity, setGranularity] = useState<RevenueGranularity>('weekly');
  const [subTab, setSubTab] = useState<'overview' | 'payroll' | 'ledger'>('overview');
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);

  // Add Financial Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txKind, setTxKind] = useState<'receita' | 'despesa'>('despesa');
  const [txCategory, setTxCategory] = useState('Fornecedor de Peças');
  const [txDesc, setTxDesc] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(today);

  // Add Payroll Entry Modal (Vale / Salário / Comissão)
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payEmployeeId, setPayEmployeeId] = useState(employees[0]?.id ?? '');
  const [payType, setPayType] = useState<PayrollEntryType>('adiantamento');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(today);
  const [payDesc, setPayDesc] = useState('');

  // Add Employee Modal
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empRole, setEmpRole] = useState('Mecânico Automotivo');
  const [empPhone, setEmpPhone] = useState('');
  const [empSalary, setEmpSalary] = useState('');

  const report = useMemo(
    () =>
      aggregateRevenueReport(
        orders,
        transactions,
        payrollEntries,
        granularity,
        today
      ),
    [orders, transactions, payrollEntries, granularity, today]
  );

  const maxChartValue = useMemo(() => {
    const vals = report.buckets.flatMap((b) => [b.revenue, b.expenses]);
    return Math.max(100, ...vals);
  }, [report.buckets]);

  const payrollSummaries = useMemo(
    () =>
      employees.map((emp) =>
        calculateEmployeePayrollSummary(emp, payrollEntries, currentMonthKey)
      ),
    [employees, payrollEntries, currentMonthKey]
  );

  const totalPayrollRemaining = useMemo(
    () => payrollSummaries.reduce((sum, s) => sum + Math.max(0, s.remainingBalance), 0),
    [payrollSummaries]
  );

  const totalAdvancesMonth = useMemo(
    () => payrollSummaries.reduce((sum, s) => sum + s.advances, 0),
    [payrollSummaries]
  );

  const handleSaveTx = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(txAmount.replace(',', '.'));
    if (!txDesc.trim() || !Number.isFinite(amount) || amount <= 0) return;
    onAddTransaction({
      id: `tx-${Date.now()}`,
      kind: txKind,
      category: txCategory.trim() || 'Geral',
      description: txDesc.trim(),
      amount,
      date: txDate,
    });
    setTxDesc('');
    setTxAmount('');
    setTxModalOpen(false);
  };

  const handleSavePayroll = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(payAmount.replace(',', '.'));
    const emp = employees.find((item) => item.id === payEmployeeId);
    if (!emp || !Number.isFinite(amount) || amount <= 0) return;

    onAddPayrollEntry({
      id: `pay-${Date.now()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      type: payType,
      amount,
      date: payDate,
      monthKey: payDate.slice(0, 7),
      description: payDesc.trim() || PAYROLL_TYPE_LABEL[payType],
    });
    setPayAmount('');
    setPayDesc('');
    setPayModalOpen(false);
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const salary = Number(empSalary.replace(',', '.'));
    if (!empName.trim() || !Number.isFinite(salary) || salary <= 0) return;
    const newEmp: Employee = {
      id: `emp-${Date.now()}`,
      name: empName.trim(),
      role: empRole.trim() || 'Mecânico',
      phone: formatPhoneBR(empPhone),
      baseSalary: salary,
      commissionRate: 5,
      active: true,
    };
    onAddEmployee(newEmp);
    setPayEmployeeId(newEmp.id);
    setEmpName('');
    setEmpPhone('');
    setEmpSalary('');
    setEmpModalOpen(false);
  };

  const openQuickPayroll = (employeeId: string, type: PayrollEntryType) => {
    setPayEmployeeId(employeeId);
    setPayType(type);
    setPayModalOpen(true);
  };

  return (
    <section className="space-y-5">
      {/* Header & Top Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Financeiro, Relatórios & Equipe
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Faturamento semanal, mensal e anual · Despesas · Pagamentos e adiantamentos (vales) da equipe
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (employees.length === 0) {
                setEmpModalOpen(true);
                return;
              }
              if (!payEmployeeId || !employees.some((e) => e.id === payEmployeeId)) {
                setPayEmployeeId(employees[0].id);
              }
              setPayType('adiantamento');
              setPayModalOpen(true);
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-4 h-4 text-orange-600" aria-hidden="true" />
            <span>Lançar Vale / Salário</span>
          </button>

          <button
            type="button"
            onClick={() => setTxModalOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nova Movimentação</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-fit overflow-x-auto">
        {(
          [
            { id: 'overview', label: 'Relatórios & Gráficos' },
            { id: 'payroll', label: `Colaboradores & Vales (${employees.length})` },
            { id: 'ledger', label: 'Extrato de Caixa' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              subTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Period Selector & KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Período de Análise
          </h2>
          <p className="text-xs text-slate-500">
            Compare faturamento bruto, saídas (despesas + equipe) e lucro líquido
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'weekly', label: 'Semanal (7 dias)' },
              { id: 'monthly', label: 'Mensal (6 meses)' },
              { id: 'annual', label: 'Anual (4 anos)' },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setGranularity(g.id);
                setHoveredBucketIdx(null);
              }}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                granularity === g.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Faturamento no Período</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          </div>
          <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatCurrencyBRL(report.totalRevenue)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
            {report.completedOrders} OS · Ticket médio {formatCurrencyBRL(report.averageTicket)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Despesas & Folha</span>
            <ArrowDownRight className="w-4 h-4 text-red-600" aria-hidden="true" />
          </div>
          <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatCurrencyBRL(report.totalExpenses)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Fornecedores, custos fixos e equipe
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Lucro Líquido</span>
            <Banknote className="w-4 h-4 text-orange-600" aria-hidden="true" />
          </div>
          <div
            className={`font-mono text-xl sm:text-2xl font-bold tabular-nums mt-1 ${
              report.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatCurrencyBRL(report.netProfit)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Receitas menos despesas do período
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Saldo Folha (Mês Atual)</span>
            <Users className="w-4 h-4 text-slate-600" aria-hidden="true" />
          </div>
          <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatCurrencyBRL(totalPayrollRemaining)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
            Adiantamentos/Vales: {formatCurrencyBRL(totalAdvancesMonth)}
          </div>
        </div>
      </div>

      {/* TAB 1: Overview Charts + Table */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Interactive SVG Revenue vs Expenses Chart */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Gráfico de Faturamento vs Saídas
                </h3>
                <p className="text-xs text-slate-500">
                  Passe o dedo ou mouse sobre as barras para ver os valores exatos
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-orange-600 inline-block" />
                  Faturamento
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-slate-800 inline-block" />
                  Despesas
                </span>
              </div>
            </div>

            {/* Responsive SVG Bar Chart */}
            <div className="w-full overflow-x-auto">
              <div className="min-w-[440px]">
                <svg
                  viewBox="0 0 640 240"
                  role="img"
                  aria-label="Gráfico comparativo de faturamento e despesas"
                  className="w-full h-60 overflow-visible"
                >
                  {/* Horizontal Gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = 195 - ratio * 165;
                    const val = maxChartValue * ratio;
                    return (
                      <g key={ratio}>
                        <line
                          x1="64"
                          y1={y}
                          x2="625"
                          y2={y}
                          stroke="#e2e8f0"
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                        />
                        <text
                          x="58"
                          y={y + 4}
                          textAnchor="end"
                          className="fill-slate-400 text-[10px] font-mono"
                        >
                          {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Math.round(val)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Bars */}
                  {report.buckets.map((bucket, idx) => {
                    const slotWidth = 550 / Math.max(1, report.buckets.length);
                    const groupCenter = 72 + idx * slotWidth + slotWidth / 2;
                    const barWidth = Math.min(26, slotWidth * 0.28);
                    const revH = Math.max(2, (bucket.revenue / maxChartValue) * 165);
                    const expH = Math.max(2, (bucket.expenses / maxChartValue) * 165);
                    const isHovered = hoveredBucketIdx === idx;

                    return (
                      <g
                        key={bucket.key}
                        onMouseEnter={() => setHoveredBucketIdx(idx)}
                        onMouseLeave={() => setHoveredBucketIdx(null)}
                        onClick={() => setHoveredBucketIdx(idx)}
                        className="cursor-pointer"
                      >
                        {isHovered && (
                          <rect
                            x={groupCenter - barWidth - 10}
                            y={20}
                            width={barWidth * 2 + 24}
                            height={180}
                            rx={6}
                            fill="#f1f5f9"
                          />
                        )}
                        <rect
                          x={groupCenter - barWidth - 2}
                          y={195 - revH}
                          width={barWidth}
                          height={revH}
                          rx={4}
                          fill="#ea580c"
                        />
                        <rect
                          x={groupCenter + 2}
                          y={195 - expH}
                          width={barWidth}
                          height={expH}
                          rx={4}
                          fill="#1e293b"
                        />
                        <text
                          x={groupCenter}
                          y={216}
                          textAnchor="middle"
                          className="fill-slate-600 text-[11px] font-semibold"
                        >
                          {bucket.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Active Bucket Readout */}
            {hoveredBucketIdx !== null && report.buckets[hoveredBucketIdx] && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">
                  {report.buckets[hoveredBucketIdx].label}
                </span>
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                  <span className="text-orange-700 font-semibold">
                    Fat: {formatCurrencyBRL(report.buckets[hoveredBucketIdx].revenue)}
                  </span>
                  <span className="text-slate-700 font-semibold">
                    Desp: {formatCurrencyBRL(report.buckets[hoveredBucketIdx].expenses)}
                  </span>
                  <span className="text-emerald-700 font-bold">
                    Lucro: {formatCurrencyBRL(report.buckets[hoveredBucketIdx].profit)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Breakdown Table */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200">
              <h3 className="font-display text-base font-bold text-slate-900">
                Detalhamento por Período
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Período</th>
                    <th className="py-2.5 px-2 text-right">Faturamento</th>
                    <th className="py-2.5 px-2 text-right">Saídas</th>
                    <th className="py-2.5 px-3 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {report.buckets.map((b) => (
                    <tr key={b.key} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-sans font-semibold text-slate-800">
                        {b.label}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-900">
                        {formatCurrencyBRL(b.revenue)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-600">
                        {formatCurrencyBRL(b.expenses)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold ${
                          b.profit >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {formatCurrencyBRL(b.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Collaborators, Payroll & Advances (Vales) */}
      {subTab === 'payroll' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Folha de Pagamento & Adiantamentos ({currentMonthKey})
            </h3>
            <button
              type="button"
              onClick={() => setEmpModalOpen(true)}
              className="min-h-[42px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Novo Colaborador</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {payrollSummaries.map((summary) => (
              <article
                key={summary.employee.id}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="font-display text-lg font-bold text-slate-900">
                      {summary.employee.name}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {summary.employee.role} ·{' '}
                      <span className="font-mono">{summary.employee.phone}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Saldo a Pagar</div>
                    <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                      {formatCurrencyBRL(summary.remainingBalance)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                  <div>
                    <div className="text-slate-500">Salário Base</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatCurrencyBRL(summary.employee.baseSalary)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Comissões</div>
                    <div className="font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
                      +{formatCurrencyBRL(summary.bonuses)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Vales / Adiant.</div>
                    <div className="font-mono font-semibold text-amber-700 tabular-nums mt-0.5">
                      -{formatCurrencyBRL(summary.advances)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Já Pago</div>
                    <div className="font-mono font-semibold text-slate-700 tabular-nums mt-0.5">
                      {formatCurrencyBRL(summary.paidSalary)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openQuickPayroll(summary.employee.id, 'adiantamento')}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    + Registrar Vale
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickPayroll(summary.employee.id, 'comissao')}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    + Lançar Comissão
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickPayroll(summary.employee.id, 'salario')}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Pagar Salário
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* Payroll History */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h4 className="font-display text-sm font-bold text-slate-900">
                Histórico de Pagamentos e Vales Lançados
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-4">Data</th>
                    <th className="py-2.5 px-3">Colaborador</th>
                    <th className="py-2.5 px-3">Tipo</th>
                    <th className="py-2.5 px-3">Descrição</th>
                    <th className="py-2.5 px-4 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payrollEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                        {entry.date}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {entry.employeeName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {PAYROLL_TYPE_LABEL[entry.type]}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{entry.description}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatCurrencyBRL(entry.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Full Ledger */}
      {subTab === 'ledger' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900">
              Movimentações de Caixa (Despesas & Receitas Extras)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-3">Tipo</th>
                  <th className="py-3 px-3">Categoria</th>
                  <th className="py-3 px-3">Descrição</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {tx.date}
                    </td>
                    <td className="py-3 px-3 font-semibold">
                      <span
                        className={
                          tx.kind === 'receita' ? 'text-emerald-700' : 'text-red-700'
                        }
                      >
                        {tx.kind === 'receita' ? 'Entrada' : 'Saída'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-700">{tx.category}</td>
                    <td className="py-3 px-3 text-slate-900">{tx.description}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                        tx.kind === 'receita' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {tx.kind === 'receita' ? '+' : '-'}
                      {formatCurrencyBRL(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: New Transaction */}
      {txModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Nova movimentação financeira"
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs p-4 flex items-center justify-center"
        >
          <form
            onSubmit={handleSaveTx}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Nova Movimentação
              </h2>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                aria-label="Fechar movimentação"
                className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTxKind('despesa')}
                className={`min-h-[44px] rounded-lg text-xs font-semibold border cursor-pointer ${
                  txKind === 'despesa'
                    ? 'bg-red-50 border-red-500 text-red-700'
                    : 'bg-white border-slate-300 text-slate-700'
                }`}
              >
                Despesa / Saída
              </button>
              <button
                type="button"
                onClick={() => setTxKind('receita')}
                className={`min-h-[44px] rounded-lg text-xs font-semibold border cursor-pointer ${
                  txKind === 'receita'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    : 'bg-white border-slate-300 text-slate-700'
                }`}
              >
                Receita Extra
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="tx-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                  Categoria
                </label>
                <input
                  id="tx-cat"
                  type="text"
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label htmlFor="tx-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Descrição
                </label>
                <input
                  id="tx-desc"
                  type="text"
                  required
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  placeholder="Ex.: Compra de peças / Conta de luz"
                  className="w-full min-h-[44px] px-3 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tx-val" className="block text-xs font-semibold text-slate-700 mb-1">
                    Valor (R$)
                  </label>
                  <input
                    id="tx-val"
                    type="text"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="250,00"
                    className="w-full min-h-[44px] px-3 text-sm font-mono rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label htmlFor="tx-date" className="block text-xs font-semibold text-slate-700 mb-1">
                    Data
                  </label>
                  <input
                    id="tx-date"
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 text-sm font-mono rounded-lg border border-slate-300"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Payroll Entry (Vale / Salário / Comissão) */}
      {payModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lançar pagamento ou vale de colaborador"
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs p-4 flex items-center justify-center"
        >
          <form
            onSubmit={handleSavePayroll}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Pagamento / Adiantamento de Equipe
              </h2>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                aria-label="Fechar pagamento"
                className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="pay-emp" className="block text-xs font-semibold text-slate-700 mb-1">
                  Colaborador
                </label>
                <select
                  id="pay-emp"
                  value={payEmployeeId}
                  onChange={(e) => setPayEmployeeId(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pay-type" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tipo de Lançamento
                </label>
                <select
                  id="pay-type"
                  value={payType}
                  onChange={(e) => setPayType(e.target.value as PayrollEntryType)}
                  className="w-full min-h-[44px] px-3 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="adiantamento">Adiantamento (Vale)</option>
                  <option value="salario">Pagamento de Salário</option>
                  <option value="comissao">Comissão / Bônus</option>
                  <option value="desconto">Desconto</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pay-amount" className="block text-xs font-semibold text-slate-700 mb-1">
                    Valor (R$)
                  </label>
                  <input
                    id="pay-amount"
                    type="text"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="300,00"
                    className="w-full min-h-[44px] px-3 text-sm font-mono rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label htmlFor="pay-date" className="block text-xs font-semibold text-slate-700 mb-1">
                    Data
                  </label>
                  <input
                    id="pay-date"
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 text-sm font-mono rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pay-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Observação
                </label>
                <input
                  id="pay-desc"
                  type="text"
                  value={payDesc}
                  onChange={(e) => setPayDesc(e.target.value)}
                  placeholder="Ex.: Vale sexta-feira via PIX"
                  className="w-full min-h-[44px] px-3 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
              >
                Confirmar Lançamento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: New Employee */}
      {empModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cadastrar colaborador"
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs p-4 flex items-center justify-center"
        >
          <form
            onSubmit={handleSaveEmployee}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Novo Colaborador
              </h2>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                aria-label="Fechar cadastro de colaborador"
                className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="emp-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Completo
                </label>
                <input
                  id="emp-name"
                  type="text"
                  required
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label htmlFor="emp-role" className="block text-xs font-semibold text-slate-700 mb-1">
                  Função
                </label>
                <input
                  id="emp-role"
                  type="text"
                  value={empRole}
                  onChange={(e) => setEmpRole(e.target.value)}
                  className="w-full min-h-[44px] px-3 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="emp-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                    Telefone
                  </label>
                  <input
                    id="emp-phone"
                    type="tel"
                    value={empPhone}
                    onChange={(e) => setEmpPhone(formatPhoneBR(e.target.value))}
                    placeholder="(11) 99999-9999"
                    className="w-full min-h-[44px] px-3 text-sm font-mono rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label htmlFor="emp-sal" className="block text-xs font-semibold text-slate-700 mb-1">
                    Salário Base (R$)
                  </label>
                  <input
                    id="emp-sal"
                    type="text"
                    required
                    value={empSalary}
                    onChange={(e) => setEmpSalary(e.target.value)}
                    placeholder="3200"
                    className="w-full min-h-[44px] px-3 text-sm font-mono rounded-lg border border-slate-300"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
              >
                Cadastrar
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
