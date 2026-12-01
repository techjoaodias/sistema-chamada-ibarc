-- ============================================================================
-- Sistema de Chamadas de Células - Schema Inicial (Supabase / PostgreSQL)
-- ============================================================================
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Limpa tabelas antigas caso existam de rascunho anterior
-- drop table if exists public.attendance_records cascade;

-- 1. Células da Igreja
create table if not exists public.cells (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  leader_name text,
  host_location text,
  description text,
  min_attendance_pct numeric(5, 2) not null default 75.00
    check (min_attendance_pct > 0 and min_attendance_pct <= 100),
  weekdays integer[] not null default '{3}', -- 0=Dom, 1=Seg, ..., 6=Sab
  meeting_time text default '20:00',
  start_date date not null default current_date,
  end_date date,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

-- 2. Membros da Célula
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  cell_id uuid not null references public.cells(id) on delete cascade,
  full_name text not null,
  phone text,
  email text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_members_cell_id on public.members(cell_id);

-- 3. Reuniões Semanais (Calendário de Encontros)
create table if not exists public.cell_meetings (
  id uuid primary key default gen_random_uuid(),
  cell_id uuid not null references public.cells(id) on delete cascade,
  meeting_date date not null,
  topic text,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (cell_id, meeting_date)
);

create index if not exists idx_cell_meetings_cell_date
  on public.cell_meetings(cell_id, meeting_date);

-- 4. Registros de Presença
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.cell_meetings(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  status text not null default 'present'
    check (status in ('present', 'absent', 'justified')),
  note text,
  recorded_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  unique (meeting_id, member_id)
);

create index if not exists idx_attendance_meeting on public.attendance_records(meeting_id);
create index if not exists idx_attendance_member on public.attendance_records(member_id);

-- Atualiza automaticamente updated_at em attendance_records
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_attendance_updated_at on public.attendance_records;
create trigger trg_attendance_updated_at
  before update on public.attendance_records
  for each row
  execute function public.set_updated_at();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
-- Líderes e supervisores autenticados via Supabase Auth podem gerenciar
-- células, membros, reuniões e chamadas.
-- ============================================================================

alter table public.cells enable row level security;
alter table public.members enable row level security;
alter table public.cell_meetings enable row level security;
alter table public.attendance_records enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.cells,
  public.members,
  public.cell_meetings,
  public.attendance_records
to authenticated;

drop policy if exists "Lideres autenticados gerenciam celulas" on public.cells;
create policy "Lideres autenticados gerenciam celulas"
  on public.cells
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Lideres autenticados gerenciam membros" on public.members;
create policy "Lideres autenticados gerenciam membros"
  on public.members
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Lideres autenticados gerenciam reunioes" on public.cell_meetings;
create policy "Lideres autenticados gerenciam reunioes"
  on public.cell_meetings
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Lideres autenticados gerenciam presencas" on public.attendance_records;
create policy "Lideres autenticados gerenciam presencas"
  on public.attendance_records
  for all
  to authenticated
  using (true)
  with check (true);
