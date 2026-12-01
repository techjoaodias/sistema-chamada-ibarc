import { supabase, isSupabaseConfigured } from './supabase';
import { generateMeetingDates, toIsoDate } from './attendanceMath';
import type {
  AttendanceRecord,
  AttendanceStatus,
  CellGroup,
  CellMeeting,
  CellMember,
  MeetingStatus,
  UserProfile,
  UserRole,
} from '../types/attendance';

export interface CellDataBundle {
  members: CellMember[];
  meetings: CellMeeting[];
  records: AttendanceRecord[];
}

interface DemoDb {
  profiles: UserProfile[];
  cells: CellGroup[];
  members: CellMember[];
  meetings: CellMeeting[];
  records: AttendanceRecord[];
}

const DEMO_STORAGE_KEY = 'celulas_chamada_demo_db_v3';
export const DEMO_ADMIN_ID = 'demo-super-admin';

/** Traduz erros do Postgres/RLS para mensagens claras. */
function friendly(error: { message?: string; code?: string } | null | undefined): Error {
  const msg = error?.message ?? 'Erro inesperado.';
  if (error?.code === '42501' && /row-level security/i.test(msg)) {
    return new Error('Sem permissão para esta ação (fora do seu perímetro).');
  }
  return new Error(msg);
}

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Math.random().toString(36).slice(2, 11) + '-' + Date.now().toString(36);
}

