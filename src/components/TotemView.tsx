import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  UserPlus,
  Wrench,
} from 'lucide-react';
import type {
  Customer,
  Employee,
  OrderLineItem,
  OrderStatus,
  PartItem,
  PaymentMethod,
  ServiceCatalogItem,
  ServiceOrder,
} from '../types/workshop';
import {
  calculateOrderTotals,
  formatCpfBR,
  formatCurrencyBRL,
  formatPhoneBR,
  formatPlateBR,
  validateQuickCustomerInput,
} from '../utils/workshopLogic';

interface TotemViewProps {
  customers: Customer[];
  services?: ServiceCatalogItem[];
  parts?: PartItem[];
  employees: Employee[];
  preselectedCustomerId?: string;
  onCreateOrder: (payload: {
    order: ServiceOrder;
    newCustomer?: Customer;
  }) => void;
}

function parseMoneyInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return NaN;
  if (trimmed.includes(',')) {
    return Number(trimmed.replace(/\./g, '').replace(',', '.'));
  }
  return Number(trimmed);
}

export function TotemView({
  customers,
  employees,
  preselectedCustomerId,
  onCreateOrder,
}: TotemViewProps) {
  const [cart, setCart] = useState<OrderLineItem[]>([]);

  // Primary inline manual ("avulso") entry composer for BOTH services and parts
  const [manualKind, setManualKind] = useState<'service' | 'part'>('service');
  const [manualDesc, setManualDesc] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualCost, setManualCost] = useState('');
  const [manualQty, setManualQty] = useState(1);
  const [manualError, setManualError] = useState('');
  const descInputRef = useRef<HTMLInputElement>(null);

  // Customer selection: 'existing' or 'quick'
  const [customerMode, setCustomerMode] = useState<'quick' | 'existing'>(
    preselectedCustomerId ? 'existing' : 'quick'
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    preselectedCustomerId ?? customers[0]?.id ?? ''
  );
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  // Quick check-in inputs (Only Name + Phone required!)
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickCpf, setQuickCpf] = useState('');
  const [quickPlate, setQuickPlate] = useState('');
  const [quickModel, setQuickModel] = useState('');
  const [quickErrors, setQuickErrors] = useState<{ name?: string; phone?: string }>({});

  // Order metadata
  const today = new Date().toISOString().slice(0, 10);
  const [scheduledDate, setScheduledDate] = useState(today);
  const [scheduledTime, setScheduledTime] = useState('09:00');
  const [initialStatus, setInitialStatus] = useState<OrderStatus>('na_rampa');
  const [mechanicName, setMechanicName] = useState(employees[0]?.name ?? 'Equipe Oficina');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pendente');
  const [discountStr, setDiscountStr] = useState('0');
  const [notes, setNotes] = useState('');
  const [cartError, setCartError] = useState('');

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId),
    [customers, selectedCustomerId]
  );

  useEffect(() => {
    if (preselectedCustomerId) {
      setCustomerMode('existing');
      setSelectedCustomerId(preselectedCustomerId);
      const c = customers.find((item) => item.id === preselectedCustomerId);
      if (c?.vehicles[0]) {
        setSelectedVehicleId(c.vehicles[0].id);
      }
    }
  }, [preselectedCustomerId, customers]);

  useEffect(() => {
    if (selectedCustomer && selectedCustomer.vehicles.length > 0) {
      const stillExists = selectedCustomer.vehicles.some((v) => v.id === selectedVehicleId);
      if (!stillExists) {
        setSelectedVehicleId(selectedCustomer.vehicles[0].id);
      }
    } else {
      setSelectedVehicleId('');
    }
  }, [selectedCustomer, selectedVehicleId]);

  const addOrIncrementItem = (
    item: Omit<OrderLineItem, 'id' | 'qty'>,
    qtyToAdd = 1
  ) => {
    setCartError('');
    setCart((prev) => {
      if (item.refId) {
        const existingIdx = prev.findIndex(
          (c) => c.kind === item.kind && c.refId === item.refId
        );
        if (existingIdx >= 0) {
          return prev.map((c, idx) =>
            idx === existingIdx ? { ...c, qty: c.qty + qtyToAdd } : c
          );
        }
      }
      return [
        ...prev,
        {
          ...item,
          id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          qty: qtyToAdd,
        },
      ];
    });
  };

  const updateCartQty = (lineId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.id === lineId ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const removeCartLine = (lineId: string) => {
    setCart((prev) => prev.filter((c) => c.id !== lineId));
  };

  const handleAddManualLine = () => {
    const cleanDesc = manualDesc.trim();
    const price = parseMoneyInput(manualPrice);
    const parsedCost = parseMoneyInput(manualCost);

    if (!cleanDesc) {
      setManualError(
        manualKind === 'service'
          ? 'Informe a descrição do serviço avulso.'
          : 'Informe a descrição da peça (e fornecedor, se desejar).'
      );
      descInputRef.current?.focus();
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setManualError('Informe um valor unitário válido maior que zero.');
      return;
    }

    addOrIncrementItem(
      {
        kind: manualKind,
        description: cleanDesc,
        unitPrice: price,
        ...(manualKind === 'part' && Number.isFinite(parsedCost) && parsedCost >= 0
          ? { unitCost: parsedCost }
          : {}),
      },
      manualQty
    );

    setManualDesc('');
    setManualPrice('');
    setManualCost('');
    setManualQty(1);
    setManualError('');
    descInputRef.current?.focus();
  };

  const handleManualKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddManualLine();
    }
  };

  const discountVal = Math.max(0, Number(discountStr.replace(',', '.')) || 0);
  const totals = calculateOrderTotals(cart, discountVal);

  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setCartError('Inclua pelo menos 1 serviço ou peça avulsa para abrir a OS.');
      return;
    }

    let customerId = '';
    let customerName = '';
    let customerPhone = '';
    let vehicleId: string | undefined;
    let vehiclePlate = '';
    let vehicleModel = '';
    let vehicleKm = '';
    let newCustomer: Customer | undefined;

    if (customerMode === 'quick') {
      const validation = validateQuickCustomerInput({
        name: quickName,
        phone: quickPhone,
      });
      if (!validation.valid) {
        setQuickErrors(validation.errors);
        return;
      }

      const newVehId =
        quickPlate.trim() || quickModel.trim()
          ? `veh-${Date.now()}`
          : undefined;
      customerId = `cust-${Date.now()}`;
      customerName = quickName.trim();
      customerPhone = formatPhoneBR(quickPhone);
      vehicleId = newVehId;
      vehiclePlate = formatPlateBR(quickPlate);
      vehicleModel = quickModel.trim();

      newCustomer = {
        id: customerId,
        name: customerName,
        phone: customerPhone,
        cpf: formatCpfBR(quickCpf),
        email: '',
        notes: '',
        address: {
          cep: '',
          street: '',
          number: '',
          complement: '',
          neighborhood: '',
          city: '',
          state: '',
        },
        vehicles: newVehId
          ? [
              {
                id: newVehId,
                plate: vehiclePlate,
                brandModel: vehicleModel || 'Veículo a completar',
                year: '',
                color: '',
                km: '',
              },
            ]
          : [],
        createdAt: today,
        isQuickRegistration: true,
      };
    } else {
      if (!selectedCustomer) {
        setCartError('Selecione um cliente cadastrado ou mude para Entrada Rápida.');
        return;
      }
      const veh =
        selectedCustomer.vehicles.find((v) => v.id === selectedVehicleId) ??
        selectedCustomer.vehicles[0];
      customerId = selectedCustomer.id;
      customerName = selectedCustomer.name;
      customerPhone = selectedCustomer.phone;
      vehicleId = veh?.id;
      vehiclePlate = veh?.plate ?? '';
      vehicleModel = veh?.brandModel ?? '';
      vehicleKm = veh?.km ?? '';
    }

    const orderNum = `OS-${Math.floor(2044 + Math.random() * 900)}`;
    const isPaid = paymentMethod !== 'pendente';

    const newOrder: ServiceOrder = {
      id: `os-${Date.now()}`,
      orderNumber: orderNum,
      customerId,
      customerName,
      customerPhone,
      vehicleId,
      vehiclePlate,
      vehicleModel,
      vehicleKm,
      status: initialStatus,
      scheduledDate,
      scheduledTime,
      mechanicName,
      paymentMethod,
      paid: isPaid,
      discount: totals.discount,
      notes: notes.trim(),
      items: cart,
      createdAt: today,
      completedAt:
        initialStatus === 'entregue' || initialStatus === 'pronto' ? today : undefined,
    };

    onCreateOrder({ order: newOrder, newCustomer });

    // Reset form for next customer
    setCart([]);
    setQuickName('');
    setQuickPhone('');
    setQuickCpf('');
    setQuickPlate('');
    setQuickModel('');
    setDiscountStr('0');
    setNotes('');
    setQuickErrors({});
    setCartError('');
  };

  return (
    <section className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Balcão de Atendimento Rápido
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Lance serviços e peças avulsas de qualquer fornecedor e finalize o atendimento com entrada rápida
          </p>
        </div>
        {cart.length > 0 && (
          <a
            href="#resumo-pedido"
            className="lg:hidden min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>
              Fechar Pedido ({totals.totalUnitsCount} · {formatCurrencyBRL(totals.netTotal)})
            </span>
          </a>
        )}
      </div>

      {/* Main Split: Left Manual Entry + Order Items (7 cols) + Right Customer & Checkout (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Workspace */}
        <div className="lg:col-span-7 space-y-5">
          {/* Primary Card: Lançamento Manual (Serviços & Peças Avulsas) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center shrink-0">
                  {manualKind === 'service' ? (
                    <Wrench className="w-5 h-5 text-orange-600" aria-hidden="true" />
                  ) : (
                    <Package className="w-5 h-5 text-orange-600" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                    Lançamento Manual (Avulso)
                  </h2>
                  <p className="text-xs text-slate-500">
                    {manualKind === 'service'
                      ? 'Digite o serviço realizado e o valor da mão de obra'
                      : 'Informe a peça comprada no fornecedor e o valor de venda ao cliente'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setManualKind('service');
                    setManualError('');
                    descInputRef.current?.focus();
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    manualKind === 'service'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Serviço Avulso</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualKind('part');
                    setManualError('');
                    descInputRef.current?.focus();
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    manualKind === 'part'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Peça Avulsa</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className={manualKind === 'part' ? 'sm:col-span-12' : 'sm:col-span-6'}>
                <label
                  htmlFor="manual-desc"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {manualKind === 'service'
                    ? 'Descrição do serviço *'
                    : 'Descrição da peça / fornecedor *'}
                </label>
                <input
                  ref={descInputRef}
                  id="manual-desc"
                  type="text"
                  value={manualDesc}
                  onChange={(e) => {
                    setManualDesc(e.target.value);
                    if (manualError) setManualError('');
                  }}
                  onKeyDown={handleManualKeyDown}
                  placeholder={
                    manualKind === 'service'
                      ? 'Ex.: Troca de embreagem + sangria'
                      : 'Ex.: Jogo pastilha Cobreq (Fornecedor Auto Peças Silva)'
                  }
                  className="w-full min-h-[48px] px-3.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>

              <div className={manualKind === 'part' ? 'sm:col-span-4' : 'sm:col-span-3'}>
                <label
                  htmlFor="manual-price"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {manualKind === 'part' ? 'Valor venda (R$) *' : 'Valor unitário (R$) *'}
                </label>
                <input
                  id="manual-price"
                  type="text"
                  inputMode="decimal"
                  value={manualPrice}
                  onChange={(e) => {
                    setManualPrice(e.target.value);
                    if (manualError) setManualError('');
                  }}
                  onKeyDown={handleManualKeyDown}
                  placeholder="150,00"
                  className="w-full min-h-[48px] px-3.5 text-sm font-mono font-semibold rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>

              {manualKind === 'part' && (
                <div className="sm:col-span-4">
                  <label
                    htmlFor="manual-cost"
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Custo compra (R$ opc.)
                  </label>
                  <input
                    id="manual-cost"
                    type="text"
                    inputMode="decimal"
                    value={manualCost}
                    onChange={(e) => setManualCost(e.target.value)}
                    onKeyDown={handleManualKeyDown}
                    placeholder="95,00"
                    className="w-full min-h-[48px] px-3.5 text-sm font-mono rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-orange-600"
                  />
                </div>
              )}

              <div className={manualKind === 'part' ? 'sm:col-span-4' : 'sm:col-span-3'}>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Quantidade
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setManualQty((q) => Math.max(1, q - 1))}
                    aria-label="Diminuir quantidade"
                    className="min-h-[48px] min-w-[44px] rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="font-mono text-sm font-bold flex-1 text-center tabular-nums">
                    {manualQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setManualQty((q) => q + 1)}
                    aria-label="Aumentar quantidade"
                    className="min-h-[48px] min-w-[44px] rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {manualError && (
              <p role="alert" className="text-xs font-semibold text-red-600">
                {manualError}
              </p>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500">
                Pressione{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px]">
                  Enter
                </kbd>{' '}
                para incluir na hora e lançar o próximo serviço ou peça.
              </p>
              <button
                type="button"
                onClick={handleAddManualLine}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-orange-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {manualKind === 'service' ? 'Incluir Serviço na OS' : 'Incluir Peça na OS'}
                </span>
              </button>
            </div>
          </div>

          {/* Card 2: Itens Lançados na OS */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Itens Incluídos nesta OS ({totals.totalItemsCount})
                </h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  Serviços: {formatCurrencyBRL(totals.servicesSubtotal)} · Peças:{' '}
                  {formatCurrencyBRL(totals.partsSubtotal)}
                </p>
              </div>
            </div>

            {cart.length === 0 ? (
              <div className="py-7 px-4 text-center border border-dashed border-slate-300 rounded-xl text-xs text-slate-500">
                Nenhum item lançado ainda. Use o campo <strong>Lançamento Manual (Avulso)</strong>{' '}
                acima para adicionar serviços e peças desta ordem de serviço.
              </div>
            ) : (
              <div className="space-y-2">
                {cart.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            item.kind === 'service' ? 'text-orange-700' : 'text-slate-600'
                          }`}
                        >
                          {item.kind === 'service' ? 'Serviço' : 'Peça'}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.description}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        Unitário: {formatCurrencyBRL(item.unitPrice)}
                        {item.unitCost !== undefined && item.unitCost > 0
                          ? ` · Custo: ${formatCurrencyBRL(item.unitCost)}`
                          : ''}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, -1)}
                          aria-label={`Diminuir quantidade de ${item.description}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-xs font-bold w-7 text-center tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, 1)}
                          aria-label={`Aumentar quantidade de ${item.description}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="font-mono text-sm font-bold text-slate-900 tabular-nums min-w-[88px] text-right">
                        {formatCurrencyBRL(item.unitPrice * item.qty)}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeCartLine(item.id)}
                        aria-label={`Remover ${item.description}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 bg-white hover:bg-red-50 text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        </div>

        {/* Right: Customer Check-in & Checkout */}
        <form
          id="resumo-pedido"
          onSubmit={handleConfirmOrder}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 lg:sticky lg:top-20"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-orange-600" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Cliente & Fechamento da OS
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
              {totals.totalUnitsCount} un.
            </span>
          </div>

          {/* Customer Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setCustomerMode('quick')}
              className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                customerMode === 'quick'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Entrada Rápida</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomerMode('existing')}
              className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                customerMode === 'existing'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Car className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cliente da Casa</span>
            </button>
          </div>

          {/* Customer Fields */}
          {customerMode === 'quick' ? (
            <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-[11px] text-slate-600">
                Obrigatório apenas <strong>Nome</strong> e <strong>Telefone</strong>. CPF/CNPJ e placa são opcionais.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="balcao-name" className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Nome do Cliente <span className="text-orange-600">*</span>
                  </label>
                  <input
                    id="balcao-name"
                    type="text"
                    value={quickName}
                    onChange={(e) => {
                      setQuickName(e.target.value);
                      if (quickErrors.name) setQuickErrors((p) => ({ ...p, name: undefined }));
                    }}
                    placeholder="Ex.: Paulo Henrique"
                    className="w-full min-h-[42px] px-2.5 text-sm bg-white rounded-lg border border-slate-300"
                  />
                  {quickErrors.name && (
                    <p className="text-[11px] text-red-600 mt-0.5">{quickErrors.name}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="balcao-phone" className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Telefone <span className="text-orange-600">*</span>
                  </label>
                  <input
                    id="balcao-phone"
                    type="tel"
                    value={quickPhone}
                    onChange={(e) => {
                      setQuickPhone(formatPhoneBR(e.target.value));
                      if (quickErrors.phone) setQuickErrors((p) => ({ ...p, phone: undefined }));
                    }}
                    placeholder="(11) 99999-9999"
                    className="w-full min-h-[42px] px-2.5 text-sm font-mono bg-white rounded-lg border border-slate-300"
                  />
                  {quickErrors.phone && (
                    <p className="text-[11px] text-red-600 mt-0.5">{quickErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="balcao-plate" className="block text-[11px] font-medium text-slate-600 mb-1">
                    Placa (opcional)
                  </label>
                  <input
                    id="balcao-plate"
                    type="text"
                    value={quickPlate}
                    onChange={(e) => setQuickPlate(formatPlateBR(e.target.value))}
                    placeholder="ABC1D23"
                    className="w-full min-h-[40px] px-2.5 text-sm font-mono uppercase bg-white rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label htmlFor="balcao-cpf" className="block text-[11px] font-medium text-slate-600 mb-1">
                    CPF / CNPJ (opcional)
                  </label>
                  <input
                    id="balcao-cpf"
                    type="text"
                    value={quickCpf}
                    onChange={(e) => setQuickCpf(formatCpfBR(e.target.value))}
                    placeholder="000.000.000-00 ou CNPJ"
                    className="w-full min-h-[40px] px-2.5 text-sm font-mono bg-white rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="balcao-model" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Veículo / Modelo (opcional)
                </label>
                <input
                  id="balcao-model"
                  type="text"
                  value={quickModel}
                  onChange={(e) => setQuickModel(e.target.value)}
                  placeholder="Ex.: Corolla 2.0 / Palio 1.0"
                  className="w-full min-h-[40px] px-2.5 text-sm bg-white rounded-lg border border-slate-300"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div>
                <label htmlFor="select-customer" className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Cliente Cadastrado
                </label>
                <select
                  id="select-customer"
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 text-sm bg-white rounded-lg border border-slate-300"
                >
                  {customers.length === 0 ? (
                    <option value="">Nenhum cliente cadastrado ainda</option>
                  ) : (
                    customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.phone}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {selectedCustomer && selectedCustomer.vehicles.length > 0 && (
                <div>
                  <label htmlFor="select-vehicle" className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Veículo ({selectedCustomer.vehicles.length} vinculados)
                  </label>
                  <select
                    id="select-vehicle"
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 text-sm bg-white rounded-lg border border-slate-300"
                  >
                    {selectedCustomer.vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate || 'SEM PLACA'} — {v.brandModel || 'Veículo'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Schedule & Payment */}
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="os-date" className="block text-[11px] font-medium text-slate-600 mb-1">
                Data
              </label>
              <input
                id="os-date"
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full min-h-[40px] px-2.5 text-xs font-mono rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label htmlFor="os-time" className="block text-[11px] font-medium text-slate-600 mb-1">
                Horário
              </label>
              <input
                id="os-time"
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full min-h-[40px] px-2.5 text-xs font-mono rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label htmlFor="os-status" className="block text-[11px] font-medium text-slate-600 mb-1">
                Situação
              </label>
              <select
                id="os-status"
                value={initialStatus}
                onChange={(e) => setInitialStatus(e.target.value as OrderStatus)}
                className="w-full min-h-[40px] px-2 text-xs rounded-lg border border-slate-300 bg-white"
              >
                <option value="na_rampa">Na Rampa Agora</option>
                <option value="agendado">Agendado</option>
                <option value="pronto">Pronto</option>
                <option value="entregue">Entregue / Pago</option>
              </select>
            </div>
            <div>
              <label htmlFor="os-payment" className="block text-[11px] font-medium text-slate-600 mb-1">
                Pagamento
              </label>
              <select
                id="os-payment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[40px] px-2 text-xs rounded-lg border border-slate-300 bg-white"
              >
                <option value="pendente">Pagar na Retirada</option>
                <option value="pix">PIX (Quitado)</option>
                <option value="dinheiro">Dinheiro (Quitado)</option>
                <option value="cartao_credito">Cartão Crédito</option>
                <option value="cartao_debito">Cartão Débito</option>
              </select>
            </div>
            <div>
              <label htmlFor="os-mech" className="block text-[11px] font-medium text-slate-600 mb-1">
                Mecânico
              </label>
              {employees.length > 0 ? (
                <select
                  id="os-mech"
                  value={mechanicName}
                  onChange={(e) => setMechanicName(e.target.value)}
                  className="w-full min-h-[40px] px-2 text-xs rounded-lg border border-slate-300 bg-white"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.name}>
                      {emp.name}
                    </option>
                  ))}
                  <option value="Equipe Oficina">Equipe Oficina</option>
                </select>
              ) : (
                <input
                  id="os-mech"
                  type="text"
                  value={mechanicName}
                  onChange={(e) => setMechanicName(e.target.value)}
                  placeholder="Nome do mecânico"
                  className="w-full min-h-[40px] px-2.5 text-xs rounded-lg border border-slate-300 bg-white"
                />
              )}
            </div>
            <div>
              <label htmlFor="os-discount" className="block text-[11px] font-medium text-slate-600 mb-1">
                Desconto (R$)
              </label>
              <input
                id="os-discount"
                type="text"
                value={discountStr}
                onChange={(e) => setDiscountStr(e.target.value)}
                className="w-full min-h-[40px] px-2.5 text-xs font-mono rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div>
            <label htmlFor="os-notes" className="block text-[11px] font-medium text-slate-600 mb-1">
              Observações do serviço
            </label>
            <input
              id="os-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Verificar barulho na suspensão dianteira..."
              className="w-full min-h-[40px] px-2.5 text-xs rounded-lg border border-slate-300"
            />
          </div>

          {cartError && (
            <p role="alert" className="text-xs font-semibold text-red-600">
              {cartError}
            </p>
          )}

          {/* Total & Confirm Button */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-slate-600">Total do Pedido</span>
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrencyBRL(totals.netTotal)}
              </span>
            </div>

            <button
              type="submit"
              className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-[0.99] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              <span>Confirmar & Gerar Recibo</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
