import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  X,
  FileCheck2,
  CheckCheck,
  Search,
  Calendar,
  Save,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  CellGroup,
  CellMeeting,
  CellMember,
} from '../types/attendance';
import {
  formatDateBR,
  formatDateLongBR,
  getTodayIso,
  isMemberExpectedAt,
} from '../lib/attendanceMath';

interface RollCallViewProps {
  cell: CellGroup;
  members: CellMember[];
  meetings: CellMeeting[];
  records: AttendanceRecord[];
  selectedMeetingId: string | null;
  onSelectMeeting: (meetingId: string) => void;
  onSaveAttendance: (
    meetingId: string,
    entries: Array<{ member_id: string; status: AttendanceStatus; note?: string | null }>,
    topic?: string | null
  ) => Promise<void>;
  onGoToCalendar: () => void;
  onGoToMembers: () => void;
}

interface DraftEntry {
  status: AttendanceStatus;
  note: string;
}

export function RollCallView({
  cell,
  members,
  meetings,
  records,
  selectedMeetingId,
  onSelectMeeting,
  onSaveAttendance,
  onGoToCalendar,
  onGoToMembers,
}: RollCallViewProps) {
  const today = getTodayIso();
  const currentMembers = useMemo(
    () =>
      members
        .filter((m) => m.active)
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR')),
    [members]
  );

  const availableMeetings = useMemo(
    () =>
      meetings
        .filter((m) => m.status !== 'cancelled')
        .sort((a, b) => a.meeting_date.localeCompare(b.meeting_date)),
    [meetings]
  );

  const activeMeeting = useMemo(() => {
    if (availableMeetings.length === 0) return null;
    if (selectedMeetingId) {
      const found = availableMeetings.find((m) => m.id === selectedMeetingId);
      if (found) return found;
    }
    const exactToday = availableMeetings.find((m) => m.meeting_date === today);
    if (exactToday) return exactToday;
    const pastOrToday = availableMeetings.filter((m) => m.meeting_date <= today);
    if (pastOrToday.length > 0) return pastOrToday[pastOrToday.length - 1];
    return availableMeetings[0];
  }, [availableMeetings, selectedMeetingId, today]);

  // Na chamada de uma data, so aparece quem ja era membro naquela data
  const activeMembers = useMemo(
    () =>
      activeMeeting
        ? currentMembers.filter((m) => isMemberExpectedAt(m, activeMeeting.meeting_date))
        : currentMembers,
    [currentMembers, activeMeeting]
  );

  const [draft, setDraft] = useState<Record<string, DraftEntry>>({});
  const [topic, setTopic] = useState('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | AttendanceStatus>('all');
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeMeeting) return;
    const nextDraft: Record<string, DraftEntry> = {};
    const meetingRecords = records.filter((r) => r.meeting_id === activeMeeting.id);
    const byMember = new Map(meetingRecords.map((r) => [r.member_id, r]));

    for (const member of activeMembers) {
      const existing = byMember.get(member.id);
      nextDraft[member.id] = {
        status: existing?.status ?? 'present',
        note: existing?.note ?? '',
      };
    }
    setDraft(nextDraft);
    setTopic(activeMeeting.topic ?? '');
    setDirty(false);
    setSavedBanner(false);
  }, [activeMeeting, records, activeMembers]);

  const currentIdx = activeMeeting
    ? availableMeetings.findIndex((m) => m.id === activeMeeting.id)
    : -1;

  function setMemberStatus(memberId: string, status: AttendanceStatus) {
    setDraft((prev) => ({
      ...prev,
      [memberId]: {
        status,
        note: prev[memberId]?.note ?? '',
      },
    }));
    setDirty(true);
    setSavedBanner(false);
  }

  function setMemberNote(memberId: string, note: string) {
    setDraft((prev) => ({
      ...prev,
      [memberId]: {
        status: prev[memberId]?.status ?? 'present',
        note,
      },
    }));
    setDirty(true);
    setSavedBanner(false);
  }

  function markAllPresent() {
    setDraft((prev) => {
      const next: Record<string, DraftEntry> = { ...prev };
      for (const m of activeMembers) {
        next[m.id] = { status: 'present', note: prev[m.id]?.note ?? '' };
      }
      return next;
    });
    setDirty(true);
    setSavedBanner(false);
  }

  async function handleSave() {
    if (!activeMeeting || activeMembers.length === 0) return;
    setSaving(true);
    setSaveError(null);
    try {
      const entries = activeMembers.map((m) => ({
        member_id: m.id,
        status: draft[m.id]?.status ?? 'present',
        note: draft[m.id]?.note?.trim() || null,
      }));
      await onSaveAttendance(activeMeeting.id, entries, topic.trim() || null);
      setDirty(false);
      setSavedBanner(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar a chamada.');
    } finally {
      setSaving(false);
    }
  }

  const counts = useMemo(() => {
    let present = 0;
    let justified = 0;
    let absent = 0;
    for (const m of activeMembers) {
      const status = draft[m.id]?.status ?? 'present';
      if (status === 'present') present += 1;
      else if (status === 'justified') justified += 1;
      else absent += 1;
    }
    return { present, justified, absent };
  }, [activeMembers, draft]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeMembers.filter((m) => {
      const matchesName = !q || m.full_name.toLowerCase().includes(q);
      if (!matchesName) return false;
      if (filterMode === 'all') return true;
      return (draft[m.id]?.status ?? 'present') === filterMode;
    });
  }, [activeMembers, draft, filterMode, search]);

  if (availableMeetings.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-[#E7DDCD] p-8 sm:p-12 text-center max-w-xl mx-auto mt-4">
        <Calendar className="w-11 h-11 text-[#C59B48] mx-auto mb-3" />
        <h2 className="text-2xl font-bold text-[#1E3A2F]">Nenhuma reunião configurada</h2>
        <p className="text-sm text-[#6C655A] mt-2">
          Antes de registrar a chamada da <strong>{cell.name}</strong>, configure o dia semanal de
          reunião na agenda.
        </p>
        <button
          type="button"
          onClick={onGoToCalendar}
          className="mt-5 px-5 py-3 rounded-xl bg-[#1E3A2F] text-white text-sm font-semibold cursor-pointer"
        >
          Configurar Dias de Reunião
        </button>
      </div>
    );
  }

  if (currentMembers.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-[#E7DDCD] p-8 sm:p-12 text-center max-w-xl mx-auto mt-4">
        <h2 className="text-2xl font-bold text-[#1E3A2F]">Célula sem membros cadastrados</h2>
        <p className="text-sm text-[#6C655A] mt-2">
          Adicione os membros da <strong>{cell.name}</strong> para começar a chamada semanal.
        </p>
        <button
          type="button"
          onClick={onGoToMembers}
          className="mt-5 px-5 py-3 rounded-xl bg-[#1E3A2F] text-white text-sm font-semibold cursor-pointer"
        >
          Cadastrar Membros
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-3xl border border-[#E7DDCD] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#F8F1E2] border border-[#E6D3A8] text-[11px] font-bold uppercase tracking-wider text-[#8A6116]">
                {cell.name}
              </span>
              {activeMeeting?.status === 'completed' ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[#E6F2EA] text-[11px] font-bold text-[#1F5E3B]">
                  Chamada Registrada
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-[#F3ECE1] text-[11px] font-semibold text-[#6C655A]">
                  Aguardando Chamada
                </span>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#1E3A2F] mt-1.5">
              Reunião — {activeMeeting ? formatDateLongBR(activeMeeting.meeting_date) : ''}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() => onSelectMeeting(availableMeetings[currentIdx - 1].id)}
              className="p-2.5 rounded-xl border border-[#E7DDCD] bg-[#FAF7F2] disabled:opacity-40 hover:border-[#C59B48] cursor-pointer"
              title="Reunião anterior"
            >
              <ChevronLeft className="w-4 h-4 text-[#1E3A2F]" />
            </button>

            <select
              value={activeMeeting?.id ?? ''}
              onChange={(e) => onSelectMeeting(e.target.value)}
              className="flex-1 sm:w-56 px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-sm font-semibold text-[#1E3A2F] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40 cursor-pointer"
            >
              {availableMeetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {formatDateBR(m.meeting_date)}{' '}
                  {m.meeting_date === today
                    ? '(Hoje)'
                    : m.status === 'completed'
                      ? '✓'
                      : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={currentIdx < 0 || currentIdx >= availableMeetings.length - 1}
              onClick={() => onSelectMeeting(availableMeetings[currentIdx + 1].id)}
              className="p-2.5 rounded-xl border border-[#E7DDCD] bg-[#FAF7F2] disabled:opacity-40 hover:border-[#C59B48] cursor-pointer"
              title="Próxima reunião"
            >
              <ChevronRight className="w-4 h-4 text-[#1E3A2F]" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center pt-1">
          <div className="lg:col-span-6">
            <input
              type="text"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                setDirty(true);
                setSavedBanner(false);
              }}
              placeholder="Palavra / tema compartilhado nesta reunião (opcional)..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-sm text-[#1E3A2F] placeholder:text-[#A59D90] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40"
            />
          </div>

          <div className="lg:col-span-6 flex flex-wrap items-center justify-between lg:justify-end gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <span className="px-2.5 py-1.5 rounded-xl bg-[#E6F2EA] text-[#1F5E3B]">
                {counts.present} Presentes
              </span>
              <span className="px-2.5 py-1.5 rounded-xl bg-[#FDF4DF] text-[#8A6116]">
                {counts.justified} Justif.
              </span>
              <span className="px-2.5 py-1.5 rounded-xl bg-[#FCEAE8] text-[#9B3A32]">
                {counts.absent} Faltas
              </span>
            </div>

            <button
              type="button"
              onClick={markAllPresent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] hover:border-[#C59B48] text-xs font-semibold text-[#1E3A2F] cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#1F5E3B]" />
              Todos Presentes
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer ${
                dirty
                  ? 'bg-[#1E3A2F] hover:bg-[#284D3F] text-white'
                  : 'bg-[#C59B48] hover:bg-[#B38B3C] text-white'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Salvando...' : dirty ? 'Salvar Chamada' : 'Atualizar'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#A08B63] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar membro na chamada..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-sm text-[#1E3A2F] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'all', label: `Todos (${activeMembers.length})` },
            { id: 'present', label: `Presentes (${counts.present})` },
            { id: 'absent', label: `Faltas (${counts.absent})` },
            { id: 'justified', label: `Justificadas (${counts.justified})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id as typeof filterMode)}
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                filterMode === f.id
                  ? 'bg-[#1E3A2F] text-white border-[#1E3A2F]'
                  : 'bg-white text-[#6C655A] border-[#E7DDCD]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {saveError && (
        <div className="rounded-2xl bg-[#FCEAE8] border border-[#F2C4BE] px-4 py-3 text-sm font-medium text-[#9B3A32]">
          {saveError} Suas marcações continuam na tela — tente salvar de novo.
        </div>
      )}

      {savedBanner && (
        <div className="rounded-2xl bg-[#E6F2EA] border border-[#C3E0CC] px-4 py-3 text-sm font-medium text-[#1F5E3B]">
          Chamada de{' '}
          <strong>{activeMeeting && formatDateBR(activeMeeting.meeting_date)}</strong> salva e
          termômetro da célula atualizado!
        </div>
      )}

      <div className="space-y-2.5">
        {filteredMembers.map((member, idx) => {
          const entry = draft[member.id] ?? { status: 'present' as AttendanceStatus, note: '' };
          const showNote = openNoteId === member.id || Boolean(entry.note);

          return (
            <div
              key={member.id}
              className="bg-white rounded-2xl border border-[#E7DDCD] px-4 py-3.5 shadow-xs transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-[#FAF7F2] border border-[#E7DDCD] text-[11px] font-bold text-[#8E8577] flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-bold text-[#1E3A2F] truncate">
                      {member.full_name}
                    </p>
                    {member.phone && (
                      <p className="text-xs text-[#8E8577]">{member.phone}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMemberStatus(member.id, 'present')}
                    className={`min-w-0 flex-1 sm:flex-none inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2.5 whitespace-nowrap rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      entry.status === 'present'
                        ? 'bg-[#2C6B47] text-white border-[#2C6B47] shadow-xs'
                        : 'bg-[#FAF7F2] text-[#5C554B] border-[#E7DDCD] hover:border-[#2C6B47]/50'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Presente
                  </button>

                  <button
                    type="button"
                    onClick={() => setMemberStatus(member.id, 'justified')}
                    className={`min-w-0 flex-1 sm:flex-none inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2.5 whitespace-nowrap rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      entry.status === 'justified'
                        ? 'bg-[#C59B48] text-white border-[#C59B48] shadow-xs'
                        : 'bg-[#FAF7F2] text-[#5C554B] border-[#E7DDCD] hover:border-[#C59B48]'
                    }`}
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    Justif.
                  </button>

                  <button
                    type="button"
                    onClick={() => setMemberStatus(member.id, 'absent')}
                    className={`min-w-0 flex-1 sm:flex-none inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-2.5 whitespace-nowrap rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      entry.status === 'absent'
                        ? 'bg-[#B94A40] text-white border-[#B94A40] shadow-xs'
                        : 'bg-[#FAF7F2] text-[#5C554B] border-[#E7DDCD] hover:border-[#B94A40]/50'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    Falta
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setOpenNoteId((cur) => (cur === member.id ? null : member.id))
                    }
                    title="Adicionar observação"
                    className={`shrink-0 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      showNote
                        ? 'bg-[#F8F1E2] border-[#E6D3A8] text-[#8A6116]'
                        : 'bg-white border-[#E7DDCD] text-[#8E8577] hover:text-[#1E3A2F]'
                    }`}
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {showNote && (
                <div className="mt-2.5 pl-0 sm:pl-10">
                  <input
                    type="text"
                    value={entry.note}
                    onChange={(e) => setMemberNote(member.id, e.target.value)}
                    placeholder="Motivo da ausência, pedido de oração ou anotação de cuidado..."
                    className="w-full px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-xs text-[#1E3A2F] placeholder:text-[#A59D90] focus:outline-none focus:border-[#C59B48]"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-bold shadow-md transition-all cursor-pointer ${
            dirty
              ? 'bg-[#1E3A2F] hover:bg-[#284D3F] text-white ring-4 ring-[#C59B48]/25'
              : 'bg-[#C59B48] hover:bg-[#B38B3C] text-white'
          }`}
        >
          <Save className="w-4 h-4" />
          {saving ? 'Salvando Chamada...' : dirty ? 'Salvar Chamada da Semana' : 'Atualizar Chamada'}
        </button>
      </div>
    </div>
  );
}
