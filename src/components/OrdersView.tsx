import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { OrderStatus, PaymentMethod, ServiceOrder } from '../types/workshop';
import {
  calculateOrderTotals,
  formatCurrencyBRL,
  formatIsoDateBR,
  getTrashRetentionStatus,
  TRASH_RETENTION_DAYS,
} from '../utils/workshopLogic';

interface OrdersViewProps {
  orders: ServiceOrder[];
  onUpdateOrderStatus: (orderId: string, nextStatus: OrderStatus) => void;
  onMarkOrderPaid: (orderId: string, method: PaymentMethod) => void;
  onOpenReceipt: (order: ServiceOrder) => void;
  onGoToTotem: () => void;
  onSoftDeleteOrder: (orderId: string) => void;
  onRestoreOrder: (orderId: string) => void;
  onPermanentDeleteOrder: (orderId: string) => void;
}

const STATUS_META: Record<
  OrderStatus,
  { label: string; next?: OrderStatus; nextLabel?: string; textColor: string }
> = {
  agendado: {
    label: 'Agendado',
    next: 'na_rampa',
    nextLabel: 'Colocar na Rampa',
    textColor: 'text-slate-700',
  },
  na_rampa: {
    label: 'Na Rampa',
    next: 'pronto',
    nextLabel: 'Finalizar Serviço',
    textColor: 'text-orange-700',
  },
  aguardando_peca: {
    label: 'Aguardando Peça',
    next: 'na_rampa',
    nextLabel: 'Retomar Rampa',
    textColor: 'text-amber-700',
  },
  pronto: {
    label: 'Pronto',
    next: 'entregue',
    nextLabel: 'Entregar Veículo',
    textColor: 'text-emerald-700',
  },
  entregue: {
    label: 'Entregue',
    textColor: 'text-emerald-800',
  },
};

