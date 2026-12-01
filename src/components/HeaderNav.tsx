import {
  ClipboardCheck,
  CalendarDays,
  Users,
  Thermometer,
  Plus,
  Settings2,
  LogOut,
  RotateCcw,
  Network,
  UserCircle2,
} from 'lucide-react';
import type { CellGroup } from '../types/attendance';
import { isSupabaseConfigured, LOGO_URL } from '../lib/supabase';

export type AppTab = 'rollcall' | 'thermometer' | 'members' | 'calendar' | 'team';

interface NavigationProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  cells: CellGroup[];
  selectedCellId: string | null;
  onSelectCell: (id: string) => void;
  onNewCell: () => void;
  onEditCell: () => void;
  userEmail: string | null;
  userName: string | null;
  roleLabel: string | null;
  /** Só o super admin cria células. */
  canCreateCell: boolean;
  /** Super admin, coordenadores e supervisores veem a aba Equipe. */
  showTeamTab: boolean;
  onOpenProfile: () => void;
  onSignOut: () => void;
  onResetDemo?: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof ClipboardCheck }> = [
  { id: 'rollcall', label: 'Chamada Semanal', shortLabel: 'Chamada', icon: ClipboardCheck },
  { id: 'thermometer', label: 'Termômetro & Cuidado', shortLabel: 'Termômetro', icon: Thermometer },
  { id: 'members', label: 'Membros da Célula', shortLabel: 'Membros', icon: Users },
  { id: 'calendar', label: 'Dias de Reunião', shortLabel: 'Reuniões', icon: CalendarDays },
];

const TEAM_ITEM = { id: 'team' as AppTab, label: 'Equipe & Acessos', shortLabel: 'Equipe', icon: Network };

