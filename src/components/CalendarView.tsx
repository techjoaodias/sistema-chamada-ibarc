import { useState, type FormEvent } from 'react';
import {
  CalendarPlus,
  CalendarDays,
  CheckCircle2,
  Ban,
  Trash2,
  Sparkles,
  Clock,
} from 'lucide-react';
import type { CellGroup, CellMeeting, MeetingStatus } from '../types/attendance';
import {
  WEEKDAY_LABELS_SHORT,
  formatDateBR,
  formatDateLongBR,
  generateMeetingDates,
  getTodayIso,
  toIsoDate,
} from '../lib/attendanceMath';

interface CalendarViewProps {
  cell: CellGroup;
  meetings: CellMeeting[];
  onGenerateBatch: (dates: string[]) => Promise<{ created: CellMeeting[]; skippedCount: number }>;
  onUpdateMeeting: (
    meetingId: string,
    patch: Partial<Pick<CellMeeting, 'status' | 'topic' | 'meeting_date'>>
  ) => Promise<void>;
  onDeleteMeeting: (meetingId: string) => Promise<void>;
  onOpenRollCall: (meetingId: string) => void;
}

export function CalendarView({
  cell,
  meetings,
  onGenerateBatch,
  onUpdateMeeting,
  onDeleteMeeting,
  onOpenRollCall,
}: CalendarViewProps) {
  const today = getTodayIso();
  const [weekdays, setWeekdays] = useState<number[]>(
    cell.weekdays.length > 0 ? cell.weekdays : [4]
  );
  const [startDate, setStartDate] = useState(cell.start_date || today);
  const [endDate, setEndDate] = useState(
    cell.end_date ||
      toIsoDate(new Date(new Date().setMonth(new Date().getMonth() + 2)))
  );
  const [extraDate, setExtraDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [topicDraft, setTopicDraft] = useState('');

  const previewDates = generateMeetingDates(startDate, endDate, weekdays);
  const existingSet = new Set(meetings.map((m) => m.meeting_date));
  const newDatesCount = previewDates.filter((d) => !existingSet.has(d)).length;

  function toggleWeekday(dayIdx: number) {
    setWeekdays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort()
    );
  }

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (previewDates.length === 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onGenerateBatch(previewDates);
      setFeedback(
        res.created.length > 0
          ? `${res.created.length} nova(s) data(s) de reunião adicionada(s).`
          : 'Todas as datas desse período já estavam na agenda.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSingle(e: FormEvent) {
    e.preventDefault();
    if (!extraDate) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onGenerateBatch([extraDate]);
      setFeedback(
        res.created.length > 0
          ? `Reunião extra em ${formatDateBR(extraDate)} adicionada.`
          : `A data ${formatDateBR(extraDate)} já existe na agenda.`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusToggle(meeting: CellMeeting, nextStatus: MeetingStatus) {
    setBusy(true);
    try {
      await onUpdateMeeting(meeting.id, { status: nextStatus });
    } finally {
      setBusy(false);
    }
  }

  async function saveTopic(meetingId: string) {
    setBusy(true);
    try {
      await onUpdateMeeting(meetingId, { topic: topicDraft.trim() || null });
      setEditingTopicId(null);
    } finally {
      setBusy(false);
    }
  }

  const sortedMeetings = [...meetings].sort((a, b) =>
    a.meeting_date.localeCompare(b.meeting_date)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#1E3A2F]">
            Agenda de Reuniões
          </h2>
          <p className="text-sm text-[#6C655A] mt-0.5">
            Configure os dias da semana da célula <strong>{cell.name}</strong>, inclua encontros extras ou cancele feriados.
          </p>
        </div>
        {cell.meeting_time && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8F1E2] border border-[#E6D3A8] text-xs font-semibold text-[#8A6116] self-start sm:self-auto">
            <Clock className="w-3.5 h-3.5" />
            Horário: {cell.meeting_time}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form
          onSubmit={handleGenerate}
          className="xl:col-span-7 bg-white rounded-3xl border border-[#E7DDCD] p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F8F1E2] border border-[#E6D3A8] flex items-center justify-center text-[#A77D2C]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#1E3A2F]">
                Gerar Reuniões Semanais
              </h3>
              <p className="text-xs text-[#6C655A]">
                Escolha os dias da semana e o período desejado
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_LABELS_SHORT.map((label, idx) => {
              const active = weekdays.includes(idx);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleWeekday(idx)}
                  className={`py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1E3A2F] text-white border-[#1E3A2F]'
                      : 'bg-[#FAF7F2] text-[#6C655A] border-[#E7DDCD] hover:border-[#C59B48]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C655A] mb-1">
                Data Inicial
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-sm text-[#1E3A2F]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C655A] mb-1">
                Data Final
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-sm text-[#1E3A2F]"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#6C655A]">
              Encontradas <strong className="text-[#1E3A2F]">{previewDates.length}</strong> datas (
              <strong className="text-[#8A6116]">{newDatesCount} novas</strong>)
            </p>
            <button
              type="submit"
              disabled={busy || previewDates.length === 0}
              className="px-4 py-2.5 rounded-xl bg-[#1E3A2F] hover:bg-[#284D3F] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer"
            >
              Adicionar à Agenda
            </button>
          </div>
        </form>

        <form
          onSubmit={handleAddSingle}
          className="xl:col-span-5 bg-white rounded-3xl border border-[#E7DDCD] p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-4"
        >
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#E6F2EA] border border-[#C3E0CC] flex items-center justify-center text-[#1F5E3B]">
                <CalendarPlus className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#1E3A2F]">Encontro Extra</h3>
                <p className="text-xs text-[#6C655A]">
                  Confraternização, oração ou reunião fora do dia habitual
                </p>
              </div>
            </div>

            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C655A] mb-1">
              Escolha a Data
            </label>
            <input
              type="date"
              required
              value={extraDate}
              onChange={(e) => setExtraDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-sm text-[#1E3A2F]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl bg-[#F8F1E2] hover:bg-[#F0E2C2] border border-[#E6D3A8] text-[#8A6116] text-sm font-semibold transition-colors cursor-pointer"
          >
            + Incluir Data de Reunião
          </button>
        </form>
      </div>

      {feedback && (
        <div className="rounded-2xl bg-[#E6F2EA] border border-[#C3E0CC] px-4 py-3 text-sm font-medium text-[#1F5E3B]">
          {feedback}
        </div>
      )}

      <div className="bg-white rounded-3xl border border-[#E7DDCD] shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#EFE7D9] flex flex-wrap items-center justify-between gap-2 bg-[#FAF7F2]/60">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#C59B48]" />
            <h3 className="text-sm font-bold text-[#1E3A2F]">
              Reuniões Programadas ({sortedMeetings.length})
            </h3>
          </div>
          <p className="text-xs text-[#6C655A]">
            Reuniões marcadas como <strong>Cancelada</strong> não contam falta para ninguém.
          </p>
        </div>

        {sortedMeetings.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6C655A]">
            Nenhuma reunião cadastrada ainda. Use o gerador semanal acima para criar as datas.
          </div>
        ) : (
          <div className="divide-y divide-[#EFE7D9]">
            {sortedMeetings.map((meeting) => {
              const isToday = meeting.meeting_date === today;
              const isEditing = editingTopicId === meeting.id;

              return (
                <div
                  key={meeting.id}
                  className={`px-5 sm:px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    meeting.status === 'cancelled' ? 'bg-[#FAF7F2]/70 opacity-75' : ''
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div
                      className={`px-3 py-1.5 rounded-xl border text-center shrink-0 ${
                        isToday
                          ? 'bg-[#F8F1E2] border-[#C59B48] text-[#8A6116]'
                          : 'bg-[#FAF7F2] border-[#E7DDCD] text-[#1E3A2F]'
                      }`}
                    >
                      <p className="text-xs font-bold leading-tight">
                        {formatDateBR(meeting.meeting_date)}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-[#6C655A]">
                        {formatDateLongBR(meeting.meeting_date).split(',')[0]}
                      </p>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isToday && (
                          <span className="px-2 py-0.5 rounded-full bg-[#F8F1E2] border border-[#E6D3A8] text-[10px] font-bold uppercase text-[#8A6116]">
                            Hoje
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            meeting.status === 'completed'
                              ? 'bg-[#E6F2EA] text-[#1F5E3B]'
                              : meeting.status === 'cancelled'
                                ? 'bg-[#FCEAE8] text-[#9B3A32]'
                                : 'bg-[#F3ECE1] text-[#6C655A]'
                          }`}
                        >
                          {meeting.status === 'completed'
                            ? 'Realizada'
                            : meeting.status === 'cancelled'
                              ? 'Sem Reunião / Cancelada'
                              : 'Agendada'}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="flex items-center gap-2 mt-1.5">
                          <input
                            type="text"
                            value={topicDraft}
                            onChange={(e) => setTopicDraft(e.target.value)}
                            placeholder="Palavra ou tema da reunião..."
                            className="flex-1 px-2.5 py-1 rounded-lg bg-[#FAF7F2] border border-[#C59B48] text-xs text-[#1E3A2F] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => saveTopic(meeting.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#1E3A2F] text-white text-xs font-semibold cursor-pointer"
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTopicId(null)}
                            className="px-2 py-1 text-xs text-[#6C655A] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTopicId(meeting.id);
                            setTopicDraft(meeting.topic ?? '');
                          }}
                          className="mt-1 text-xs text-[#6C655A] hover:text-[#1E3A2F] text-left truncate block cursor-pointer"
                        >
                          {meeting.topic ? meeting.topic : '+ Adicionar palavra / tema da reunião'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {meeting.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => onOpenRollCall(meeting.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#1E3A2F] hover:bg-[#284D3F] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Fazer Chamada
                      </button>
                    )}

                    {meeting.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusToggle(meeting, 'completed')}
                        title="Marcar como realizada"
                        className="p-2 rounded-xl border border-[#E7DDCD] bg-white hover:bg-[#E6F2EA] text-[#1F5E3B] transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleStatusToggle(
                          meeting,
                          meeting.status === 'cancelled' ? 'scheduled' : 'cancelled'
                        )
                      }
                      title={
                        meeting.status === 'cancelled'
                          ? 'Reativar reunião'
                          : 'Cancelar reunião (Feriado / Sem encontro)'
                      }
                      className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                        meeting.status === 'cancelled'
                          ? 'border-[#E6D3A8] bg-[#F8F1E2] text-[#8A6116]'
                          : 'border-[#E7DDCD] bg-white hover:bg-[#FCEAE8] text-[#9B3A32]'
                      }`}
                    >
                      <Ban className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDeleteMeeting(meeting.id)}
                      title="Remover data"
                      className="p-2 rounded-xl border border-[#E7DDCD] bg-white hover:bg-[#FCEAE8] text-[#8E8577] hover:text-[#9B3A32] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