function createInitialDemoDb(): DemoDb {
  const now = new Date();
  const baseThursday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Retrocede ~4 semanas para ter historico realista de reunioes semanais
  const daysSinceThu = (baseThursday.getDay() + 7 - 4) % 7;
  baseThursday.setDate(baseThursday.getDate() - daysSinceThu - 21);

  const startIso = toIsoDate(baseThursday);
  const endObj = new Date(
    baseThursday.getFullYear(),
    baseThursday.getMonth(),
    baseThursday.getDate() + 56
  );
  const endIso = toIsoDate(endObj);

  const cell1Id = uid();
  const cell2Id = uid();
  const nowIso = new Date().toISOString();
  const coordId = uid();
  const supId = uid();
  const leader1Id = uid();
  const leader2Id = uid();

  const profiles: UserProfile[] = [
    { id: DEMO_ADMIN_ID, email: 'admin@demo.local', full_name: 'Administrador (Demo)', phone: null, role: 'super_admin', manager_id: null, active: true, created_at: nowIso },
    { id: coordId, email: 'coordenacao@demo.local', full_name: 'Paulo Coordenador', phone: null, role: 'coordinator', manager_id: DEMO_ADMIN_ID, active: true, created_at: nowIso },
    { id: supId, email: 'supervisao@demo.local', full_name: 'Rita Supervisora', phone: null, role: 'supervisor', manager_id: coordId, active: true, created_at: nowIso },
    { id: leader1Id, email: 'lucas@demo.local', full_name: 'Lucas Almeida', phone: null, role: 'leader', manager_id: supId, active: true, created_at: nowIso },
    { id: leader2Id, email: 'ester@demo.local', full_name: 'Ester Nogueira', phone: null, role: 'leader', manager_id: supId, active: true, created_at: nowIso },
  ];

  const cells: CellGroup[] = [
    {
      id: cell1Id,
      name: 'Célula Betânia',
      leader_name: 'Lucas & Ana Almeida',
      leader_id: leader1Id,
      host_location: 'Casa do Irmão Marcos · Bairro Centro',
      description: 'Reunião semanal nas casas com comunhão, louvor e estudo da Palavra.',
      min_attendance_pct: 75,
      weekdays: [4],
      meeting_time: '20:00',
      start_date: startIso,
      end_date: endIso,
      created_at: new Date().toISOString(),
    },
    {
      id: cell2Id,
      name: 'Célula Graça & Paz',
      leader_name: 'Ester Nogueira',
      leader_id: leader2Id,
      host_location: 'Casa da Pra. Ester · Jardim Europa',
      description: 'Célula de jovens e famílias às quartas-feiras.',
      min_attendance_pct: 75,
      weekdays: [3],
      meeting_time: '19:30',
      start_date: startIso,
      end_date: endIso,
      created_at: new Date().toISOString(),
    },
  ];

  const c1Names = [
    'Ana Clara Ribeiro',
    'Bruno Henrique Costa',
    'Camila Oliveira Santos',
    'Daniel Ferreira Lima',
    'Eduarda Martins Souza',
    'Felipe Augusto Rocha',
    'Gabriela Mendes Alves',
    'Henrique Silva Moura',
  ];

  const c2Names = [
    'Isabela Cardoso',
    'João Pedro Teixeira',
    'Larissa Monteiro',
    'Matheus Vieira',
    'Natália Barros',
  ];

  const members: CellMember[] = [
    ...c1Names.map((name, i) => ({
      id: uid(),
      cell_id: cell1Id,
      full_name: name,
      phone: `(11) 99${String(100 + i * 7)}-${String(4100 + i * 13)}`,
      email: null,
      notes: null,
      active: true,
      joined_at: startIso,
      created_at: new Date().toISOString(),
    })),
    ...c2Names.map((name, i) => ({
      id: uid(),
      cell_id: cell2Id,
      full_name: name,
      phone: `(11) 98${String(200 + i * 9)}-${String(5200 + i * 11)}`,
      email: null,
      notes: null,
      active: true,
      joined_at: startIso,
      created_at: new Date().toISOString(),
    })),
  ];

  const todayIso = toIsoDate(now);
  const c1Dates = generateMeetingDates(startIso, endIso, [4]);
  const c2Dates = generateMeetingDates(startIso, endIso, [3]);

  const c1Topics = [
    'Encontro 1 — Comunhão e Boas-vindas',
    'Encontro 2 — O Poder da Oração em Família',
    'Encontro 3 — Servindo com Alegria',
    'Encontro 4 — Palavra Viva no Lar',
  ];

  const meetings: CellMeeting[] = [
    ...c1Dates.map((d, idx) => ({
      id: uid(),
      cell_id: cell1Id,
      meeting_date: d,
      topic: c1Topics[idx] ?? `Reunião Semanal #${idx + 1}`,
      status: (d < todayIso && idx < 4 ? 'completed' : 'scheduled') as MeetingStatus,
      created_at: new Date().toISOString(),
    })),
    ...c2Dates.map((d, idx) => ({
      id: uid(),
      cell_id: cell2Id,
      meeting_date: d,
      topic: `Estudo Semanal #${idx + 1}`,
      status: (d < todayIso && idx < 3 ? 'completed' : 'scheduled') as MeetingStatus,
      created_at: new Date().toISOString(),
    })),
  ];

  const records: AttendanceRecord[] = [];
  const c1Completed = meetings.filter((m) => m.cell_id === cell1Id && m.status === 'completed');
  const c1Members = members.filter((m) => m.cell_id === cell1Id);

  c1Completed.forEach((meet, mIdx) => {
    c1Members.forEach((member, stIdx) => {
      let status: AttendanceStatus = 'present';
      let note: string | null = null;
      // Camila faltou nas ultimas 3 -> precisa de cuidado pastoral
      if (stIdx === 2 && mIdx >= 1) {
        status = 'absent';
        if (mIdx === 3) note = 'Precisa de visita / contato na semana';
      } else if (stIdx === 5 && mIdx >= 2) {
        // Felipe faltou 2 seguidas -> precisa de cuidado
        status = 'absent';
      } else if (stIdx === 4 && mIdx === 2) {
        status = 'justified';
        note = 'Viagem a trabalho';
      } else if (stIdx === 7 && (mIdx === 0 || mIdx === 3)) {
        // Henrique teve 2 faltas (50%)
        status = 'absent';
      }
      records.push({
        id: uid(),
        meeting_id: meet.id,
        member_id: member.id,
        status,
        note,
        updated_at: new Date().toISOString(),
      });
    });
  });

  const c2Completed = meetings.filter((m) => m.cell_id === cell2Id && m.status === 'completed');
  const c2Members = members.filter((m) => m.cell_id === cell2Id);
  c2Completed.forEach((meet, mIdx) => {
    c2Members.forEach((member, stIdx) => {
      const status: AttendanceStatus =
        stIdx === 3 && mIdx > 0 ? 'absent' : stIdx === 1 && mIdx === 1 ? 'justified' : 'present';
      records.push({
        id: uid(),
        meeting_id: meet.id,
        member_id: member.id,
        status,
        note: status === 'justified' ? 'Plantão no hospital' : null,
        updated_at: new Date().toISOString(),
      });
    });
  });

  return { profiles, cells, members, meetings, records };
}

