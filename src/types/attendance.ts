export type AttendanceStatus = 'present' | 'absent' | 'justified';

export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';

export type UserRole = 'super_admin' | 'coordinator' | 'supervisor' | 'leader';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  coordinator: 'Coordenador(a)',
  supervisor: 'Supervisor(a)',
  leader: 'Líder',
};

export const ROLE_RANK: Record<UserRole, number> = {
  leader: 1,
  supervisor: 2,
  coordinator: 3,
  super_admin: 4,
};

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  manager_id: string | null;
  active: boolean;
  created_at: string;
}

export interface CellGroup {
  id: string;
  name: string;
  leader_name: string | null;
  leader_id: string | null; // perfil do líder responsável (define quem enxerga a célula)
  host_location: string | null;
  description: string | null;
  min_attendance_pct: number;
  weekdays: number[]; // 0 = Domingo ... 6 = Sabado
  meeting_time: string | null;
  start_date: string; // YYYY-MM-DD
  end_date: string | null;
  created_at: string;
}

export interface CellMember {
  id: string;
  cell_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  active: boolean;
  joined_at: string; // YYYY-MM-DD - reuniões antes desta data não contam
  created_at: string;
}

export interface CellMeeting {
  id: string;
  cell_id: string;
  meeting_date: string; // YYYY-MM-DD
  topic: string | null;
  status: MeetingStatus;
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  meeting_id: string;
  member_id: string;
  status: AttendanceStatus;
  note: string | null;
  updated_at: string;
}

/**
 * Termometro pastoral do membro:
 * - healthy: frequencia >= x% e sem alerta recente
 * - attention: proximo do limite ou ausente nas ultimas reunioes
 * - care_needed: abaixo de x% (faltoso - precisa de cuidado pastoral)
 * - pending: nenhuma reuniao realizada ainda
 */
export type CareLevel = 'healthy' | 'attention' | 'care_needed' | 'pending';

export interface MemberThermometer {
  member: CellMember;
  presentCount: number;
  justifiedCount: number;
  absentCount: number;
  effectivePresences: number;
  completedMeetingsCount: number;
  remainingMeetingsCount: number;
  attendancePct: number | null;
  absencePct: number | null;
  careLevel: CareLevel;
  consecutiveAbsences: number;
  lastPresentDate: string | null;
  isBelowThreshold: boolean;
}

export interface MeetingTrendPoint {
  meeting: CellMeeting;
  presentCount: number;
  justifiedCount: number;
  absentCount: number;
  totalMarked: number;
  attendancePct: number;
}

export interface CellSummary {
  activeMembersCount: number;
  inactiveMembersCount: number;
  completedMeetingsCount: number;
  scheduledMeetingsCount: number;
  cancelledMeetingsCount: number;
  averageAttendancePct: number | null;
  healthyCount: number;
  attentionCount: number;
  careNeededCount: number;
  pendingCount: number;
  regularRatePct: number | null; // % de membros >= x%
  careRatePct: number | null;    // % de membros < x% (precisam de cuidado)
  meetingTrends: MeetingTrendPoint[];
}
