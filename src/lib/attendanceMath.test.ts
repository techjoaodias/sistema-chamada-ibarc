import { describe, expect, it } from 'vitest';
import {
  computeCellSummary,
  computeMemberThermometer,
  generateMeetingDates,
  isMemberExpectedAt,
} from './attendanceMath';
import type { AttendanceRecord, CellMeeting, CellMember } from '../types/attendance';

function member(id: string, joined_at: string): CellMember {
  return { id, cell_id: 'c', full_name: id, phone: null, email: null, notes: null, active: true, joined_at, created_at: '' };
}
function meeting(id: string, date: string, status: CellMeeting['status'] = 'completed'): CellMeeting {
  return { id, cell_id: 'c', meeting_date: date, topic: null, status, created_at: '' };
}
function rec(meeting_id: string, member_id: string, status: AttendanceRecord['status']): AttendanceRecord {
  return { id: `${meeting_id}-${member_id}`, meeting_id, member_id, status, note: null, updated_at: '' };
}

const meetings = [
  meeting('m1', '2026-11-05'),
  meeting('m2', '2026-11-12'),
  meeting('m3', '2026-11-19'),
  meeting('m4', '2026-11-26'),
  meeting('m5', '2026-12-03', 'scheduled'),
];

describe('generateMeetingDates', () => {
  it('gera as quintas do periodo', () => {
    expect(generateMeetingDates('2026-11-01', '2026-11-30', [4])).toEqual([
      '2026-11-05',
      '2026-11-12',
      '2026-11-19',
      '2026-11-26',
    ]);
  });
});

describe('isMemberExpectedAt', () => {
  it('considera a data de entrada inclusive', () => {
    expect(isMemberExpectedAt({ joined_at: '2026-11-12' }, '2026-11-12')).toBe(true);
    expect(isMemberExpectedAt({ joined_at: '2026-11-12' }, '2026-11-05')).toBe(false);
  });
});

describe('computeMemberThermometer', () => {
  it('membro novo NAO leva falta por reunioes antes de entrar', () => {
    const novo = member('novo', '2026-11-19');
    const records = [rec('m3', 'novo', 'present'), rec('m4', 'novo', 'present')];
    const t = computeMemberThermometer(novo, meetings, records, 75);
    expect(t.completedMeetingsCount).toBe(2);
    expect(t.absentCount).toBe(0);
    expect(t.attendancePct).toBe(100);
    expect(t.careLevel).toBe('healthy');
  });

  it('justificada conta como presenca e falta seguida gera atencao/cuidado', () => {
    const antigo = member('a', '2026-01-01');
    const records = [
      rec('m1', 'a', 'present'),
      rec('m2', 'a', 'justified'),
      rec('m3', 'a', 'absent'),
      rec('m4', 'a', 'absent'),
    ];
    const t = computeMemberThermometer(antigo, meetings, records, 75);
    expect(t.effectivePresences).toBe(2);
    expect(t.attendancePct).toBe(50);
    expect(t.consecutiveAbsences).toBe(2);
    expect(t.careLevel).toBe('care_needed');
  });

  it('sem reunioes realizadas desde a entrada fica pendente', () => {
    const t = computeMemberThermometer(member('x', '2026-12-01'), meetings, [], 75);
    expect(t.careLevel).toBe('pending');
  });
});

describe('computeCellSummary', () => {
  it('tendencia usa como base so quem ja era membro na data', () => {
    const members = [member('a', '2026-01-01'), member('novo', '2026-11-19')];
    const records = [rec('m1', 'a', 'present'), rec('m3', 'a', 'present'), rec('m3', 'novo', 'present')];
    const s = computeCellSummary(members, meetings, records, 75);
    const m1 = s.meetingTrends.find((p) => p.meeting.id === 'm1')!;
    expect(m1.attendancePct).toBe(100); // 1 de 1 (o novo ainda nao era membro)
    const m3 = s.meetingTrends.find((p) => p.meeting.id === 'm3')!;
    expect(m3.attendancePct).toBe(100); // 2 de 2
  });
});