function readDemoDb(): DemoDb {
  const raw = localStorage.getItem(DEMO_STORAGE_KEY);
  if (!raw) {
    const initial = createInitialDemoDb();
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    const parsed = JSON.parse(raw) as DemoDb;
    if (!Array.isArray(parsed.profiles)) throw new Error('demo antigo');
    return parsed;
  } catch {
    const initial = createInitialDemoDb();
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
}

function writeDemoDb(db: DemoDb): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
}

export function resetDemoDatabase(): void {
  const initial = createInitialDemoDb();
  writeDemoDb(initial);
}

// ---------------------------------------------------------------------------
// API Unificada (Supabase em produção / Demo local antes de configurar .env)
// ---------------------------------------------------------------------------

export async function listCells(): Promise<CellGroup[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readDemoDb().cells.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  const { data, error } = await supabase
    .from('cells')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw friendly(error);
  return (data ?? []).map((row) => ({
    ...row,
    min_attendance_pct: Number(row.min_attendance_pct),
    weekdays: Array.isArray(row.weekdays) ? row.weekdays : [],
    leader_id: row.leader_id ?? null,
  }));
}

export type CellPayload = Omit<CellGroup, 'id' | 'created_at' | 'leader_id'> & {
  id?: string;
  /** Envie somente quando o usuario for super admin (so ele troca o lider). */
  leader_id?: string | null;
};

export async function upsertCell(payload: CellPayload): Promise<CellGroup> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    if (payload.id) {
      const idx = db.cells.findIndex((c) => c.id === payload.id);
      if (idx >= 0) {
        const updated: CellGroup = {
          ...db.cells[idx],
          ...payload,
          leader_id: payload.leader_id === undefined ? db.cells[idx].leader_id : payload.leader_id,
          id: payload.id,
        };
        db.cells[idx] = updated;
        writeDemoDb(db);
        return updated;
      }
    }
    const created: CellGroup = {
      ...payload,
      leader_id: payload.leader_id ?? null,
      id: uid(),
      created_at: new Date().toISOString(),
    };
    db.cells.push(created);
    writeDemoDb(db);
    return created;
  }

  if (payload.id) {
    const { data, error } = await supabase
      .from('cells')
      .update({
        ...(payload.leader_id !== undefined ? { leader_id: payload.leader_id } : {}),
        name: payload.name,
        leader_name: payload.leader_name,
        host_location: payload.host_location,
        description: payload.description,
        min_attendance_pct: payload.min_attendance_pct,
        weekdays: payload.weekdays,
        meeting_time: payload.meeting_time,
        start_date: payload.start_date,
        end_date: payload.end_date,
      })
      .eq('id', payload.id)
      .select()
      .single();
    if (error) throw friendly(error);
    return { ...data, min_attendance_pct: Number(data.min_attendance_pct) };
  }

  const { data, error } = await supabase
    .from('cells')
    .insert({
      leader_id: payload.leader_id ?? null,
      name: payload.name,
      leader_name: payload.leader_name,
      host_location: payload.host_location,
      description: payload.description,
      min_attendance_pct: payload.min_attendance_pct,
      weekdays: payload.weekdays,
      meeting_time: payload.meeting_time,
      start_date: payload.start_date,
      end_date: payload.end_date,
    })
    .select()
    .single();
  if (error) throw friendly(error);
  return { ...data, min_attendance_pct: Number(data.min_attendance_pct) };
}

