import { useState } from 'react';
import { Check, Columns2, Copy, List, Printer, X } from 'lucide-react';
import type { Customer, ServiceOrder, WorkshopSettings } from '../types/workshop';
import { calculateOrderTotals, formatCurrencyBRL } from '../utils/workshopLogic';

interface CompactReceiptModalProps {
  order: ServiceOrder;
  customer?: Customer;
  settings: WorkshopSettings;
  onClose: () => void;
}

const PAYMENT_LABELS: Record<ServiceOrder['paymentMethod'], string> = {
  pix: 'PIX',
  dinheiro: 'Dinheiro',
  cartao_credito: 'Cartão de Crédito',
  cartao_debito: 'Cartão de Débito',
  pendente: 'Pagamento Pendente',
};

const STATUS_LABELS: Record<ServiceOrder['status'], string> = {
  agendado: 'Agendado',
  na_rampa: 'Na Rampa',
  aguardando_peca: 'Aguardando Peça',
  pronto: 'Pronto para Retirada',
  entregue: 'Concluído / Entregue',
};

export function CompactReceiptModal({
  order,
  customer,
  settings,
  onClose,
}: CompactReceiptModalProps) {
  const [twoColumnMode, setTwoColumnMode] = useState(order.items.length > 10);
  const [copied, setCopied] = useState(false);

  const totals = calculateOrderTotals(order.items, order.discount);
  const serviceItems = order.items.filter((i) => i.kind === 'service');
  const partItems = order.items.filter((i) => i.kind === 'part');

  const formattedAddress = customer?.address.street
    ? `${customer.address.street}${customer.address.number ? `, ${customer.address.number}` : ''}${
        customer.address.neighborhood ? ` · ${customer.address.neighborhood}` : ''
      }${customer.address.city ? ` · ${customer.address.city}/${customer.address.state}` : ''}`
    : 'Não informado';

  const handlePrint = () => {
    window.print();
  };

  const handleCopyWhatsApp = async () => {
    const lines = [
      `*${settings.name}*`,
      `Recibo / OS: *${order.orderNumber}*`,
      `Cliente: ${order.customerName}`,
      `Veículo: ${order.vehicleModel || 'Não informado'} (${order.vehiclePlate || 'Sem placa'})`,
      '',
      '*Itens e Serviços:*',
      ...order.items.map(
        (item) =>
          `- ${item.qty}x ${item.description}: ${formatCurrencyBRL(item.qty * item.unitPrice)}`
      ),
      '',
      ...(totals.discount > 0 ? [`Desconto: -${formatCurrencyBRL(totals.discount)}`] : []),
      `*Total: ${formatCurrencyBRL(totals.netTotal)}*`,
      `Forma de pagamento: ${PAYMENT_LABELS[order.paymentMethod]}`,
      `Garantia dos serviços: ${settings.warrantyDays} dias.`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Recibo compacto ${order.orderNumber}`}
      className="print-only-container fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
    >
      <div className="w-full max-w-4xl space-y-3">
        {/* Toolbar — hidden when printing */}
        <div className="no-print bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
              Recibo Compacto · {order.orderNumber}
            </h2>
            <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
              {order.items.length} itens · 1 folha A4
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTwoColumnMode((v) => !v)}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {twoColumnMode ? (
                <>
                  <List className="w-4 h-4" aria-hidden="true" />
                  <span>Lista Única</span>
                </>
              ) : (
                <>
                  <Columns2 className="w-4 h-4" aria-hidden="true" />
                  <span>Compactar 2 Colunas</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Copiar WhatsApp</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Imprimir Página Única</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar recibo"
              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Single-Page Compact A4 Receipt Sheet */}
        <article className="receipt-sheet bg-white border border-slate-300 rounded-xl p-4 sm:p-6 text-slate-900 text-xs leading-snug shadow-sm">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-2.5 border-b-2 border-slate-900">
            <div className="flex items-start gap-3">
              {settings.logoDataUrl && settings.logoDisplayMode !== 'name_only' && (
                <img
                  src={settings.logoDataUrl}
                  alt={settings.name}
                  className="h-12 w-auto max-w-[140px] object-contain shrink-0"
                />
              )}
              <div>
                {(!settings.logoDataUrl || settings.logoDisplayMode !== 'logo_only') && (
                  <h1 className="font-display text-lg font-extrabold tracking-tight text-slate-900 uppercase">
                    {settings.name}
                  </h1>
                )}
                {(settings.cnpj || settings.phone || settings.email) && (
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {settings.cnpj ? (
                      <>
                        CNPJ: <span className="font-mono">{settings.cnpj}</span>
                      </>
                    ) : null}
                    {settings.cnpj && settings.phone ? ' · ' : ''}
                    {settings.phone ? (
                      <>
                        Tel: <span className="font-mono">{settings.phone}</span>
                      </>
                    ) : null}
                    {(settings.cnpj || settings.phone) && settings.email ? ' · ' : ''}
                    {settings.email ? <span>{settings.email}</span> : null}
                  </p>
                )}
                {settings.address && (
                  <p className="text-[11px] text-slate-600">{settings.address}</p>
                )}
              </div>
            </div>

            <div className="sm:text-right shrink-0 bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Recibo / Ordem de Serviço
              </div>
              <div className="font-mono text-base font-bold text-slate-900 tabular-nums">
                {order.orderNumber}
              </div>
              <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                Emissão: {order.completedAt || order.scheduledDate} · {STATUS_LABELS[order.status]}
              </div>
            </div>
          </div>

          {/* Customer & Vehicle Compact Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 py-2.5 border-b border-slate-200">
            <div className="bg-slate-50/70 border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Dados do Cliente
              </div>
              <div className="font-semibold text-slate-900 text-xs">{order.customerName}</div>
              <div className="text-[11px] text-slate-700 mt-0.5 font-mono tabular-nums">
                Tel: {order.customerPhone}
                {customer?.cpf
                  ? ` · ${customer.cpf.replace(/\D/g, '').length > 11 ? 'CNPJ' : 'CPF'}: ${customer.cpf}`
                  : ''}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5 truncate" title={formattedAddress}>
                End: {formattedAddress}
              </div>
            </div>

            <div className="bg-slate-50/70 border border-slate-200 rounded-md px-3 py-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Veículo & Atendimento
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 truncate">
                  {order.vehicleModel || 'Veículo não especificado'}
                </span>
                <span className="font-mono font-bold text-slate-900 border border-slate-300 bg-white px-1.5 py-0.5 rounded text-[11px] shrink-0">
                  {order.vehiclePlate || 'SEM PLACA'}
                </span>
              </div>
              <div className="text-[11px] text-slate-700 mt-0.5 font-mono tabular-nums">
                KM: {order.vehicleKm || '—'} · Técnico: {order.mechanicName || 'Equipe Oficina'}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                Pagamento: <strong className="text-slate-900">{PAYMENT_LABELS[order.paymentMethod]}</strong>{' '}
                ({order.paid ? 'Quitado' : 'Em aberto'})
              </div>
            </div>
          </div>

          {/* Itemized Services & Parts — Compact Layout for Many Lines */}
          <div className="py-2.5">
            {twoColumnMode ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Column 1: Services */}
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="bg-slate-100 px-2.5 py-1 flex items-center justify-between border-b border-slate-200">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
                      Serviços Executados ({serviceItems.length})
                    </span>
                    <span className="font-mono font-bold text-[11px] text-slate-900 tabular-nums">
                      {formatCurrencyBRL(totals.servicesSubtotal)}
                    </span>
                  </div>
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] text-slate-500">
                        <th className="py-1 px-2 font-semibold">Descrição</th>
                        <th className="py-1 px-1.5 text-center font-semibold w-10">Qtd</th>
                        <th className="py-1 px-2 text-right font-semibold w-20">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {serviceItems.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-2 px-2 text-slate-400 text-center">
                            Nenhum serviço lançado
                          </td>
                        </tr>
                      ) : (
                        serviceItems.map((item, idx) => (
                          <tr key={item.id}>
                            <td className="py-1 px-2 text-slate-800">
                              <span className="font-mono text-slate-400 mr-1">{idx + 1}.</span>
                              {item.description}
                            </td>
                            <td className="py-1 px-1.5 text-center font-mono tabular-nums text-slate-700">
                              {item.qty}
                            </td>
                            <td className="py-1 px-2 text-right font-mono tabular-nums font-medium text-slate-900">
                              {formatCurrencyBRL(item.qty * item.unitPrice)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Column 2: Parts */}
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="bg-slate-100 px-2.5 py-1 flex items-center justify-between border-b border-slate-200">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
                      Peças e Materiais ({partItems.length})
                    </span>
                    <span className="font-mono font-bold text-[11px] text-slate-900 tabular-nums">
                      {formatCurrencyBRL(totals.partsSubtotal)}
                    </span>
                  </div>
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] text-slate-500">
                        <th className="py-1 px-2 font-semibold">Peça / Material</th>
                        <th className="py-1 px-1.5 text-center font-semibold w-10">Qtd</th>
                        <th className="py-1 px-1.5 text-right font-semibold w-16">Unit.</th>
                        <th className="py-1 px-2 text-right font-semibold w-20">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {partItems.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-2 px-2 text-slate-400 text-center">
                            Nenhuma peça lançada
                          </td>
                        </tr>
                      ) : (
                        partItems.map((item, idx) => (
                          <tr key={item.id}>
                            <td className="py-1 px-2 text-slate-800">
                              <span className="font-mono text-slate-400 mr-1">{idx + 1}.</span>
                              {item.description}
                            </td>
                            <td className="py-1 px-1.5 text-center font-mono tabular-nums text-slate-700">
                              {item.qty}
                            </td>
                            <td className="py-1 px-1.5 text-right font-mono tabular-nums text-slate-600">
                              {formatCurrencyBRL(item.unitPrice)}
                            </td>
                            <td className="py-1 px-2 text-right font-mono tabular-nums font-medium text-slate-900">
                              {formatCurrencyBRL(item.qty * item.unitPrice)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-600">
                      <th className="py-1.5 px-2.5 font-bold w-10">#</th>
                      <th className="py-1.5 px-2 font-bold w-20">Tipo</th>
                      <th className="py-1.5 px-2 font-bold">Descrição do Serviço / Peça</th>
                      <th className="py-1.5 px-2 text-center font-bold w-12">Qtd</th>
                      <th className="py-1.5 px-2 text-right font-bold w-24">Valor Unit.</th>
                      <th className="py-1.5 px-2.5 text-right font-bold w-24">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {order.items.map((item, idx) => (
                      <tr key={item.id}>
                        <td className="py-1 px-2.5 font-mono text-slate-400 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-1 px-2 font-semibold text-slate-600">
                          {item.kind === 'service' ? 'Serviço' : 'Peça'}
                        </td>
                        <td className="py-1 px-2 text-slate-900 font-medium">{item.description}</td>
                        <td className="py-1 px-2 text-center font-mono tabular-nums text-slate-700">
                          {item.qty}
                        </td>
                        <td className="py-1 px-2 text-right font-mono tabular-nums text-slate-700">
                          {formatCurrencyBRL(item.unitPrice)}
                        </td>
                        <td className="py-1 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatCurrencyBRL(item.qty * item.unitPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Totals & Notes Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-slate-200 items-stretch">
            <div className="sm:col-span-7 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 flex flex-col justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Observações & Termo de Garantia
                </div>
                <p className="text-[11px] text-slate-700 mt-0.5">
                  {order.notes || 'Serviços executados conforme checklist técnico da oficina.'}
                </p>
              </div>
              <p className="text-[10px] text-slate-500 mt-1.5">
                Garantia legal de {settings.warrantyDays} dias sobre mão de obra executada e peças fornecidas pela oficina.
                {settings.receiptFooterNote ? ` ${settings.receiptFooterNote}` : ''}
              </p>
            </div>

            <div className="sm:col-span-5 bg-slate-900 text-white rounded-md px-3.5 py-2 flex flex-col justify-center space-y-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Subtotal Serviços</span>
                <span className="font-mono tabular-nums">{formatCurrencyBRL(totals.servicesSubtotal)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Subtotal Peças ({partItems.length})</span>
                <span className="font-mono tabular-nums">{formatCurrencyBRL(totals.partsSubtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-[11px] text-orange-300">
                  <span>Desconto Aplicado</span>
                  <span className="font-mono tabular-nums">-{formatCurrencyBRL(totals.discount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-1 border-t border-slate-700">
                <span className="text-xs font-bold uppercase tracking-wider">Total Geral</span>
                <span className="font-mono text-lg font-bold tabular-nums text-white">
                  {formatCurrencyBRL(totals.netTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-6 pb-1">
            <div className="text-center">
              <div className="border-t border-slate-400 pt-1 text-[11px] font-medium text-slate-700">
                {settings.name}
              </div>
              <div className="text-[10px] text-slate-500">Responsável pela Oficina</div>
            </div>
            <div className="text-center">
              <div className="border-t border-slate-400 pt-1 text-[11px] font-medium text-slate-700">
                {order.customerName}
              </div>
              <div className="text-[10px] text-slate-500">Assinatura do Cliente / Retirada</div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
