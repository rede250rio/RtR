import { useMemo, useState } from 'react';
import {
  Car,
  Clock,
  Edit3,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { Customer } from '../types/workshop';
import {
  formatIsoDateBR,
  getTrashRetentionStatus,
  isCustomerProfileComplete,
  TRASH_RETENTION_DAYS,
} from '../utils/workshopLogic';
import { CustomerEditorModal } from './CustomerEditorModal';

interface CustomersViewProps {
  customers: Customer[];
  onSaveCustomer: (customer: Customer) => void;
  onStartOrderForCustomer: (customer: Customer) => void;
  onSoftDeleteCustomer: (customerId: string) => void;
  onRestoreCustomer: (customerId: string) => void;
  onPermanentDeleteCustomer: (customerId: string) => void;
}

export function CustomersView({
  customers,
  onSaveCustomer,
  onStartOrderForCustomer,
  onSoftDeleteCustomer,
  onRestoreCustomer,
  onPermanentDeleteCustomer,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'quick' | 'complete' | 'trash'>('all');
  const [editingCustomer, setEditingCustomer] = useState<Customer | undefined>(undefined);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialMode, setModalInitialMode] = useState<'quick' | 'full'>('quick');
  const [confirmingSoftDeleteId, setConfirmingSoftDeleteId] = useState<string | null>(null);
  const [confirmingPermDeleteId, setConfirmingPermDeleteId] = useState<string | null>(null);

  const activeCustomers = useMemo(
    () => customers.filter((c) => !c.deletedAt),
    [customers]
  );
  const trashedCustomers = useMemo(
    () => customers.filter((c) => Boolean(c.deletedAt)),
    [customers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const baseList = filterMode === 'trash' ? trashedCustomers : activeCustomers;
    return baseList.filter((c) => {
      if (filterMode === 'quick' && isCustomerProfileComplete(c)) return false;
      if (filterMode === 'complete' && !isCustomerProfileComplete(c)) return false;

      if (!q) return true;
      const inName = c.name.toLowerCase().includes(q);
      const inPhone = c.phone.toLowerCase().includes(q);
      const inCpf = c.cpf.toLowerCase().includes(q);
      const inPlates = c.vehicles.some(
        (v) => v.plate.toLowerCase().includes(q) || v.brandModel.toLowerCase().includes(q)
      );
      return inName || inPhone || inCpf || inPlates;
    });
  }, [activeCustomers, trashedCustomers, search, filterMode]);

  const openQuickNew = () => {
    setEditingCustomer(undefined);
    setModalInitialMode('quick');
    setModalOpen(true);
  };

  const openEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setModalInitialMode('full');
    setModalOpen(true);
  };

  return (
    <section className="space-y-5">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Clientes & Veículos
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Entrada rápida no balcão (Nome e Telefone) · Múltiplos veículos por cliente · Busca ViaCEP
          </p>
        </div>

        <button
          type="button"
          onClick={openQuickNew}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          <span>Entrada Rápida (Novo Cliente)</span>
        </button>
      </div>

      {/* Search & Segmented Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, telefone, CPF/CNPJ ou placa..."
            aria-label="Buscar clientes"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 overflow-x-auto">
          {(
            [
              { id: 'all', label: `Todos (${activeCustomers.length})` },
              {
                id: 'quick',
                label: `Entrada Rápida (${activeCustomers.filter((c) => !isCustomerProfileComplete(c)).length})`,
              },
              {
                id: 'complete',
                label: `Completos (${activeCustomers.filter((c) => isCustomerProfileComplete(c)).length})`,
              },
              {
                id: 'trash',
                label: `Lixeira (${trashedCustomers.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilterMode(tab.id);
                setConfirmingSoftDeleteId(null);
                setConfirmingPermDeleteId(null);
              }}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === tab.id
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
      {filterMode === 'trash' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <Clock className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Lixeira com retenção obrigatória de {TRASH_RETENTION_DAYS} dias:</strong>{' '}
            clientes excluídos permanecem disponíveis para restauração imediata durante{' '}
            {TRASH_RETENTION_DAYS} dias. Somente após completar {TRASH_RETENTION_DAYS} dias a
            exclusão definitiva é liberada.
          </div>
        </div>
      )}

      {/* Customer List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-700">
            {filterMode === 'trash'
              ? 'Nenhum cliente na lixeira.'
              : 'Nenhum cliente encontrado para os filtros atuais.'}
          </p>
          {filterMode !== 'trash' && (
            <button
              type="button"
              onClick={openQuickNew}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Cadastrar Primeiro Cliente</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((customer) => {
            const complete = isCustomerProfileComplete(customer);
            const retention = getTrashRetentionStatus(customer.deletedAt);
            const isConfirmingSoft = confirmingSoftDeleteId === customer.id;
            const isConfirmingPerm = confirmingPermDeleteId === customer.id;

            return (
              <article
                key={customer.id}
                className={`bg-white border rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                  retention.isDeleted ? 'border-amber-200' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                        {customer.name}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          {customer.phone}
                        </span>
                        {customer.cpf && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {customer.cpf.replace(/\D/g, '').length > 11 ? 'CNPJ' : 'CPF'}{' '}
                              {customer.cpf}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        {retention.isDeleted ? (
                          <span className="text-amber-800 font-semibold tabular-nums">
                            Excluído em {formatIsoDateBR(retention.deletedDateISO)} ·{' '}
                            {retention.canPermanentlyDelete
                              ? '90 dias concluídos (exclusão definitiva liberada)'
                              : `Faltam ${retention.daysRemaining}d para exclusão definitiva`}
                          </span>
                        ) : (
                          <span
                            className={
                              complete
                                ? 'text-emerald-700 font-semibold'
                                : 'text-amber-700 font-semibold'
                            }
                          >
                            {complete ? 'Cadastro completo' : 'Entrada rápida (pendente)'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Address line */}
                  <div className="text-xs text-slate-600 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>
                      {customer.address.street
                        ? `${customer.address.street}${
                            customer.address.number ? `, ${customer.address.number}` : ''
                          } · ${customer.address.neighborhood} · ${customer.address.city}/${
                            customer.address.state
                          } (${customer.address.cep})`
                        : 'Endereço ainda não preenchido — clique em Editar para usar ViaCEP'}
                    </span>
                  </div>

                  {/* Multi-Vehicle list */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {customer.vehicles.length === 0
                          ? 'Nenhum veículo vinculado'
                          : `${customer.vehicles.length} ${
                              customer.vehicles.length === 1 ? 'veículo vinculado' : 'veículos vinculados'
                            }`}
                      </span>
                    </div>
                    {customer.vehicles.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {customer.vehicles.map((veh) => (
                          <div
                            key={veh.id}
                            className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">
                                {veh.brandModel || 'Modelo não informado'}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {veh.year || '—'} · {veh.km ? `${veh.km} km` : 'KM —'}
                              </div>
                            </div>
                            <span className="font-mono text-xs font-bold text-slate-900 bg-white border border-slate-300 px-2 py-0.5 rounded shrink-0">
                              {veh.plate || 'SEM PLACA'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  {retention.isDeleted ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onRestoreCustomer(customer.id)}
                        className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Restaurar Cliente</span>
                      </button>

                      {!retention.canPermanentlyDelete ? (
                        <button
                          type="button"
                          disabled
                          title={`Exclusão definitiva liberada em ${formatIsoDateBR(retention.unlockDateISO)}`}
                          className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-not-allowed tabular-nums"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Exclusão definitiva em {retention.daysRemaining}d</span>
                        </button>
                      ) : !isConfirmingPerm ? (
                        <button
                          type="button"
                          onClick={() => setConfirmingPermDeleteId(customer.id)}
                          className="min-h-[40px] px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Excluir Definitivamente</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmingPermDeleteId(null)}
                            className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onPermanentDeleteCustomer(customer.id);
                              setConfirmingPermDeleteId(null);
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Confirmar Exclusão
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(customer)}
                          className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Editar · Veículos & ViaCEP</span>
                        </button>

                        {!isConfirmingSoft ? (
                          <button
                            type="button"
                            onClick={() => setConfirmingSoftDeleteId(customer.id)}
                            aria-label={`Excluir cliente ${customer.name}`}
                            className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-600 hover:text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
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
                              className="min-h-[32px] px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSoftDeleteCustomer(customer.id);
                                setConfirmingSoftDeleteId(null);
                              }}
                              className="min-h-[32px] px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Confirmar
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onStartOrderForCustomer(customer)}
                        className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Abrir Nova OS</span>
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <CustomerEditorModal
          customer={editingCustomer}
          initialMode={modalInitialMode}
          onSave={(saved) => {
            onSaveCustomer(saved);
            setModalOpen(false);
          }}
          onClose={() => setModalOpen(false)}
        />
      )}
    </section>
  );
}