export async function deleteCell(cellId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    const removedMeetingIds = new Set(
      db.meetings.filter((m) => m.cell_id === cellId).map((m) => m.id)
    );
    db.cells = db.cells.filter((c) => c.id !== cellId);
    db.members = db.members.filter((m) => m.cell_id !== cellId);
    db.meetings = db.meetings.filter((m) => m.cell_id !== cellId);
    db.records = db.records.filter((r) => !removedMeetingIds.has(r.meeting_id));
    writeDemoDb(db);
    return;
  }
  const { error } = await supabase.from('cells').delete().eq('id', cellId);
  if (error) throw friendly(error);
}

export async function loadCellBundle(cellId: string): Promise<CellDataBundle> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    const members = db.members
      .filter((m) => m.cell_id === cellId)
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'));
    const meetings = db.meetings
      .filter((m) => m.cell_id === cellId)
      .sort((a, b) => a.meeting_date.localeCompare(b.meeting_date));
    const meetingIds = new Set(meetings.map((m) => m.id));
    const records = db.records.filter((r) => meetingIds.has(r.meeting_id));
    return { members, meetings, records };
  }

  const [membersRes, meetingsRes] = await Promise.all([
    supabase
      .from('members')
      .select('*')
      .eq('cell_id', cellId)
      .order('full_name', { ascending: true }),
    supabase
      .from('cell_meetings')
      .select('*')
      .eq('cell_id', cellId)
      .order('meeting_date', { ascending: true }),
  ]);

  if (membersRes.error) throw friendly(membersRes.error);
  if (meetingsRes.error) throw friendly(meetingsRes.error);

  const meetings = meetingsRes.data ?? [];
  const records: AttendanceRecord[] = [];

  // Paginado: o Supabase devolve no maximo 1000 linhas por consulta.
  // O filtro pela celula e feito no servidor via join (evita URL gigante com .in()).
  const PAGE = 1000;
  if (meetings.length > 0) {
    for (let from = 0; ; from += PAGE) {
      const res = await supabase
        .from('attendance_records')
        .select('id, meeting_id, member_id, status, note, updated_at, cell_meetings!inner(cell_id)')
        .eq('cell_meetings.cell_id', cellId)
        .order('id', { ascending: true })
        .range(from, from + PAGE - 1);
      if (res.error) throw friendly(res.error);
      const rows = res.data ?? [];
      for (const row of rows) {
        records.push({
          id: row.id,
          meeting_id: row.meeting_id,
          member_id: row.member_id,
          status: row.status,
          note: row.note,
          updated_at: row.updated_at,
        });
      }
      if (rows.length < PAGE) break;
    }
  }

  return {
    members: membersRes.data ?? [],
    meetings,
    records,
  };
}

export async function addMembersBulk(
  cellId: string,
  items: Array<{
    full_name: string;
    phone?: string | null;
    email?: string | null;
    notes?: string | null;
    joined_at?: string | null;
  }>
): Promise<CellMember[]> {
  const today = toIsoDate(new Date());
  const cleanItems = items
    .map((item) => ({
      cell_id: cellId,
      full_name: item.full_name.trim(),
      phone: item.phone?.trim() || null,
      email: item.email?.trim() || null,
      notes: item.notes?.trim() || null,
      active: true,
      joined_at: item.joined_at || today,
    }))
    .filter((i) => i.full_name.length > 0);

  if (cleanItems.length === 0) return [];

  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    const created: CellMember[] = cleanItems.map((item) => ({
      ...item,
      id: uid(),
      created_at: new Date().toISOString(),
    }));
    db.members.push(...created);
    writeDemoDb(db);
    return created;
  }

  const { data, error } = await supabase.from('members').insert(cleanItems).select();
  if (error) throw friendly(error);
  return data ?? [];
}

export async function updateMember(
  memberId: string,
  patch: Partial<Pick<CellMember, 'full_name' | 'phone' | 'email' | 'notes' | 'active' | 'joined_at'>>
): Promise<CellMember> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    const idx = db.members.findIndex((m) => m.id === memberId);
    if (idx < 0) throw new Error('Membro não encontrado.');
    db.members[idx] = { ...db.members[idx], ...patch };
    writeDemoDb(db);
    return db.members[idx];
  }
  const { data, error } = await supabase
    .from('members')
    .update(patch)
    .eq('id', memberId)
    .select()
    .single();
  if (error) throw friendly(error);
  return data;
}