export function HeaderAndSidebar({
  activeTab,
  onSelectTab,
  cells,
  selectedCellId,
  onSelectCell,
  onNewCell,
  onEditCell,
  userEmail,
  userName,
  roleLabel,
  canCreateCell,
  showTeamTab,
  onOpenProfile,
  onSignOut,
  onResetDemo,
}: NavigationProps) {
  const selectedCell = cells.find((c) => c.id === selectedCellId) ?? null;
  const navItems = showTeamTab ? [...NAV_ITEMS, TEAM_ITEM] : NAV_ITEMS;

  return (
    <>
      {/* Top Bar Mobile / Tablet */}
      <header className="no-print sticky top-0 z-30 bg-[#FAF7F2]/90 backdrop-blur-md border-b border-[#E7DDCD] lg:hidden">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={LOGO_URL}
              alt="Logo"
              className="w-9 h-9 rounded-xl object-contain bg-white border border-[#E7DDCD] p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display text-lg font-bold text-[#1E3A2F] leading-none truncate">
                IBaRC · Células
              </p>
              <p className="text-[11px] text-[#6C655A] truncate mt-0.5">
                {selectedCell
                  ? `Meta ${selectedCell.min_attendance_pct}% · ${selectedCell.leader_name ?? 'Sem líder'}`
                  : 'Nenhuma célula selecionada'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {canCreateCell && (
              <button
                type="button"
                onClick={onNewCell}
                title="Nova célula"
                className="p-2 rounded-xl bg-[#F8F1E2] border border-[#E6D3A8] text-[#8A6116] hover:bg-[#F2E5C7] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}
            {selectedCell && (
              <button
                type="button"
                onClick={onEditCell}
                title="Configurar célula"
                className="p-2 rounded-xl bg-white border border-[#E7DDCD] text-[#1E3A2F] hover:bg-[#F3ECE1] cursor-pointer"
              >
                <Settings2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenProfile}
              title="Meu perfil"
              className="p-2 rounded-xl bg-white border border-[#E7DDCD] text-[#1E3A2F] hover:bg-[#F3ECE1] cursor-pointer"
            >
              <UserCircle2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onSignOut}
              title="Sair"
              className="p-2 rounded-xl bg-white border border-[#E7DDCD] text-[#6C655A] hover:text-[#9B3A32] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Seletor de Celula Mobile */}
        {cells.length > 0 && (
          <div className="px-4 pb-2.5 flex items-center gap-2 overflow-x-auto">
            {cells.map((cell) => {
              const active = cell.id === selectedCellId;
              return (
                <button
                  key={cell.id}
                  type="button"
                  onClick={() => onSelectCell(cell.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1E3A2F] text-white border-[#1E3A2F]'
                      : 'bg-white text-[#6C655A] border-[#E7DDCD]'
                  }`}
                >
                  {cell.name}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#E7DDCD] z-30">
        <div className="p-6 border-b border-[#EFE7D9] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF7F2] border border-[#E7DDCD] p-1 flex items-center justify-center shrink-0">
            <img src={LOGO_URL} alt="Logo" className="w-full h-full object-contain rounded-xl" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#1E3A2F] leading-none">
              IBaRC
            </h1>
            <p className="text-xs text-[#6C655A] mt-1">Células &amp; Cuidado Pastoral</p>
          </div>
        </div>

        {/* Seletor de Celula */}
        <div className="p-4 border-b border-[#EFE7D9]">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8E8577]">
              Célula Ativa
            </span>
            {canCreateCell && (
              <button
                type="button"
                onClick={onNewCell}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A77D2C] hover:text-[#8A6116] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova
              </button>
            )}
          </div>

          {cells.length > 0 ? (
            <div className="space-y-1.5">
              <select
                value={selectedCellId ?? ''}
                onChange={(e) => onSelectCell(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-sm font-semibold text-[#1E3A2F] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40 cursor-pointer"
              >
                {cells.map((cell) => (
                  <option key={cell.id} value={cell.id}>
                    {cell.name}
                  </option>
                ))}
              </select>

              {selectedCell && (
                <div className="px-1 pt-1 space-y-1">
                  {selectedCell.host_location && (
                    <p className="text-[11px] text-[#6C655A] truncate">
                      {selectedCell.host_location}
                    </p>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#6C655A]">
                      Meta: <strong className="text-[#1E3A2F]">{selectedCell.min_attendance_pct}%</strong>
                    </span>
                    <button
                      type="button"
                      onClick={onEditCell}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#6C655A] hover:text-[#1E3A2F] cursor-pointer"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Configurar
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : canCreateCell ? (
            <button
              type="button"
              onClick={onNewCell}
              className="w-full py-2.5 px-3 rounded-xl bg-[#F8F1E2] border border-[#E6D3A8] text-xs font-semibold text-[#8A6116] hover:bg-[#F1E4C8] cursor-pointer"
            >
              + Cadastrar primeira célula
            </button>
          ) : (
            <p className="px-1 text-xs text-[#6C655A]">Nenhuma célula atribuída a você ainda.</p>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1E3A2F] text-white shadow-sm'
                    : 'text-[#5C554B] hover:bg-[#FAF7F2] hover:text-[#1E3A2F]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#E7C983]' : 'text-[#A08B63]'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-[#EFE7D9] bg-[#FAF7F2]/60 space-y-2">
          {!isSupabaseConfigured && onResetDemo && (
            <button
              type="button"
              onClick={onResetDemo}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#F8F1E2] border border-[#E6D3A8] text-xs font-semibold text-[#8A6116] hover:bg-[#F2E5C7] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar Dados Demo
            </button>
          )}
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={onOpenProfile}
              title="Meu perfil"
              className="min-w-0 text-left rounded-lg hover:bg-white/80 px-1 py-0.5 -mx-1 cursor-pointer"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8577]">
                {roleLabel ?? (isSupabaseConfigured ? 'Conectado' : 'Modo Demonstração')}
              </p>
              <p className="text-xs text-[#1E3A2F] font-medium truncate">
                {userName || userEmail || 'Sessão local'}
              </p>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              title="Sair"
              className="p-2 rounded-xl text-[#6C655A] hover:bg-[#FCEAE8] hover:text-[#9B3A32] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E7DDCD] px-2 pb-[env(safe-area-inset-bottom)]">
        <div className={`grid ${navItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'} gap-1 py-1.5`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                  active ? 'text-[#1E3A2F] bg-[#F8F1E2]' : 'text-[#7B7468]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-[#B48731]' : ''}`} />
                <span className="text-[11px] font-semibold mt-0.5">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
