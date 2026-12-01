import { useMemo, useState } from 'react';
import {
  Thermometer,
  HeartHandshake,
  Download,
  Printer,
  CheckCircle2,
  AlertCircle,
  CalendarCheck,
  SlidersHorizontal,
  MessageCircle,
  TrendingUp,
} from 'lucide-react';
import type {
  AttendanceRecord,
  CellGroup,
  CellMeeting,
  CellMember,
} from '../types/attendance';
import {
  computeCellSummary,
  computeMemberThermometer,
  formatDateBR,
  formatWhatsAppUrl,
} from '../lib/attendanceMath';

interface ThermometerViewProps {
  cell: CellGroup;
  members: CellMember[];
  meetings: CellMeeting[];
  records: AttendanceRecord[];
  onUpdateMinPct: (newMinPct: number) => Promise<void>;
}

export function ThermometerView({
  cell,
  members,
  meetings,
  records,
  onUpdateMinPct,
}: ThermometerViewProps) {
  const [simulatedPct, setSimulatedPct] = useState<number>(cell.min_attendance_pct);
  const [savingPct, setSavingPct] = useState(false);

  const summary = useMemo(
    () => computeCellSummary(members, meetings, records, simulatedPct),
    [members, meetings, records, simulatedPct]
  );

  const memberRows = useMemo(
    () =>
      members
        .filter((m) => m.active)
        .map((m) => computeMemberThermometer(m, meetings, records, simulatedPct))
        // Ordena primeiro por quem mais precisa de cuidado (menor percentual / mais faltas seguidas)
        .sort((a, b) => {
          const pctA = a.attendancePct ?? 101;
          const pctB = b.attendancePct ?? 101;
          if (pctA !== pctB) return pctA - pctB;
          return b.consecutiveAbsences - a.consecutiveAbsences;
        }),
    [members, meetings, records, simulatedPct]
  );

  const priorityCareList = useMemo(
    () =>
      memberRows.filter(
        (r) => r.careLevel === 'care_needed' || r.careLevel === 'attention'
      ),
    [memberRows]
  );

  async function handlePersistMinPct() {
    setSavingPct(true);
    try {
      await onUpdateMinPct(simulatedPct);
    } finally {
      setSavingPct(false);
    }
  }

  // Aspas + neutraliza formulas (=, +, -, @) ao abrir no Excel
  function csvText(value: string): string {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function handleExportCsv() {
    const header = [
      'Membro',
      'Presencas',
      'Justificadas',
      'Faltas',
      'Reunioes Realizadas',
      'Presenca (%)',
      'Ausencia (%)',
      `Termometro (Meta ${simulatedPct}%)`,
    ];

    const lines = memberRows.map((row) => [
      csvText(row.member.full_name),
      row.presentCount,
      row.justifiedCount,
      row.absentCount,
      row.completedMeetingsCount,
      row.attendancePct === null ? 'N/A' : row.attendancePct.toFixed(1).replace('.', ','),
      row.absencePct === null ? 'N/A' : row.absencePct.toFixed(1).replace('.', ','),
      row.careLevel === 'healthy'
        ? 'Frequente'
        : row.careLevel === 'attention'
          ? 'Atencao'
          : row.careLevel === 'care_needed'
            ? 'Precisa de Cuidado'
            : 'Aguardando',
    ]);

    const csvContent =
      '\uFEFF' + [header.join(';'), ...lines.map((l) => l.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `termometro-${cell.name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const pctChanged = simulatedPct !== cell.min_attendance_pct;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#1E3A2F]">
            Termômetro da Célula
          </h2>
          <p className="text-sm text-[#6C655A] mt-0.5">
            Acompanhe a frequência de <strong>{cell.name}</strong> e identifique rapidamente quem precisa de cuidado pastoral.
          </p>
        </div>

        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] hover:border-[#C59B48] text-xs sm:text-sm font-semibold text-[#1E3A2F] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#C59B48]" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#1E3A2F] hover:bg-[#284D3F] text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#E7C983]" />
            Imprimir
          </button>
        </div>
      </div>

      {/* KPIs do Termometro */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-3xl border border-[#E7DDCD] p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#8E8577] mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Presença Média</span>
            <TrendingUp className="w-4 h-4 text-[#C59B48]" />
          </div>
          <p className="text-3xl font-bold text-[#1E3A2F]">
            {summary.averageAttendancePct === null
              ? '—'
              : `${summary.averageAttendancePct.toFixed(0)}%`}
          </p>
          <p className="text-xs text-[#6C655A] mt-1">
            {summary.activeMembersCount} membro(s) ativo(s)
          </p>
        </div>

        <div className="bg-[#E6F2EA]/80 rounded-3xl border border-[#C3E0CC] p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#1F5E3B] mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Frequentes</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <p className="text-3xl font-bold text-[#1F5E3B]">
            {summary.regularRatePct === null
              ? '—'
              : `${summary.regularRatePct.toFixed(0)}%`}
          </p>
          <p className="text-xs text-[#2B6E48] mt-1">
            {summary.healthyCount + summary.attentionCount} dentro da meta (≥ {simulatedPct}%)
          </p>
        </div>

        <div className="bg-[#FCEAE8]/85 rounded-3xl border border-[#F2C4BE] p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#9B3A32] mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Precisam de Cuidado</span>
            <HeartHandshake className="w-4 h-4" />
          </div>
          <p className="text-3xl font-bold text-[#9B3A32]">
            {summary.careRatePct === null
              ? '—'
              : `${summary.careRatePct.toFixed(0)}%`}
          </p>
          <p className="text-xs text-[#9B3A32] mt-1">
            {summary.careNeededCount} abaixo de {simulatedPct}% · {summary.attentionCount} em atenção
          </p>
        </div>

        <div className="bg-[#F8F1E2]/85 rounded-3xl border border-[#E6D3A8] p-5 shadow-xs">
          <div className="flex items-center justify-between text-[#8A6116] mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Reuniões Feitas</span>
            <CalendarCheck className="w-4 h-4" />
          </div>
          <p className="text-3xl font-bold text-[#1E3A2F]">
            {summary.completedMeetingsCount}
            <span className="text-base font-medium text-[#8A6116]">
              /{summary.completedMeetingsCount + summary.scheduledMeetingsCount}
            </span>
          </p>
          <p className="text-xs text-[#6C5A34] mt-1">
            {summary.scheduledMeetingsCount} agendada(s) no ciclo
          </p>
        </div>
      </div>

      {/* Painel de Cuidado Pastoral - Faltosos / Atencao */}
      {priorityCareList.length > 0 && (
        <div className="bg-white rounded-3xl border border-[#E6D3A8] shadow-xs overflow-hidden">
          <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#FDF4DF] to-[#FCEAE8]/60 border-b border-[#E7DDCD] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white border border-[#E6D3A8] flex items-center justify-center text-[#9B3A32]">
                <HeartHandshake className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#1E3A2F]">
                  Radar de Cuidado Pastoral ({priorityCareList.length})
                </h3>
                <p className="text-xs text-[#6C5A34]">
                  Membros com queda de frequência ou faltas seguidas — ideal para ligar ou visitar nesta semana
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#EFE7D9]">
            {priorityCareList.map((item) => {
              const waUrl = formatWhatsAppUrl(
                item.member.phone,
                `Oi ${item.member.full_name.split(' ')[0]}, tudo bem? Sentimos sua falta na ${cell.name} e queríamos saber como você está!`
              );
              const isCritical = item.careLevel === 'care_needed';
              return (
                <div
                  key={item.member.id}
                  className="px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xs font-bold shrink-0 border ${
                        isCritical
                          ? 'bg-[#FCEAE8] border-[#F2C4BE] text-[#9B3A32]'
                          : 'bg-[#FDF4DF] border-[#E6D3A8] text-[#8A6116]'
                      }`}
                    >
                      {item.attendancePct !== null ? `${item.attendancePct.toFixed(0)}%` : '—'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1E3A2F] truncate">
                        {item.member.full_name}
                      </p>
                      <p className="text-xs text-[#6C655A]">
                        {item.absentCount} falta(s) em {item.completedMeetingsCount} reuniões
                        {item.consecutiveAbsences >= 2 && (
                          <strong className="text-[#9B3A32] ml-1.5">
                            · {item.consecutiveAbsences} seguidas
                          </strong>
                        )}
                        {item.lastPresentDate && (
                          <span className="ml-1.5">
                            · Última presença: {formatDateBR(item.lastPresentDate)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        isCritical
                          ? 'bg-[#FCEAE8] text-[#9B3A32]'
                          : 'bg-[#FDF4DF] text-[#8A6116]'
                      }`}
                    >
                      {isCritical ? 'Precisa de Cuidado' : 'Acompanhar'}
                    </span>
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E6F2EA] hover:bg-[#D4EAD9] text-[#1F5E3B] text-xs font-semibold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Ajuste de Sensibilidade do Termometro */}
      <div className="no-print bg-white rounded-3xl border border-[#E7DDCD] p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F8F1E2] border border-[#E6D3A8] flex items-center justify-center text-[#A77D2C] shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#1E3A2F]">
              Régua do Termômetro: <span className="text-[#A77D2C]">{simulatedPct}% de presença</span>
            </h3>
            <p className="text-xs text-[#6C655A]">
              Ajuste o percentual mínimo para calibrar quando um membro acende o alerta de cuidado.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-1 md:max-w-sm">
          <input
            type="range"
            min={30}
            max={100}
            step={5}
            value={simulatedPct}
            onChange={(e) => setSimulatedPct(Number(e.target.value))}
            className="flex-1 accent-[#C59B48] cursor-pointer"
          />
          {pctChanged && (
            <button
              type="button"
              disabled={savingPct}
              onClick={handlePersistMinPct}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-[#1E3A2F] text-white text-xs font-semibold cursor-pointer"
            >
              {savingPct ? 'Salvando...' : 'Salvar Régua'}
            </button>
          )}
        </div>
      </div>

      {/* Evolucao Semanal */}
      {summary.meetingTrends.length > 0 && (
        <div className="bg-white rounded-3xl border border-[#E7DDCD] p-5 sm:p-6 shadow-xs">
          <h3 className="text-base font-bold text-[#1E3A2F] mb-1">
            Frequência por Semana
          </h3>
          <p className="text-xs text-[#6C655A] mb-5">
            Percentual de participação da célula em cada reunião realizada
          </p>

          <div className="flex items-end gap-2 sm:gap-3 overflow-x-auto pb-2 min-h-[170px]">
            {summary.meetingTrends.map((point) => {
              const barPct = Math.round(point.attendancePct);
              const belowMin = barPct < simulatedPct;
              return (
                <div
                  key={point.meeting.id}
                  className="flex flex-col items-center min-w-[54px] flex-1"
                >
                  <span className="text-[11px] font-bold text-[#1E3A2F] mb-1">
                    {barPct}%
                  </span>
                  <div className="w-full max-w-[44px] h-28 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] flex items-end overflow-hidden p-1">
                    <div
                      className={`w-full rounded-lg transition-all ${
                        belowMin ? 'bg-[#D68B7E]' : 'bg-[#C59B48]'
                      }`}
                      style={{ height: `${Math.max(8, barPct)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-semibold text-[#6C655A] mt-1.5">
                    {formatDateBR(point.meeting.meeting_date).slice(0, 5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabela Termometro Individual */}
      <div className="bg-white rounded-3xl border border-[#E7DDCD] shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#EFE7D9] bg-[#FAF7F2]/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-[#C59B48]" />
            <h3 className="text-sm font-bold text-[#1E3A2F]">
              Termômetro Individual ({memberRows.length} membros)
            </h3>
          </div>
          <span className="text-xs text-[#6C655A]">Ordenado por prioridade de cuidado</span>
        </div>

        {memberRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6C655A]">
            Nenhum membro ativo cadastrado nesta célula.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE7D9] text-[11px] uppercase tracking-wider text-[#8E8577] bg-[#FAF7F2]/40">
                  <th className="py-3 px-5 font-semibold">Membro</th>
                  <th className="py-3 px-3 font-semibold text-center">Pres.</th>
                  <th className="py-3 px-3 font-semibold text-center">Just.</th>
                  <th className="py-3 px-3 font-semibold text-center">Faltas</th>
                  <th className="py-3 px-4 font-semibold">Termômetro</th>
                  <th className="py-3 px-5 font-semibold text-right">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7D9] text-sm">
                {memberRows.map((row) => (
                  <tr key={row.member.id} className="hover:bg-[#FAF7F2]/70">
                    <td className="py-3 px-5 font-semibold text-[#1E3A2F]">
                      <div>{row.member.full_name}</div>
                      {row.consecutiveAbsences >= 2 && (
                        <div className="text-[11px] text-[#9B3A32] font-medium">
                          {row.consecutiveAbsences} faltas seguidas
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center text-[#1F5E3B] font-semibold">
                      {row.presentCount}
                    </td>
                    <td className="py-3 px-3 text-center text-[#8A6116] font-semibold">
                      {row.justifiedCount}
                    </td>
                    <td className="py-3 px-3 text-center text-[#9B3A32] font-semibold">
                      {row.absentCount}
                    </td>
                    <td className="py-3 px-4 min-w-[150px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2.5 rounded-full bg-[#F3ECE1] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              row.careLevel === 'care_needed'
                                ? 'bg-[#C96B63]'
                                : row.careLevel === 'attention'
                                  ? 'bg-[#D4A74A]'
                                  : 'bg-[#3C7A57]'
                            }`}
                            style={{ width: `${Math.min(100, row.attendancePct ?? 0)}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-[#1E3A2F] w-11 text-right">
                          {row.attendancePct === null ? '—' : `${row.attendancePct.toFixed(0)}%`}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right">
                      {row.careLevel === 'healthy' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F2EA] text-[#1F5E3B] text-xs font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Frequente
                        </span>
                      ) : row.careLevel === 'attention' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FDF4DF] text-[#8A6116] text-xs font-bold">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Atenção
                        </span>
                      ) : row.careLevel === 'care_needed' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FCEAE8] text-[#9B3A32] text-xs font-bold">
                          <HeartHandshake className="w-3.5 h-3.5" />
                          Cuidado
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-[#F3ECE1] text-[#6C655A] text-xs font-semibold">
                          Aguardando
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
