import type {
  AttendanceRecord,
  CareLevel,
  CellMeeting,
  CellMember,
  CellSummary,
  MeetingTrendPoint,
  MemberThermometer,
} from '../types/attendance';

export const WEEKDAY_LABELS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
export const WEEKDAY_LABELS_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

export function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIso(): string {
  return toIsoDate(new Date());
}

export function formatDateBR(isoDate: string): string {
  const date = parseLocalDate(isoDate);
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateLongBR(isoDate: string): string {
  const date = parseLocalDate(isoDate);
  return date.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatWhatsAppUrl(phone: string | null | undefined, message?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.startsWith('55') ? digits : `55${digits}`;
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${full}${text}`;
}

export function generateMeetingDates(
  startDate: string,
  endDate: string,
  weekdays: number[]
): string[] {
  if (!startDate || !endDate || weekdays.length === 0) return [];
  const start = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);
  if (start > end) return [];

  const weekdaySet = new Set(weekdays);
  const results: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());

  let guard = 0;
  while (cursor <= end && guard < 730) {
    if (weekdaySet.has(cursor.getDay())) {
      results.push(toIsoDate(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }

  return results;
}

/** O membro ja fazia parte da celula nesta data? */
export function isMemberExpectedAt(member: Pick<CellMember, 'joined_at'>, meetingDate: string): boolean {
  return !member.joined_at || meetingDate >= member.joined_at;
}

export function getEffectiveCompletedMeetings(
  meetings: CellMeeting[],
  records: AttendanceRecord[]
): CellMeeting[] {
  const meetingsWithRecords = new Set(records.map((r) => r.meeting_id));
  return meetings
    .filter(
      (m) => m.status !== 'cancelled' && (m.status === 'completed' || meetingsWithRecords.has(m.id))
    )
    .sort((a, b) => a.meeting_date.localeCompare(b.meeting_date));
}

export function computeMemberThermometer(
  member: CellMember,
  meetings: CellMeeting[],
  records: AttendanceRecord[],
  minAttendancePct: number
): MemberThermometer {
  const allCompleted = getEffectiveCompletedMeetings(meetings, records);
  const allCompletedIds = new Set(allCompleted.map((m) => m.id));
  // Reunioes anteriores a entrada do membro nao contam como falta
  const completedMeetings = allCompleted.filter((m) => isMemberExpectedAt(member, m.meeting_date));
  const completedIds = new Set(completedMeetings.map((m) => m.id));
  const remainingMeetingsCount = meetings.filter(
    (m) => m.status === 'scheduled' && !allCompletedIds.has(m.id)
  ).length;

  const memberRecordsByMeeting = new Map<string, AttendanceRecord>();
  for (const rec of records) {
    if (rec.member_id === member.id && completedIds.has(rec.meeting_id)) {
      memberRecordsByMeeting.set(rec.meeting_id, rec);
    }
  }

  let presentCount = 0;
  let justifiedCount = 0;
  let absentCount = 0;
  let lastPresentDate: string | null = null;

  for (const meeting of completedMeetings) {
    const rec = memberRecordsByMeeting.get(meeting.id);
    if (!rec || rec.status === 'absent') {
      absentCount += 1;
    } else if (rec.status === 'justified') {
      justifiedCount += 1;
    } else {
      presentCount += 1;
      lastPresentDate = meeting.meeting_date;
    }
  }

  // Calcula quantas reunioes consecutivas mais recentes o membro faltou
  let consecutiveAbsences = 0;
  for (let i = completedMeetings.length - 1; i >= 0; i -= 1) {
    const rec = memberRecordsByMeeting.get(completedMeetings[i].id);
    if (!rec || rec.status === 'absent') {
      consecutiveAbsences += 1;
    } else {
      break;
    }
  }

  // Falta justificada e abonada (conta como presenca no termometro)
  const effectivePresences = presentCount + justifiedCount;
  const completedMeetingsCount = completedMeetings.length;

  if (completedMeetingsCount === 0) {
    return {
      member,
      presentCount: 0,
      justifiedCount: 0,
      absentCount: 0,
      effectivePresences: 0,
      completedMeetingsCount: 0,
      remainingMeetingsCount,
      attendancePct: null,
      absencePct: null,
      careLevel: 'pending',
      consecutiveAbsences: 0,
      lastPresentDate: null,
      isBelowThreshold: false,
    };
  }

  const attendancePct = (effectivePresences / completedMeetingsCount) * 100;
  const absencePct = 100 - attendancePct;
  const isBelowThreshold = attendancePct < minAttendancePct;

  let careLevel: CareLevel = 'healthy';
  if (isBelowThreshold) {
    // Abaixo do percentual minimo -> precisa de cuidado pastoral
    careLevel = 'care_needed';
  } else if (consecutiveAbsences >= 2 || attendancePct < minAttendancePct + 10) {
    // Ainda dentro da meta, mas faltou 2+ seguidas ou esta perto do limite -> atencao
    careLevel = 'attention';
  }

  return {
    member,
    presentCount,
    justifiedCount,
    absentCount,
    effectivePresences,
    completedMeetingsCount,
    remainingMeetingsCount,
    attendancePct,
    absencePct,
    careLevel,
    consecutiveAbsences,
    lastPresentDate,
    isBelowThreshold,
  };
}

export function computeCellSummary(
  members: CellMember[],
  meetings: CellMeeting[],
  records: AttendanceRecord[],
  minAttendancePct: number
): CellSummary {
  const activeMembers = members.filter((m) => m.active);
  const inactiveMembersCount = members.length - activeMembers.length;

  const completedMeetings = getEffectiveCompletedMeetings(meetings, records);
  const completedIds = new Set(completedMeetings.map((m) => m.id));
  const scheduledMeetingsCount = meetings.filter(
    (m) => m.status === 'scheduled' && !completedIds.has(m.id)
  ).length;
  const cancelledMeetingsCount = meetings.filter((m) => m.status === 'cancelled').length;

  const thermoList = activeMembers.map((m) =>
    computeMemberThermometer(m, meetings, records, minAttendancePct)
  );

  const evaluated = thermoList.filter((t) => t.attendancePct !== null);
  const healthyCount = evaluated.filter((t) => t.careLevel === 'healthy').length;
  const attentionCount = evaluated.filter((t) => t.careLevel === 'attention').length;
  const careNeededCount = evaluated.filter((t) => t.careLevel === 'care_needed').length;
  const pendingCount = thermoList.length - evaluated.length;

  const regularCount = evaluated.filter((t) => !t.isBelowThreshold).length;
  const belowCount = evaluated.filter((t) => t.isBelowThreshold).length;

  const averageAttendancePct =
    evaluated.length > 0
      ? evaluated.reduce((acc, t) => acc + (t.attendancePct ?? 0), 0) / evaluated.length
      : null;

  const regularRatePct = evaluated.length > 0 ? (regularCount / evaluated.length) * 100 : null;
  const careRatePct = evaluated.length > 0 ? (belowCount / evaluated.length) * 100 : null;

  const meetingTrends: MeetingTrendPoint[] = completedMeetings.map((meeting) => {
    const expected = activeMembers.filter((m) => isMemberExpectedAt(m, meeting.meeting_date));
    const expectedIds = new Set(expected.map((m) => m.id));
    const meetRecords = records.filter(
      (r) => r.meeting_id === meeting.id && expectedIds.has(r.member_id)
    );
    const presentCount = meetRecords.filter((r) => r.status === 'present').length;
    const justifiedCount = meetRecords.filter((r) => r.status === 'justified').length;
    const absentCount = meetRecords.filter((r) => r.status === 'absent').length;
    const denominator = expected.length || meetRecords.length;
    const attendancePct =
      denominator > 0 ? ((presentCount + justifiedCount) / denominator) * 100 : 0;

    return {
      meeting,
      presentCount,
      justifiedCount,
      absentCount,
      totalMarked: meetRecords.length,
      attendancePct,
    };
  });

  return {
    activeMembersCount: activeMembers.length,
    inactiveMembersCount,
    completedMeetingsCount: completedMeetings.length,
    scheduledMeetingsCount,
    cancelledMeetingsCount,
    averageAttendancePct,
    healthyCount,
    attentionCount,
    careNeededCount,
    pendingCount,
    regularRatePct,
    careRatePct,
    meetingTrends,
  };
}
