import {
  BarChart3,
  CalendarClock,
  Plus,
  Settings,
  Store,
  Users,
} from 'lucide-react';
import type { WorkshopSettings } from '../types/workshop';

export type AppTab = 'totem' | 'agenda' | 'clientes' | 'financeiro' | 'config';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onQuickNewOrder: () => void;
  settings: WorkshopSettings;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; mobileLabel: string; icon: typeof Store }> = [
  { id: 'totem', label: 'Balcão', mobileLabel: 'Balcão', icon: Store },
  { id: 'agenda', label: 'Agenda & OS', mobileLabel: 'Agenda', icon: CalendarClock },
  { id: 'clientes', label: 'Clientes', mobileLabel: 'Clientes', icon: Users },
  { id: 'financeiro', label: 'Financeiro', mobileLabel: 'Caixa', icon: BarChart3 },
  { id: 'config', label: 'Oficina', mobileLabel: 'Oficina', icon: Settings },
];

export function TopNav({
  activeTab,
  onSelectTab,
  onQuickNewOrder,
  settings,
}: TopNavProps) {
  const showLogo = Boolean(settings.logoDataUrl && settings.logoDisplayMode !== 'name_only');
  const showName = !settings.logoDataUrl || settings.logoDisplayMode !== 'logo_only';

  return (
    <>
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-8">
          <button
            type="button"
            onClick={() => onSelectTab('totem')}
            aria-label={settings.name}
            className="font-display text-base sm:text-lg md:text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5 max-w-[220px] sm:max-w-[290px] shrink text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 rounded-md px-1 cursor-pointer"
          >
            {showLogo && (
              <img
                src={settings.logoDataUrl}
                alt={settings.name}
                className="h-8 sm:h-9 w-auto max-w-[140px] object-contain shrink-0"
              />
            )}
            {showName && <span className="truncate">{settings.name}</span>}
          </button>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[40px] px-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 ${
                    isActive
                      ? 'text-orange-600 border-orange-600'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onQuickNewOrder}
              className="min-h-[40px] px-3 sm:px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-orange-600"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span className="sm:hidden">Pedido</span>
              <span className="hidden sm:inline">Atendimento</span>
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="Navegação rápida celular"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-15"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
                isActive ? 'text-orange-600 font-semibold' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] leading-none whitespace-nowrap">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
