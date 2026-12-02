import { useMemo, useState, type FormEvent } from 'react';
import {
  UserPlus,
  Users,
  Search,
  ListPlus,
  Edit3,
  Trash2,
  X,
  Phone,
  CheckCircle2,
  HeartHandshake,
  AlertCircle,
  Clock,
  MessageCircle,
} from 'lucide-react';
import type {
  AttendanceRecord,
  CellGroup,
  CellMeeting,
  CellMember,
  MemberThermometer,
} from '../types/attendance';
import {
  computeMemberThermometer,
  formatDateBR,
  formatWhatsAppUrl,
  getTodayIso,
} from '../lib/attendanceMath';

interface MembersViewProps {
  cell: CellGroup;
  members: CellMember[];
  meetings: CellMeeting[];
  records: AttendanceRecord[];
  onAddBulk: (
    items: Array<{ full_name: string; phone?: string | null; notes?: string | null; joined_at?: string | null }>
  ) => Promise<void>;
  onUpdateMember: (
    memberId: string,
    patch: Partial<Pick<CellMember, 'full_name' | 'phone' | 'email' | 'notes' | 'active' | 'joined_at'>>
  ) => Promise<void>;
  onDeleteMember: (memberId: string) => Promise<void>;
}

export function MembersView({
  cell,
  members,
  meetings,
  records,
  onAddBulk,
  onUpdateMember,
  onDeleteMember,
}: MembersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'care_needed' | 'healthy' | 'inactive'>('all');

  const [showAddModal, setShowAddModal] = useState<'single' | 'bulk' | null>(null);
  const [editingMember, setEditingMember] = useState<CellMember | null>(null);
  const [detailThermo, setDetailThermo] = useState<MemberThermometer | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [joinedAt, setJoinedAt] = useState(getTodayIso());
  const [formError, setFormError] = useState<string | null>(null);
  const [bulkText, setBulkText] = useState('');
  const [saving, setSaving] = useState(false);

  const thermoList = useMemo(
    () =>
      members.map((m) =>
        computeMemberThermometer(m, meetings, records, cell.min_attendance_pct)
      ),
    [members, meetings, records, cell.min_attendance_pct]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return thermoList.filter((t) => {
      const matchesName = !q || t.member.full_name.toLowerCase().includes(q);
      if (!matchesName) return false;
      if (statusFilter === 'inactive') return !t.member.active;
      if (!t.member.active) return false;
      if (statusFilter === 'healthy') return t.careLevel === 'healthy';
      if (statusFilter === 'care_needed') {
        return t.careLevel === 'care_needed' || t.careLevel === 'attention';
      }
      return true;
    });
  }, [thermoList, search, statusFilter]);

  function openSingleModal(member?: CellMember) {
    if (member) {
      setEditingMember(member);
      setFullName(member.full_name);
      setPhone(member.phone ?? '');
      setNotes(member.notes ?? '');
      setJoinedAt(member.joined_at ?? getTodayIso());
      setFormError(null);
      setShowAddModal('single');
    } else {
      setEditingMember(null);
      setFullName('');
      setPhone('');
      setNotes('');
      setJoinedAt(getTodayIso());
      setFormError(null);
      setShowAddModal('single');
    }
  }

  async function handleSaveSingle(e: FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      if (editingMember) {
        await onUpdateMember(editingMember.id, {
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          notes: notes.trim() || null,
          joined_at: joinedAt || getTodayIso(),
        });
      } else {
        await onAddBulk([
          {
            full_name: fullName.trim(),
            phone: phone.trim() || null,
            notes: notes.trim() || null,
            joined_at: joinedAt || getTodayIso(),
          },
        ]);
      }
      setShowAddModal(null);
      setEditingMember(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar membro.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveBulk(e: FormEvent) {
    e.preventDefault();
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setSaving(true);
    setFormError(null);
    try {
      await onAddBulk(
        lines.map((line) => {
          const [namePart, phonePart] = line.split(/[;,]/).map((s) => s.trim());
          return {
            full_name: namePart,
            phone: phonePart || null,
            joined_at: joinedAt || getTodayIso(),
          };
        })
      );
      setBulkText('');
      setShowAddModal(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao importar membros.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#1E3A2F]">Membros da Célula</h2>
          <p className="text-sm text-[#6C655A] mt-0.5">
            Acompanhe a frequência de cada irmão(ã) e veja quem precisa de cuidado pastoral (meta {cell.min_attendance_pct}%).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setJoinedAt(getTodayIso());
              setShowAddModal('bulk');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] hover:border-[#C59B48] text-xs sm:text-sm font-semibold text-[#1E3A2F] cursor-pointer"
          >
            <ListPlus className="w-4 h-4 text-[#C59B48]" />
            Importar Lista
          </button>
          <button
            type="button"
            onClick={() => openSingleModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1E3A2F] hover:bg-[#284D3F] text-white text-xs sm:text-sm font-semibold shadow-xs cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#E7C983]" />
            Novo Membro
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#A08B63] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar membro pelo nome..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-sm text-[#1E3A2F] placeholder:text-[#A59D90] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {[
            { id: 'all', label: 'Ativos' },
            { id: 'care_needed', label: 'Precisam de Cuidado' },
            { id: 'healthy', label: 'Frequentes' },
            { id: 'inactive', label: 'Inativos' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#1E3A2F] text-white border-[#1E3A2F]'
                  : 'bg-white text-[#6C655A] border-[#E7DDCD] hover:border-[#C59B48]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E7DDCD] p-10 text-center">
          <Users className="w-10 h-10 text-[#C59B48] mx-auto mb-3 opacity-80" />
          <p className="text-sm font-semibold text-[#1E3A2F]">Nenhum membro encontrado</p>
          <p className="text-xs text-[#6C655A] mt-1">
            Adicione os membros da célula individualmente ou importe uma lista de nomes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((t) => {
            const pct = t.attendancePct;
            const waUrl = formatWhatsAppUrl(
              t.member.phone,
              `Oi ${t.member.full_name.split(' ')[0]}, tudo bem? Sentimos sua falta na ${cell.name}!`
            );

            return (
              <div
                key={t.member.id}
                className="bg-white rounded-2xl border border-[#E7DDCD] p-4 shadow-xs hover:border-[#C59B48]/70 transition-all flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setDetailThermo(t)}
                    className="text-left min-w-0 flex-1 cursor-pointer group"
                  >
                    <h3 className="text-base font-bold text-[#1E3A2F] group-hover:text-[#A77D2C] transition-colors truncate">
                      {t.member.full_name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#6C655A]">
                      {t.member.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#A08B63]" />
                          {t.member.phone}
                        </span>
                      )}
                      <span>
                        {t.presentCount}P · {t.justifiedCount}J · {t.absentCount}F
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {t.careLevel === 'healthy' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F2EA] text-[#1F5E3B] text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Frequente
                      </span>
                    )}
                    {t.careLevel === 'attention' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FDF4DF] text-[#8A6116] text-xs font-bold">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Atenção
                      </span>
                    )}
                    {t.careLevel === 'care_needed' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FCEAE8] text-[#9B3A32] text-xs font-bold">
                        <HeartHandshake className="w-3.5 h-3.5" />
                        Cuidado
                      </span>
                    )}
                    {t.careLevel === 'pending' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F3ECE1] text-[#6C655A] text-xs font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        Sem reuniões
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#6C655A]">
                      Termômetro ({t.effectivePresences}/{t.completedMeetingsCount} reuniões)
                      {t.consecutiveAbsences >= 2 && (
                        <strong className="text-[#9B3A32] ml-1.5">
                          · {t.consecutiveAbsences} faltas seguidas
                        </strong>
                      )}
                    </span>
                    <span className="font-bold text-[#1E3A2F]">
                      {pct === null ? '—' : `${pct.toFixed(0)}%`}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#F3ECE1] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        t.careLevel === 'care_needed'
                          ? 'bg-[#C96B63]'
                          : t.careLevel === 'attention'
                            ? 'bg-[#D4A74A]'
                            : 'bg-[#3C7A57]'
                      }`}
                      style={{ width: `${Math.min(100, pct ?? 0)}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-[#F3ECE1] text-xs">
                  <button
                    type="button"
                    onClick={() => setDetailThermo(t)}
                    className="font-semibold text-[#A77D2C] hover:text-[#8A6116] cursor-pointer"
                  >
                    Ver histórico →
                  </button>

                  <div className="flex items-center gap-1">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        title="Enviar mensagem no WhatsApp"
                        className="p-1.5 rounded-lg text-[#1F5E3B] hover:bg-[#E6F2EA]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openSingleModal(t.member)}
                      title="Editar membro"
                      className="p-1.5 rounded-lg text-[#6C655A] hover:bg-[#FAF7F2] hover:text-[#1E3A2F] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMember(t.member.id, { active: !t.member.active })
                      }
                      className="px-2 py-1 rounded-lg text-[#6C655A] hover:bg-[#FAF7F2] hover:text-[#1E3A2F] cursor-pointer"
                    >
                      {t.member.active ? 'Desativar' : 'Reativar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMember(t.member.id)}
                      title="Excluir membro"
                      className="p-1.5 rounded-lg text-[#8E8577] hover:bg-[#FCEAE8] hover:text-[#9B3A32] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Adicionar / Editar Membro */}
      {showAddModal === 'single' && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E3A2F]/35 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-[#FAF7F2] border border-[#E7DDCD] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl max-h-[92dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-[#1E3A2F]">
                {editingMember ? 'Editar Membro' : 'Cadastrar Membro'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(null)}
                className="p-1.5 rounded-lg hover:bg-[#F3ECE1] cursor-pointer"
              >
                <X className="w-5 h-5 text-[#6C655A]" />
              </button>
            </div>

            <form onSubmit={handleSaveSingle} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex.: Maria Clara Oliveira"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-sm text-[#1E3A2F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1">
                  WhatsApp / Telefone (opcional)
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-sm text-[#1E3A2F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1">
                  Observações / Pedido de Oração
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Visitante recente, trabalha à noite..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-sm text-[#1E3A2F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1">
                  Membro desde
                </label>
                <input
                  type="date"
                  required
                  value={joinedAt}
                  onChange={(e) => setJoinedAt(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-base sm:text-sm text-[#1E3A2F]"
                />
                <p className="text-[11px] text-[#6C655A] mt-1">
                  Reuniões antes desta data não contam como falta.
                </p>
              </div>

              {formError && (
                <div className="rounded-xl bg-[#FCEAE8] border border-[#F2C4BE] px-3.5 py-2.5 text-xs font-medium text-[#9B3A32]">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#E7DDCD] bg-white text-sm font-semibold text-[#6C655A] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#1E3A2F] text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Importacao em Lote */}
      {showAddModal === 'bulk' && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E3A2F]/35 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-[#FAF7F2] border border-[#E7DDCD] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl max-h-[92dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xl font-bold text-[#1E3A2F]">Importar Membros em Lote</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(null)}
                className="p-1.5 rounded-lg hover:bg-[#F3ECE1] cursor-pointer"
              >
                <X className="w-5 h-5 text-[#6C655A]" />
              </button>
            </div>
            <p className="text-xs text-[#6C655A] mb-3">
              Cole um nome por linha. Para incluir telefone/WhatsApp, separe por vírgula ou ponto e
              vírgula (ex.: <code className="bg-white px-1 rounded">Ana Silva; (11) 99999-0000</code>).
            </p>

            <form onSubmit={handleSaveBulk} className="space-y-4">
              <textarea
                rows={7}
                required
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'Ana Paula Mendes\nCarlos Eduardo Souza; (11) 98888-1234\nMariana Costa'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-sm text-[#1E3A2F] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40"
              />
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1">
                  Membro desde
                </label>
                <input
                  type="date"
                  required
                  value={joinedAt}
                  onChange={(e) => setJoinedAt(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-base sm:text-sm text-[#1E3A2F]"
                />
                <p className="text-[11px] text-[#6C655A] mt-1">
                  Reuniões antes desta data não contam como falta.
                </p>
              </div>

              {formError && (
                <div className="rounded-xl bg-[#FCEAE8] border border-[#F2C4BE] px-3.5 py-2.5 text-xs font-medium text-[#9B3A32]">
                  {formError}
                </div>
              )}


              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#E7DDCD] bg-white text-sm font-semibold text-[#6C655A] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#1E3A2F] text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Importando...' : 'Importar Membros'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ficha Individual */}
      {detailThermo && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E3A2F]/35 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-[#FAF7F2] border border-[#E7DDCD] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[88dvh] overscroll-contain pb-[env(safe-area-inset-bottom)] sm:pb-0 flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 bg-white border-b border-[#E7DDCD] flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-[#1E3A2F]">
                  {detailThermo.member.full_name}
                </h3>
                <p className="text-xs text-[#6C655A]">
                  Acompanhamento individual · Meta da célula: {cell.min_attendance_pct}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailThermo(null)}
                className="p-1.5 rounded-lg hover:bg-[#F3ECE1] cursor-pointer"
              >
                <X className="w-5 h-5 text-[#6C655A]" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="bg-white rounded-2xl border border-[#E7DDCD] p-3">
                  <p className="text-lg font-bold text-[#1F5E3B]">{detailThermo.presentCount}</p>
                  <p className="text-[11px] text-[#6C655A]">Presenças</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#E7DDCD] p-3">
                  <p className="text-lg font-bold text-[#8A6116]">{detailThermo.justifiedCount}</p>
                  <p className="text-[11px] text-[#6C655A]">Justificadas</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#E7DDCD] p-3">
                  <p className="text-lg font-bold text-[#9B3A32]">{detailThermo.absentCount}</p>
                  <p className="text-[11px] text-[#6C655A]">Faltas</p>
                </div>
              </div>

              <div
                className={`rounded-2xl p-3.5 text-xs border ${
                  detailThermo.careLevel === 'care_needed'
                    ? 'bg-[#FCEAE8] border-[#F2C4BE] text-[#9B3A32]'
                    : detailThermo.careLevel === 'attention'
                      ? 'bg-[#FDF4DF] border-[#E6D3A8] text-[#8A6116]'
                      : 'bg-[#E6F2EA] border-[#C3E0CC] text-[#1F5E3B]'
                }`}
              >
                {detailThermo.careLevel === 'pending' ? (
                  <span>Aguardando a primeira reunião da célula para iniciar o termômetro.</span>
                ) : detailThermo.careLevel === 'care_needed' ? (
                  <span>
                    Frequência em <strong>{detailThermo.attendancePct?.toFixed(0)}%</strong> (abaixo da
                    meta de {cell.min_attendance_pct}%).{' '}
                    {detailThermo.consecutiveAbsences > 0
                      ? `Está ausente há ${detailThermo.consecutiveAbsences} reunião(ões) seguida(s). `
                      : ''}
                    Recomendado entrar em contato ou fazer uma visita pastoral nesta semana.
                  </span>
                ) : detailThermo.careLevel === 'attention' ? (
                  <span>
                    Frequência em <strong>{detailThermo.attendancePct?.toFixed(0)}%</strong>.{' '}
                    {detailThermo.consecutiveAbsences >= 2
                      ? `Faltou às últimas ${detailThermo.consecutiveAbsences} reuniões — vale mandar uma mensagem carinhosa.`
                      : 'Está próximo do limite mínimo — acompanhar nas próximas semanas.'}
                  </span>
                ) : (
                  <span>
                    Frequência saudável de{' '}
                    <strong>{detailThermo.attendancePct?.toFixed(0)}%</strong>! Participação firme
                    na célula.
                  </span>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#E7DDCD] divide-y divide-[#EFE7D9]">
                {meetings
                  .filter((m) => m.status === 'completed')
                  .sort((a, b) => b.meeting_date.localeCompare(a.meeting_date))
                  .map((meet) => {
                    const rec = records.find(
                      (r) =>
                        r.meeting_id === meet.id && r.member_id === detailThermo.member.id
                    );
                    const st = rec?.status ?? 'absent';
                    return (
                      <div
                        key={meet.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#1E3A2F]">
                            {formatDateBR(meet.meeting_date)}
                          </p>
                          {(meet.topic || rec?.note) && (
                            <p className="text-[#6C655A]">
                              {[meet.topic, rec?.note].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold ${
                            st === 'present'
                              ? 'bg-[#E6F2EA] text-[#1F5E3B]'
                              : st === 'justified'
                                ? 'bg-[#FDF4DF] text-[#8A6116]'
                                : 'bg-[#FCEAE8] text-[#9B3A32]'
                          }`}
                        >
                          {st === 'present'
                            ? 'Presente'
                            : st === 'justified'
                              ? 'Justificada'
                              : 'Falta'}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