export async function deleteMember(memberId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    db.members = db.members.filter((m) => m.id !== memberId);
    db.records = db.records.filter((r) => r.member_id !== memberId);
    writeDemoDb(db);
    return;
  }
  const { error } = await supabase.from('members').delete().eq('id', memberId);
  if (error) throw friendly(error);
}

export async function createMeetingsBatch(
  cellId: string,
  dates: string[]
): Promise<{ created: CellMeeting[]; skippedCount: number }> {
  const uniqueDates = Array.from(new Set(dates)).sort();
  if (uniqueDates.length === 0) return { created: [], skippedCount: 0 };

  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    const existingSet = new Set(
      db.meetings.filter((m) => m.cell_id === cellId).map((m) => m.meeting_date)
    );
    const toAdd = uniqueDates.filter((d) => !existingSet.has(d));
    const created: CellMeeting[] = toAdd.map((d) => ({
      id: uid(),
      cell_id: cellId,
      meeting_date: d,
      topic: null,
      status: 'scheduled',
      created_at: new Date().toISOString(),
    }));
    db.meetings.push(...created);
    writeDemoDb(db);
    return { created, skippedCount: uniqueDates.length - toAdd.length };
  }

  const { data: existingRows, error: fetchErr } = await supabase
    .from('cell_meetings')
    .select('meeting_date')
    .eq('cell_id', cellId);
  if (fetchErr) throw friendly(fetchErr);

  const existingSet = new Set((existingRows ?? []).map((r) => r.meeting_date));
  const toInsert = uniqueDates
    .filter((d) => !existingSet.has(d))
    .map((d) => ({
      cell_id: cellId,
      meeting_date: d,
      status: 'scheduled',
    }));

  if (toInsert.length === 0) {
    return { created: [], skippedCount: uniqueDates.length };
  }

  const { data, error } = await supabase.from('cell_meetings').insert(toInsert).select();
  if (error) throw friendly(error);
  return {
    created: data ?? [],
    skippedCount: uniqueDates.length - toInsert.length,
  };
}

export async function updateMeeting(
  meetingId: string,
  patch: Partial<Pick<CellMeeting, 'status' | 'topic' | 'meeting_date'>>
): Promise<CellMeeting> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    const idx = db.meetings.findIndex((m) => m.id === meetingId);
    if (idx < 0) throw new Error('Reunião não encontrada.');
    db.meetings[idx] = { ...db.meetings[idx], ...patch };
    writeDemoDb(db);
    return db.meetings[idx];
  }
  const { data, error } = await supabase
    .from('cell_meetings')
    .update(patch)
    .eq('id', meetingId)
    .select()
    .single();
  if (error) throw friendly(error);
  return data;
}

export async function deleteMeeting(meetingId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    db.meetings = db.meetings.filter((m) => m.id !== meetingId);
    db.records = db.records.filter((r) => r.meeting_id !== meetingId);
    writeDemoDb(db);
    return;
  }
  const { error } = await supabase.from('cell_meetings').delete().eq('id', meetingId);
  if (error) throw friendly(error);
}

export async function saveMeetingAttendance(
  meetingId: string,
  entries: Array<{ member_id: string; status: AttendanceStatus; note?: string | null }>,
  markMeetingCompleted = true
): Promise<AttendanceRecord[]> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    const nowIso = new Date().toISOString();
    const saved: AttendanceRecord[] = [];

    for (const entry of entries) {
      const existingIdx = db.records.findIndex(
        (r) => r.meeting_id === meetingId && r.member_id === entry.member_id
      );
      if (existingIdx >= 0) {
        db.records[existingIdx] = {
          ...db.records[existingIdx],
          status: entry.status,
          note: entry.note ?? null,
          updated_at: nowIso,
        };
        saved.push(db.records[existingIdx]);
      } else {
        const rec: AttendanceRecord = {
          id: uid(),
          meeting_id: meetingId,
          member_id: entry.member_id,
          status: entry.status,
          note: entry.note ?? null,
          updated_at: nowIso,
        };
        db.records.push(rec);
        saved.push(rec);
      }
    }

    if (markMeetingCompleted) {
      const mIdx = db.meetings.findIndex((m) => m.id === meetingId);
      if (mIdx >= 0 && db.meetings[mIdx].status === 'scheduled') {
        db.meetings[mIdx].status = 'completed';
      }
    }

    writeDemoDb(db);
    return saved;
  }

  const upsertPayload = entries.map((e) => ({
    meeting_id: meetingId,
    member_id: e.member_id,
    status: e.status,
    note: e.note ?? null,
  }));

  const { data, error } = await supabase
    .from('attendance_records')
    .upsert(upsertPayload, { onConflict: 'meeting_id,member_id' })
    .select();
  if (error) throw friendly(error);

  if (markMeetingCompleted) {
    const { error: meetErr } = await supabase
      .from('cell_meetings')
      .update({ status: 'completed' })
      .eq('id', meetingId)
      .eq('status', 'scheduled');
    if (meetErr) throw friendly(meetErr);
  }

  return data ?? [];
}