export function OrdersView({
  orders,
  onUpdateOrderStatus,
  onMarkOrderPaid,
  onOpenReceipt,
  onGoToTotem,
  onSoftDeleteOrder,
  onRestoreOrder,
  onPermanentDeleteOrder,
}: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus | 'trash'>('all');
  const [search, setSearch] = useState('');
  const [confirmingSoftDeleteId, setConfirmingSoftDeleteId] = useState<string | null>(null);
  const [confirmingPermDeleteId, setConfirmingPermDeleteId] = useState<string | null>(null);

  const activeOrders = useMemo(
    () => orders.filter((o) => !o.deletedAt),
    [orders]
  );
  const trashedOrders = useMemo(
    () => orders.filter((o) => Boolean(o.deletedAt)),
    [orders]
  );

  const counts = useMemo(() => {
    return {
      agendado: activeOrders.filter((o) => o.status === 'agendado').length,
      na_rampa: activeOrders.filter((o) => o.status === 'na_rampa').length,
      pronto: activeOrders.filter((o) => o.status === 'pronto').length,
      entregue: activeOrders.filter((o) => o.status === 'entregue').length,
    };
  }, [activeOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const baseList = statusFilter === 'trash' ? trashedOrders : activeOrders;
    return baseList.filter((o) => {
      if (statusFilter !== 'all' && statusFilter !== 'trash' && o.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.vehiclePlate.toLowerCase().includes(q) ||
        o.vehicleModel.toLowerCase().includes(q)
      );
    });
  }, [activeOrders, trashedOrders, statusFilter, search]);

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Agendamentos & Ordens de Serviço
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Acompanhe veículos agendados, na rampa e emita recibos compactos em página única
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToTotem}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Novo Agendamento / OS</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Agendados</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {counts.agendado}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Na Rampa</div>
          <div className="font-mono text-2xl font-bold text-orange-600 tabular-nums mt-1">
            {counts.na_rampa}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Prontos p/ Retirada</div>
          <div className="font-mono text-2xl font-bold text-emerald-600 tabular-nums mt-1">
            {counts.pronto}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Concluídos</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {counts.entregue}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por OS, placa, modelo ou cliente..."
            aria-label="Buscar ordens de serviço"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: `Todos (${activeOrders.length})` },
              { id: 'agendado', label: 'Agendado' },
              { id: 'na_rampa', label: 'Na Rampa' },
              { id: 'pronto', label: 'Pronto' },
              { id: 'entregue', label: 'Entregue' },
              { id: 'trash', label: `Lixeira (${trashedOrders.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setConfirmingSoftDeleteId(null);
                setConfirmingPermDeleteId(null);
              }}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 90-day Retention Notice when in Lixeira */}
      {statusFilter === 'trash' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <Clock className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Lixeira com retenção obrigatória de {TRASH_RETENTION_DAYS} dias:</strong>{' '}
            ordens de serviço excluídas ficam guardadas para restauração durante{' '}
            {TRASH_RETENTION_DAYS} dias (sem entrar no faturamento ativo). Após completar{' '}
            {TRASH_RETENTION_DAYS} dias, a exclusão definitiva é liberada.
          </div>
        </div>
      )}

      {/* Orders List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            {statusFilter === 'trash'
              ? 'Nenhuma ordem de serviço na lixeira.'
              : 'Nenhuma ordem de serviço encontrada.'}
          </div>
        ) : (
          filtered.map((order) => {
            const totals = calculateOrderTotals(order.items, order.discount);
            const meta = STATUS_META[order.status];
            const retention = getTrashRetentionStatus(order.deletedAt);
            const isConfirmingSoft = confirmingSoftDeleteId === order.id;
            const isConfirmingPerm = confirmingPermDeleteId === order.id;

            return (
              <article
                key={order.id}
                className={`bg-white border rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  retention.isDeleted ? 'border-amber-200' : 'border-slate-200'
                }`}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {order.orderNumber}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className={`text-xs font-bold ${meta.textColor}`}>
                      {meta.label}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-xs text-slate-600 inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      {order.scheduledDate}
                    </span>
                    <span className="text-xs text-slate-600 inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      {order.scheduledTime}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      {order.customerName}
                    </h2>
                    <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded">
                      {order.vehiclePlate || 'SEM PLACA'}
                    </span>
                    <span className="text-xs text-slate-600">
                      {order.vehicleModel || 'Veículo não especificado'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                      {order.mechanicName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {order.items.length} {order.items.length === 1 ? 'item' : 'itens'} (
                      {order.items.filter((i) => i.kind === 'service').length} serv. /{' '}
                      {order.items.filter((i) => i.kind === 'part').length} peças)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        order.paid
                          ? 'text-emerald-700 font-semibold'
                          : 'text-amber-700 font-semibold'
                      }
                    >
                      {order.paid ? 'Pagamento quitado' : 'Pagamento pendente'}
                    </span>
                    {retention.isDeleted && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-800 font-semibold tabular-nums">
                          Excluída em {formatIsoDateBR(retention.deletedDateISO)} ·{' '}
                          {retention.canPermanentlyDelete
                            ? '90 dias concluídos (exclusão definitiva liberada)'
                            : `Faltam ${retention.daysRemaining}d para exclusão definitiva`}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Right: Price + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  <div className="sm:text-right mr-2">
                    <div className="text-[11px] text-slate-500">Valor Total</div>
                    <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                      {formatCurrencyBRL(totals.netTotal)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {retention.isDeleted ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onRestoreOrder(order.id)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-4 h-4" aria-hidden="true" />
                          <span>Restaurar OS</span>
                        </button>

                        {!retention.canPermanentlyDelete ? (
                          <button
                            type="button"
                            disabled
                            title={`Exclusão definitiva liberada em ${formatIsoDateBR(retention.unlockDateISO)}`}
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-not-allowed whitespace-nowrap tabular-nums"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                            <span>Exclusão definitiva em {retention.daysRemaining}d</span>
                          </button>
                        ) : !isConfirmingPerm ? (
                          <button
                            type="button"
                            onClick={() => setConfirmingPermDeleteId(order.id)}
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                            <span>Excluir Definitivamente</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmingPermDeleteId(null)}
                              className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onPermanentDeleteOrder(order.id);
                                setConfirmingPermDeleteId(null);
                              }}
                              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              Confirmar Exclusão
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {!order.paid && (
                          <button
                            type="button"
                            onClick={() => onMarkOrderPaid(order.id, 'pix')}
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            <span>Quitar (PIX)</span>
                          </button>
                        )}

                        {meta.next && (
                          <button
                            type="button"
                            onClick={() => onUpdateOrderStatus(order.id, meta.next!)}
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <span>{meta.nextLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenReceipt(order)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-4 h-4" aria-hidden="true" />
                          <span>Recibo Compacto</span>
                        </button>

                        {!isConfirmingSoft ? (
                          <button
                            type="button"
                            onClick={() => setConfirmingSoftDeleteId(order.id)}
                            aria-label={`Excluir ordem ${order.orderNumber}`}
                            className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-600 hover:text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                            <span>Excluir</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                            <span className="text-[11px] font-semibold text-red-800 px-1">
                              Mover p/ Lixeira (90d)?
                            </span>
                            <button
                              type="button"
                              onClick={() => setConfirmingSoftDeleteId(null)}
                              className="min-h-[34px] px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSoftDeleteOrder(order.id);
                                setConfirmingSoftDeleteId(null);
                              }}
                              className="min-h-[34px] px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Confirmar
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
