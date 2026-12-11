import { useState } from 'react';
import { Car, Loader2, MapPin, Plus, Search, Trash2, UserCheck, X } from 'lucide-react';
import type { Customer, Vehicle } from '../types/workshop';
import { fetchAddressByCep, formatCep, normalizeCep } from '../utils/viacep';
import {
  formatCpfBR,
  formatPhoneBR,
  formatPlateBR,
  isCustomerProfileComplete,
  validateQuickCustomerInput,
} from '../utils/workshopLogic';

interface CustomerEditorModalProps {
  customer?: Customer;
  initialMode?: 'quick' | 'full';
  onSave: (customer: Customer) => void;
  onClose: () => void;
}

function emptyVehicle(): Vehicle {
  return {
    id: `veh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    plate: '',
    brandModel: '',
    year: '',
    color: '',
    km: '',
  };
}

export function CustomerEditorModal({
  customer,
  initialMode = customer ? 'full' : 'quick',
  onSave,
  onClose,
}: CustomerEditorModalProps) {
  const [mode, setMode] = useState<'quick' | 'full'>(initialMode);
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [cpf, setCpf] = useState(customer?.cpf ?? '');
  const [email, setEmail] = useState(customer?.email ?? '');
  const [notes, setNotes] = useState(customer?.notes ?? '');

  // Address with ViaCEP
  const [cep, setCep] = useState(customer?.address.cep ?? '');
  const [street, setStreet] = useState(customer?.address.street ?? '');
  const [number, setNumber] = useState(customer?.address.number ?? '');
  const [complement, setComplement] = useState(customer?.address.complement ?? '');
  const [neighborhood, setNeighborhood] = useState(customer?.address.neighborhood ?? '');
  const [city, setCity] = useState(customer?.address.city ?? '');
  const [stateUf, setStateUf] = useState(customer?.address.state ?? '');
  const [cepLoading, setCepLoading] = useState(false);
  const [cepFeedback, setCepFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Multiple vehicles
  const [vehicles, setVehicles] = useState<Vehicle[]>(
    customer && customer.vehicles.length > 0 ? customer.vehicles : [emptyVehicle()]
  );

  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});

  const runViaCepLookup = async (rawCepValue: string) => {
    const clean = normalizeCep(rawCepValue);
    if (clean.length !== 8) {
      setCepFeedback({ type: 'err', text: 'Digite os 8 números do CEP.' });
      return;
    }
    setCepLoading(true);
    setCepFeedback(null);
    const result = await fetchAddressByCep(clean);
    setCepLoading(false);

    if (!result.ok || !result.address) {
      setCepFeedback({ type: 'err', text: result.error ?? 'CEP não encontrado.' });
      return;
    }

    setCep(result.address.cep ?? formatCep(clean));
    setStreet(result.address.street ?? '');
    setNeighborhood(result.address.neighborhood ?? '');
    setCity(result.address.city ?? '');
    setStateUf(result.address.state ?? '');
    if (result.address.complement && !complement) {
      setComplement(result.address.complement);
    }
    setCepFeedback({
      type: 'ok',
      text: `Endereço preenchido via ViaCEP (${result.address.city}/${result.address.state}).`,
    });
  };

  const handleCepChange = (value: string) => {
    const formatted = formatCep(value);
    setCep(formatted);
    setCepFeedback(null);
    if (normalizeCep(value).length === 8) {
      void runViaCepLookup(value);
    }
  };

  const handleVehicleChange = (idx: number, field: keyof Vehicle, value: string) => {
    setVehicles((prev) =>
      prev.map((v, i) =>
        i === idx
          ? {
              ...v,
              [field]: field === 'plate' ? formatPlateBR(value) : value,
            }
          : v
      )
    );
  };

  const handleAddVehicle = () => {
    setVehicles((prev) => [...prev, emptyVehicle()]);
  };

  const handleRemoveVehicle = (idx: number) => {
    setVehicles((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : [emptyVehicle()]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateQuickCustomerInput({ name, phone });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    const cleanedVehicles = vehicles
      .filter((v) => v.plate.trim() || v.brandModel.trim())
      .map((v) => ({
        ...v,
        plate: formatPlateBR(v.plate),
        brandModel: v.brandModel.trim(),
        year: v.year.trim(),
        color: v.color.trim(),
        km: v.km.trim(),
      }));

    const candidate: Customer = {
      id: customer?.id ?? `cust-${Date.now()}`,
      name: name.trim(),
      phone: formatPhoneBR(phone),
      cpf: formatCpfBR(cpf),
      email: email.trim(),
      notes: notes.trim(),
      address: {
        cep: formatCep(cep),
        street: street.trim(),
        number: number.trim(),
        complement: complement.trim(),
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: stateUf.trim().toUpperCase().slice(0, 2),
      },
      vehicles: cleanedVehicles,
      createdAt: customer?.createdAt ?? new Date().toISOString().slice(0, 10),
      isQuickRegistration: false,
    };

    candidate.isQuickRegistration = !isCustomerProfileComplete(candidate);
    onSave(candidate);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={customer ? `Editar cliente ${customer.name}` : 'Cadastro de cliente'}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              {customer ? 'Editar Cadastro do Cliente' : 'Novo Cliente'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Entrada rápida exige somente Nome e Telefone · Dados completos podem ser adicionados a qualquer momento
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de cliente"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick vs Full Tabs */}
        <div className="px-5 pt-3 bg-slate-50 border-b border-slate-200 flex gap-2">
          <button
            type="button"
            onClick={() => setMode('quick')}
            className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-t-lg border border-b-0 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'quick'
                ? 'bg-white text-orange-600 border-slate-200'
                : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            Entrada Rápida (Balcão)
          </button>
          <button
            type="button"
            onClick={() => setMode('full')}
            className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-t-lg border border-b-0 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'full'
                ? 'bg-white text-orange-600 border-slate-200'
                : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900'
            }`}
          >
            Cadastro Completo · Veículos ({vehicles.length}) & ViaCEP
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Core Identity Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="cust-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Nome completo <span className="text-orange-600">*</span>
              </label>
              <input
                id="cust-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                }}
                placeholder="Ex.: Carlos Eduardo Lima"
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600 focus:border-orange-600"
              />
              {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="cust-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                Telefone / WhatsApp <span className="text-orange-600">*</span>
              </label>
              <input
                id="cust-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(formatPhoneBR(e.target.value));
                  if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
                }}
                placeholder="(11) 99999-9999"
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600 focus:border-orange-600"
              />
              {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
            </div>

            <div>
              <label htmlFor="cust-cpf" className="block text-xs font-semibold text-slate-700 mb-1">
                CPF / CNPJ <span className="text-slate-400 font-normal">(opcional)</span>
              </label>
              <input
                id="cust-cpf"
                type="text"
                value={cpf}
                onChange={(e) => setCpf(formatCpfBR(e.target.value))}
                placeholder="000.000.000-00 ou 00.000.000/0000-00"
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
              />
            </div>

            {mode === 'quick' ? (
              <div>
                <label htmlFor="quick-plate" className="block text-xs font-semibold text-slate-700 mb-1">
                  Placa do veículo <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <input
                  id="quick-plate"
                  type="text"
                  value={vehicles[0]?.plate ?? ''}
                  onChange={(e) => handleVehicleChange(0, 'plate', e.target.value)}
                  placeholder="ABC1D23"
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="cust-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <input
                  id="cust-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="cliente@email.com"
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>
            )}
          </div>

          {mode === 'quick' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <label htmlFor="quick-model" className="block text-xs font-semibold text-slate-700 mb-1">
                  Modelo do veículo <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <input
                  id="quick-model"
                  type="text"
                  value={vehicles[0]?.brandModel ?? ''}
                  onChange={(e) => handleVehicleChange(0, 'brandModel', e.target.value)}
                  placeholder="Ex.: Onix 1.0 Turbo / Gol 1.6"
                  className="w-full sm:w-72 min-h-[40px] px-3 py-1.5 text-sm bg-white rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>
              <button
                type="button"
                onClick={() => setMode('full')}
                className="min-h-[40px] px-3 py-2 text-xs font-semibold text-orange-600 hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
              >
                + Adicionar endereço (ViaCEP) ou mais veículos
              </button>
            </div>
          )}

          {/* Full mode: Multiple Vehicles + ViaCEP Address */}
          {mode === 'full' && (
            <>
              {/* Vehicles Section */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Car className="w-4 h-4 text-slate-700" aria-hidden="true" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Veículos do Cliente ({vehicles.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVehicle}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Adicionar Veículo</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {vehicles.map((veh, idx) => (
                    <div
                      key={veh.id}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600">
                          Veículo #{idx + 1}
                        </span>
                        {vehicles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveVehicle(idx)}
                            aria-label={`Remover veículo ${idx + 1}`}
                            className="min-h-[36px] px-2 text-xs text-red-600 hover:bg-red-50 rounded-md inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remover</span>
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <div>
                          <label
                            htmlFor={`veh-plate-${idx}`}
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            Placa
                          </label>
                          <input
                            id={`veh-plate-${idx}`}
                            type="text"
                            value={veh.plate}
                            onChange={(e) => handleVehicleChange(idx, 'plate', e.target.value)}
                            placeholder="ABC1D23"
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono uppercase bg-white rounded-lg border border-slate-300"
                          />
                        </div>
                        <div className="col-span-2">
                          <label
                            htmlFor={`veh-model-${idx}`}
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            Marca / Modelo
                          </label>
                          <input
                            id={`veh-model-${idx}`}
                            type="text"
                            value={veh.brandModel}
                            onChange={(e) => handleVehicleChange(idx, 'brandModel', e.target.value)}
                            placeholder="Ex.: Honda Civic 1.5"
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-sm bg-white rounded-lg border border-slate-300"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`veh-year-${idx}`}
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            Ano
                          </label>
                          <input
                            id={`veh-year-${idx}`}
                            type="text"
                            value={veh.year}
                            onChange={(e) => handleVehicleChange(idx, 'year', e.target.value)}
                            placeholder="2022"
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono bg-white rounded-lg border border-slate-300"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`veh-km-${idx}`}
                            className="block text-[11px] font-medium text-slate-600 mb-1"
                          >
                            KM Atual
                          </label>
                          <input
                            id={`veh-km-${idx}`}
                            type="text"
                            value={veh.km}
                            onChange={(e) => handleVehicleChange(idx, 'km', e.target.value)}
                            placeholder="52.000"
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono bg-white rounded-lg border border-slate-300"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Address with ViaCEP */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-700" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Endereço com Busca Automática (ViaCEP)
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label htmlFor="addr-cep" className="block text-xs font-semibold text-slate-700 mb-1">
                      CEP
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="addr-cep"
                        type="text"
                        value={cep}
                        onChange={(e) => handleCepChange(e.target.value)}
                        placeholder="01001-000"
                        className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                      />
                      <button
                        type="button"
                        onClick={() => void runViaCepLookup(cep)}
                        disabled={cepLoading}
                        aria-label="Buscar CEP no ViaCEP"
                        className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {cepLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Search className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>Buscar CEP</span>
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-7 flex items-end">
                    {cepFeedback && (
                      <p
                        className={`text-xs font-medium py-2 ${
                          cepFeedback.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {cepFeedback.text}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-8">
                    <label htmlFor="addr-street" className="block text-xs font-semibold text-slate-700 mb-1">
                      Logradouro (Rua / Av.)
                    </label>
                    <input
                      id="addr-street"
                      type="text"
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder="Preenchido automaticamente pelo CEP"
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label htmlFor="addr-number" className="block text-xs font-semibold text-slate-700 mb-1">
                      Número
                    </label>
                    <input
                      id="addr-number"
                      type="text"
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                      placeholder="Ex.: 480"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-lg border border-slate-300"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label htmlFor="addr-neighborhood" className="block text-xs font-semibold text-slate-700 mb-1">
                      Bairro
                    </label>
                    <input
                      id="addr-neighborhood"
                      type="text"
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label htmlFor="addr-city" className="block text-xs font-semibold text-slate-700 mb-1">
                      Cidade
                    </label>
                    <input
                      id="addr-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label htmlFor="addr-uf" className="block text-xs font-semibold text-slate-700 mb-1">
                      UF
                    </label>
                    <input
                      id="addr-uf"
                      type="text"
                      value={stateUf}
                      onChange={(e) => setStateUf(e.target.value.toUpperCase().slice(0, 2))}
                      placeholder="SP"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-300"
                    />
                  </div>

                  <div className="sm:col-span-12">
                    <label htmlFor="addr-comp" className="block text-xs font-semibold text-slate-700 mb-1">
                      Complemento / Observações do cliente
                    </label>
                    <input
                      id="addr-comp"
                      type="text"
                      value={complement}
                      onChange={(e) => setComplement(e.target.value)}
                      placeholder="Apto, bloco, referência..."
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="cust-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                  Observações técnicas / Preferências
                </label>
                <textarea
                  id="cust-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Preferência de peças, histórico importante..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>
            </>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" aria-hidden="true" />
              <span>{customer ? 'Salvar Alterações' : 'Cadastrar Cliente'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