// ---------------------------------------------------------------------------
// Usuarios, papeis e hierarquia
// ---------------------------------------------------------------------------

export async function getMyProfile(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured || !supabase) {
    return readDemoDb().profiles.find((p) => p.id === DEMO_ADMIN_ID) ?? null;
  }
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw friendly(error);
  return data;
}

/** Perfis visiveis para o usuario (RLS: perimetro + superior direto; admin ve todos). */
export async function listProfiles(): Promise<UserProfile[]> {
  if (!isSupabaseConfigured || !supabase) {
    return [...readDemoDb().profiles].sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'));
  }
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('full_name', { ascending: true });
  if (error) throw friendly(error);
  return data ?? [];
}

/** Dados cadastrais. Papel/superior so passam para o super admin (garantido no banco). */
export async function updateProfile(
  profileId: string,
  patch: Partial<Pick<UserProfile, 'full_name' | 'phone' | 'role' | 'manager_id'>>
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    const idx = db.profiles.findIndex((p) => p.id === profileId);
    if (idx < 0) throw new Error('Usuário não encontrado.');
    db.profiles[idx] = { ...db.profiles[idx], ...patch };
    writeDemoDb(db);
    return;
  }
  const { error } = await supabase.from('profiles').update(patch).eq('id', profileId);
  if (error) throw friendly(error);
}

export async function changeMyPassword(newPassword: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw friendly(error);
}

export type AdminUserAction =
  | {
      action: 'create';
      email: string;
      password: string;
      full_name: string;
      role: UserRole;
      manager_id: string | null;
      phone?: string | null;
    }
  | { action: 'set_password'; user_id: string; password: string }
  | { action: 'set_email'; user_id: string; email: string }
  | { action: 'set_active'; user_id: string; active: boolean }
  | { action: 'delete'; user_id: string };

/** Chama a Edge Function admin-users (a service_role fica so no servidor). */
export async function adminUsers(payload: AdminUserAction): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const db = readDemoDb();
    if (payload.action === 'create') {
      db.profiles.push({
        id: uid(),
        email: payload.email,
        full_name: payload.full_name,
        phone: payload.phone ?? null,
        role: payload.role,
        manager_id: payload.manager_id,
        active: true,
        created_at: new Date().toISOString(),
      });
    } else if (payload.action === 'set_active') {
      const p = db.profiles.find((x) => x.id === payload.user_id);
      if (p) p.active = payload.active;
    } else if (payload.action === 'set_email') {
      const p = db.profiles.find((x) => x.id === payload.user_id);
      if (p) p.email = payload.email;
    } else if (payload.action === 'delete') {
      db.profiles = db.profiles.filter((x) => x.id !== payload.user_id);
      db.profiles.forEach((x) => {
        if (x.manager_id === payload.user_id) x.manager_id = null;
      });
      db.cells.forEach((c) => {
        if (c.leader_id === payload.user_id) c.leader_id = null;
      });
    }
    writeDemoDb(db);
    return;
  }

  const { error } = await supabase.functions.invoke('admin-users', { body: payload });
  if (error) {
    let message = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = await ctx.json();
        if (body?.error) message = body.error;
      } catch {
        /* resposta sem JSON */
      }
    }
    throw new Error(message);
  }
}
