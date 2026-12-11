import { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ImagePlus,
  Loader2,
  MapPin,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type { WorkshopLogoDisplayMode, WorkshopSettings } from '../types/workshop';
import { fetchAddressByCep, formatCep, normalizeCep } from '../utils/viacep';
import { formatCnpjBR, formatPhoneBR } from '../utils/workshopLogic';

interface WorkshopSettingsViewProps {
  settings: WorkshopSettings;
  onSaveSettings: (next: WorkshopSettings) => void;
  onResetRecords: () => void;
}

function resizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo inválido. Use PNG, JPG ou WEBP.'));
      img.onload = () => {
        const maxW = 360;
        const maxH = 140;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result ?? ''));
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/png', 0.92));
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  });
}

export function WorkshopSettingsView({
  settings,
  onSaveSettings,
  onResetRecords,
}: WorkshopSettingsViewProps) {
  const [name, setName] = useState(settings.name);
  const [cnpj, setCnpj] = useState(settings.cnpj);
  const [phone, setPhone] = useState(settings.phone);
  const [email, setEmail] = useState(settings.email ?? '');
  const [address, setAddress] = useState(settings.address);
  const [warrantyDays, setWarrantyDays] = useState(String(settings.warrantyDays ?? 90));
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logoDataUrl ?? '');
  const [logoDisplayMode, setLogoDisplayMode] = useState<WorkshopLogoDisplayMode>(
    settings.logoDisplayMode ?? 'name_only'
  );
  const [receiptFooterNote, setReceiptFooterNote] = useState(
    settings.receiptFooterNote ?? ''
  );

  const [cepInput, setCepInput] = useState('');
  const [cepNumber, setCepNumber] = useState('');
  const [cepLoading, setCepLoading] = useState(false);
  const [cepMsg, setCepMsg] = useState('');
  const [logoError, setLogoError] = useState('');
  const [nameError, setNameError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setName(settings.name);
    setCnpj(settings.cnpj);
    setPhone(settings.phone);
    setEmail(settings.email ?? '');
    setAddress(settings.address);
    setWarrantyDays(String(settings.warrantyDays ?? 90));
    setLogoDataUrl(settings.logoDataUrl ?? '');
    setLogoDisplayMode(settings.logoDisplayMode ?? 'name_only');
    setReceiptFooterNote(settings.receiptFooterNote ?? '');
  }, [settings]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError('');
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      if (dataUrl.length > 260000) {
        setLogoError('A imagem da logo ficou muito pesada. Escolha uma imagem menor.');
        return;
      }
      setLogoDataUrl(dataUrl);
      if (logoDisplayMode === 'name_only') {
        setLogoDisplayMode('logo_and_name');
      }
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    }
  };

  const handleLookupCep = async () => {
    const clean = normalizeCep(cepInput);
    if (clean.length !== 8) {
      setCepMsg('Digite um CEP válido com 8 números.');
      return;
    }
    setCepLoading(true);
    setCepMsg('');
    const result = await fetchAddressByCep(clean);
    setCepLoading(false);
    if (!result.ok || !result.address) {
      setCepMsg(result.error ?? 'CEP não encontrado.');
      return;
    }
    const a = result.address;
    const numPart = cepNumber.trim() ? `, ${cepNumber.trim()}` : '';
    const full = `${a.street}${numPart}${a.neighborhood ? ` · ${a.neighborhood}` : ''} · ${a.city} - ${a.state} · CEP ${a.cep}`;
    setAddress(full);
    setCepMsg(`Endereço preenchido via ViaCEP (${a.city}/${a.state}).`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setNameError('Informe o nome da oficina (mínimo 2 caracteres).');
      return;
    }

    const days = Math.max(0, Math.min(3650, Number(warrantyDays) || 0));
    onSaveSettings({
      name: cleanName,
      cnpj: formatCnpjBR(cnpj),
      phone: formatPhoneBR(phone),
      email: email.trim(),
      address: address.trim(),
      warrantyDays: days,
      logoDataUrl,
      logoDisplayMode: logoDataUrl ? logoDisplayMode : 'name_only',
      receiptFooterNote: receiptFooterNote.trim(),
    });
    setNameError('');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const showPreviewLogo = Boolean(logoDataUrl && logoDisplayMode !== 'name_only');
  const showPreviewName = !logoDataUrl || logoDisplayMode !== 'logo_only';

  return (
    <section className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Configurações da Oficina
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Personalize nome, logo, dados cadastrais e termo de garantia exibidos no sistema e nos recibos
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Visual Identity (Logo or Name) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center shrink-0">
              <ImagePlus className="w-5 h-5 text-orange-600" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Logo ou Nome no Topo & Recibo
              </h2>
              <p className="text-xs text-slate-500">
                Escolha exibir uma imagem de logo, só o nome ou ambos
              </p>
            </div>
          </div>

          {/* Live Preview */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pré-visualização
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center gap-3 min-h-[56px]">
              {showPreviewLogo && (
                <img
                  src={logoDataUrl}
                  alt={name || 'Logo da Oficina'}
                  className="h-9 w-auto max-w-[150px] object-contain shrink-0"
                />
              )}
              {showPreviewName && (
                <span className="font-display text-base font-bold text-slate-900 truncate">
                  {name || 'Minha Oficina Automotiva'}
                </span>
              )}
            </div>
          </div>

          {/* Display Mode Selector */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700">
              Como exibir a marca da oficina
            </span>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  {
                    id: 'name_only',
                    title: 'Somente o Nome da Oficina',
                    desc: 'Visual limpo sem imagem de logo',
                  },
                  {
                    id: 'logo_and_name',
                    title: 'Imagem da Logo + Nome',
                    desc: 'Exibe a logo ao lado do nome no topo e no recibo',
                  },
                  {
                    id: 'logo_only',
                    title: 'Somente a Imagem da Logo',
                    desc: 'Ideal quando a logo já contém o nome da oficina',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLogoDisplayMode(opt.id)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    logoDisplayMode === opt.id
                      ? 'border-orange-600 bg-orange-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900">{opt.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Upload Logo File */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <label
              htmlFor="workshop-logo-upload"
              className="block text-xs font-semibold text-slate-700"
            >
              Imagem da Logo (PNG, JPG ou WEBP)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="workshop-logo-upload"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
                <span>{logoDataUrl ? 'Trocar Imagem da Logo' : 'Enviar Imagem da Logo'}</span>
              </label>
              <input
                id="workshop-logo-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoUpload}
                className="sr-only"
              />
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoDataUrl('');
                    setLogoDisplayMode('name_only');
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-red-50 text-red-600 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remover Logo</span>
                </button>
              )}
            </div>
            {logoError && (
              <p role="alert" className="text-xs font-semibold text-red-600">
                {logoError}
              </p>
            )}
          </div>
        </div>

        {/* Right: Workshop Registration Fields */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-slate-700" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Dados Gerais & Endereço da Oficina
                </h2>
                <p className="text-xs text-slate-500">
                  Preencha as informações que sairão no cabeçalho do recibo e na plataforma
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="ws-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome da Oficina <span className="text-orange-600">*</span>
                </label>
                <input
                  id="ws-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError('');
                  }}
                  placeholder="Ex.: Auto Mecânica Silva & Filhos"
                  className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
                {nameError && <p className="text-xs text-red-600 mt-1">{nameError}</p>}
              </div>

              <div>
                <label htmlFor="ws-cnpj" className="block text-xs font-semibold text-slate-700 mb-1">
                  CNPJ da Oficina
                </label>
                <input
                  id="ws-cnpj"
                  type="text"
                  value={cnpj}
                  onChange={(e) => setCnpj(formatCnpjBR(e.target.value))}
                  placeholder="00.000.000/0001-00"
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>

              <div>
                <label htmlFor="ws-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  Telefone / WhatsApp
                </label>
                <input
                  id="ws-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>

              <div>
                <label htmlFor="ws-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail de contato (opcional)
                </label>
                <input
                  id="ws-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contato@oficina.com.br"
                  className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>

              <div>
                <label htmlFor="ws-warranty" className="block text-xs font-semibold text-slate-700 mb-1">
                  Garantia padrão dos serviços (dias)
                </label>
                <input
                  id="ws-warranty"
                  type="number"
                  min={0}
                  max={3650}
                  value={warrantyDays}
                  onChange={(e) => setWarrantyDays(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
                />
              </div>
            </div>

            {/* ViaCEP Helper for Workshop Address */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <MapPin className="w-3.5 h-3.5 text-orange-600" aria-hidden="true" />
                <span>Preencher endereço pelo CEP (ViaCEP)</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={cepInput}
                  onChange={(e) => setCepInput(formatCep(e.target.value))}
                  placeholder="CEP 01001-000"
                  aria-label="CEP da oficina"
                  className="w-36 min-h-[40px] px-3 text-xs font-mono bg-white rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  value={cepNumber}
                  onChange={(e) => setCepNumber(e.target.value)}
                  placeholder="Nº (ex.: 480)"
                  aria-label="Número do endereço da oficina"
                  className="w-28 min-h-[40px] px-3 text-xs font-mono bg-white rounded-lg border border-slate-300"
                />
                <button
                  type="button"
                  onClick={() => void handleLookupCep()}
                  disabled={cepLoading}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {cepLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Buscar CEP</span>
                </button>
              </div>
              {cepMsg && <p className="text-[11px] text-slate-600">{cepMsg}</p>}
            </div>

            <div>
              <label htmlFor="ws-address" className="block text-xs font-semibold text-slate-700 mb-1">
                Endereço completo exibido no recibo
              </label>
              <input
                id="ws-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rua / Av., Número, Bairro, Cidade - UF"
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
              />
            </div>

            <div>
              <label htmlFor="ws-footer" className="block text-xs font-semibold text-slate-700 mb-1">
                Observação adicional no rodapé do recibo (opcional)
              </label>
              <input
                id="ws-footer"
                type="text"
                value={receiptFooterNote}
                onChange={(e) => setReceiptFooterNote(e.target.value)}
                placeholder="Ex.: Chave PIX: 00.000.000/0001-00 · Horário Seg-Sex 8h às 18h"
                className="w-full min-h-[44px] px-3.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-600"
              />
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              {savedNotice ? (
                <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Configurações salvas!</span>
                </span>
              ) : (
                <span className="text-xs text-slate-500">
                  Alterações aplicadas imediatamente no topo e nos recibos
                </span>
              )}

              <button
                type="submit"
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>Salvar Configurações</span>
              </button>
            </div>
          </div>

          {/* System Reset Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Zerar Lançamentos do Sistema
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Limpa todos os clientes, ordens de serviço, colaboradores e lançamentos financeiros locais, mantendo as configurações da oficina.
              </p>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Zerar Lançamentos</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetRecords();
                    setConfirmReset(false);
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  Confirmar Limpeza
                </button>
              </div>
            )}
          </div>
        </div>
      </form>
    </section>
  );
}
