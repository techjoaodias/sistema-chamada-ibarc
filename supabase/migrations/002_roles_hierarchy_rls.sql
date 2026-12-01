-- ============================================================================
-- Sistema de Chamadas de Células - 002: Papéis, Hierarquia e RLS por perímetro
-- ============================================================================
-- Rode DEPOIS do 001. Pode ser executado várias vezes sem apagar dados.
--
-- Modelo (parecido com OUs/grupos do AD):
--   super_admin  > coordinator > supervisor > leader
--   - Cada usuário tem um "superior" (manager_id) com papel ACIMA do seu.
--   - O perímetro de um usuário = ele mesmo + todos abaixo dele na árvore.
--   - Uma célula pertence a um líder (cells.leader_id). Quem tiver esse líder
--     no perímetro vê e edita a célula, os membros, as reuniões e as chamadas.
--   - Só o super_admin cria/exclui células, define o líder de uma célula e
--     altera papel, superior, status ou e-mail de qualquer usuário.
--   - Cada usuário edita o próprio nome e telefone (nunca as permissões).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Perfis de usuário
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  role text not null default 'leader'
    check (role in ('super_admin', 'coordinator', 'supervisor', 'leader')),
  manager_id uuid references public.profiles(id) on delete set null,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (manager_id is null or manager_id <> id)
);

create index if not exists idx_profiles_manager on public.profiles(manager_id);

-- Célula -> líder responsável (define quem enxerga a célula)
alter table public.cells
  add column if not exists leader_id uuid references public.profiles(id) on delete set null;
create index if not exists idx_cells_leader on public.cells(leader_id);

-- ---------------------------------------------------------------------------
-- 2. Data de entrada do membro (corrige falta retroativa no termômetro)
-- ---------------------------------------------------------------------------
alter table public.members add column if not exists joined_at date;

-- Preenche membros antigos: a data mais antiga entre o cadastro e a
-- primeira chamada registrada para ele (preserva históricos lançados depois).
update public.members m
set joined_at = least(
  m.created_at::date,
  coalesce(
    (select min(cm.meeting_date)
       from public.attendance_records ar
       join public.cell_meetings cm on cm.id = ar.meeting_id
      where ar.member_id = m.id),
    m.created_at::date
  )
)
where m.joined_at is null;

alter table public.members alter column joined_at set default current_date;
alter table public.members alter column joined_at set not null;

-- ---------------------------------------------------------------------------
-- 3. Funções auxiliares (SECURITY DEFINER: leem profiles sem cair em RLS)
-- ---------------------------------------------------------------------------
create or replace function public.role_rank(p_role text)
returns integer
language sql
immutable
as $$
  select case p_role
    when 'leader' then 1
    when 'supervisor' then 2
    when 'coordinator' then 3
    when 'super_admin' then 4
    else 0
  end;
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and active
  );
$$;

-- Perímetro: eu (se ativo) + todos os subordinados, em qualquer nível.
create or replace function public.scope_user_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  with recursive tree as (
    select p.id from public.profiles p
    where p.id = auth.uid() and p.active
    union
    select c.id from public.profiles c
    join tree t on c.manager_id = t.id
  )
  select id from tree;
$$;

create or replace function public.my_manager_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select manager_id from public.profiles where id = auth.uid() and active;
$$;

create or replace function public.can_access_cell(p_cell_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin()
    or exists (
      select 1 from public.cells c
      where c.id = p_cell_id
        and c.leader_id in (select public.scope_user_ids())
    );
$$;

revoke all on function public.is_super_admin() from public, anon;
revoke all on function public.scope_user_ids() from public, anon;
revoke all on function public.my_manager_id() from public, anon;
revoke all on function public.can_access_cell(uuid) from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;
grant execute on function public.scope_user_ids() to authenticated, service_role;
grant execute on function public.my_manager_id() to authenticated, service_role;
grant execute on function public.can_access_cell(uuid) to authenticated, service_role;

-- Leituras usadas pelos gatilhos (ignoram RLS de propósito)
create or replace function public.profile_role(p_id uuid)
returns text
language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = p_id; $$;

create or replace function public.max_subordinate_rank(p_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$ select coalesce(max(public.role_rank(role)), 0) from public.profiles where manager_id = p_id; $$;

create or replace function public.other_active_super_admins(p_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$ select count(*)::int from public.profiles where role = 'super_admin' and active and id <> p_id; $$;

-- Requisição vinda do app (usuário logado)? Fora disso = SQL Editor,
-- service_role ou Edge Function, que podem tudo.
create or replace function public.is_app_request()
returns boolean
language sql
stable
as $$
  select current_user in ('authenticated', 'anon');
$$;

-- ---------------------------------------------------------------------------
-- 4. Proteções em profiles (ninguém mexe nas próprias permissões)
--    Os gatilhos de proteção rodam como o chamador (sem SECURITY DEFINER)
--    para que current_user diga se a mudança veio do app ou do backend.
-- ---------------------------------------------------------------------------
create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_manager_role text;
begin
  if tg_op = 'UPDATE' and public.is_app_request() and not public.is_super_admin() then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.role is distinct from old.role
       or new.manager_id is distinct from old.manager_id
       or new.active is distinct from old.active then
      raise exception 'Somente o administrador pode alterar e-mail, papel, superior ou status.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' and public.is_app_request() and not public.is_super_admin() then
    raise exception 'Somente o administrador cria usuários.' using errcode = '42501';
  end if;

  -- Superior precisa ter papel acima (isso também impede ciclos na árvore)
  if new.manager_id is not null then
    v_manager_role := public.profile_role(new.manager_id);
    if v_manager_role is null then
      raise exception 'Superior informado não existe.';
    end if;
    if public.role_rank(v_manager_role) <= public.role_rank(new.role) then
      raise exception 'O superior precisa ter um papel acima de %.', new.role;
    end if;
  end if;

  if tg_op = 'UPDATE' then
    -- Rebaixar alguém que ainda tem subordinados de papel igual ou maior
    if public.role_rank(new.role) < public.role_rank(old.role)
       and public.max_subordinate_rank(new.id) >= public.role_rank(new.role) then
      raise exception 'Reatribua os subordinados antes de rebaixar este usuário.';
    end if;

    -- Nunca ficar sem super_admin ativo
    if old.role = 'super_admin' and old.active
       and (new.role <> 'super_admin' or not new.active)
       and public.other_active_super_admins(new.id) = 0 then
      raise exception 'É preciso manter pelo menos um super admin ativo.';
    end if;
  end if;

  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard
  before insert or update on public.profiles
  for each row execute function public.profiles_guard();

-- Novo usuário no Auth -> perfil INATIVO (o admin ativa e define o papel)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- E-mail alterado no Auth -> reflete no perfil
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Usuários que já existiam no Auth ganham perfil (inativo)
insert into public.profiles (id, email, full_name)
select u.id, coalesce(u.email, ''), split_part(coalesce(u.email, ''), '@', 1)
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Proteções em cells (só o admin troca o líder)
-- ---------------------------------------------------------------------------
create or replace function public.cells_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_app_request() and not public.is_super_admin()
     and new.leader_id is distinct from old.leader_id then
    raise exception 'Somente o administrador define o líder da célula.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_cells_guard on public.cells;
create trigger trg_cells_guard
  before update on public.cells
  for each row execute function public.cells_guard();

-- Chamada: membro e reunião precisam ser da mesma célula
create or replace function public.attendance_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.cell_meetings cm
    join public.members m on m.cell_id = cm.cell_id
    where cm.id = new.meeting_id and m.id = new.member_id
  ) then
    raise exception 'Membro e reunião pertencem a células diferentes.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_attendance_guard on public.attendance_records;
create trigger trg_attendance_guard
  before insert or update on public.attendance_records
  for each row execute function public.attendance_guard();

-- ---------------------------------------------------------------------------
-- 6. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

revoke all on public.profiles from anon;
grant select, insert, update, delete on public.profiles to authenticated;

-- Remove as políticas antigas (liberavam tudo para qualquer logado)
drop policy if exists "Lideres autenticados gerenciam celulas" on public.cells;
drop policy if exists "Lideres autenticados gerenciam membros" on public.members;
drop policy if exists "Lideres autenticados gerenciam reunioes" on public.cell_meetings;
drop policy if exists "Lideres autenticados gerenciam presencas" on public.attendance_records;

-- profiles
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (
    public.is_super_admin()
    or id in (select public.scope_user_ids())
    or id = public.my_manager_id()
  );

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles
  for update to authenticated
  using (public.is_super_admin() or (id = auth.uid() and active))
  with check (public.is_super_admin() or (id = auth.uid() and active));

drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert" on public.profiles
  for insert to authenticated
  with check (public.is_super_admin());

drop policy if exists "profiles_delete" on public.profiles;
create policy "profiles_delete" on public.profiles
  for delete to authenticated
  using (public.is_super_admin() and id <> auth.uid());

-- cells
drop policy if exists "cells_select" on public.cells;
create policy "cells_select" on public.cells
  for select to authenticated
  using (public.is_super_admin() or leader_id in (select public.scope_user_ids()));

drop policy if exists "cells_update" on public.cells;
create policy "cells_update" on public.cells
  for update to authenticated
  using (public.is_super_admin() or leader_id in (select public.scope_user_ids()))
  with check (public.is_super_admin() or leader_id in (select public.scope_user_ids()));

drop policy if exists "cells_insert" on public.cells;
create policy "cells_insert" on public.cells
  for insert to authenticated
  with check (public.is_super_admin());

drop policy if exists "cells_delete" on public.cells;
create policy "cells_delete" on public.cells
  for delete to authenticated
  using (public.is_super_admin());

-- members
drop policy if exists "members_all" on public.members;
create policy "members_all" on public.members
  for all to authenticated
  using (public.can_access_cell(cell_id))
  with check (public.can_access_cell(cell_id));

-- cell_meetings
drop policy if exists "meetings_all" on public.cell_meetings;
create policy "meetings_all" on public.cell_meetings
  for all to authenticated
  using (public.can_access_cell(cell_id))
  with check (public.can_access_cell(cell_id));

-- attendance_records
drop policy if exists "attendance_all" on public.attendance_records;
create policy "attendance_all" on public.attendance_records
  for all to authenticated
  using (
    exists (
      select 1 from public.cell_meetings cm
      where cm.id = meeting_id and public.can_access_cell(cm.cell_id)
    )
  )
  with check (
    exists (
      select 1 from public.cell_meetings cm
      where cm.id = meeting_id and public.can_access_cell(cm.cell_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 7. PRIMEIRO ACESSO: torne-se super admin (rode uma vez, com SEU e-mail)
-- ---------------------------------------------------------------------------
-- 1) Crie seu usuário em Authentication -> Users -> Add user (marque
--    "Auto Confirm User").
-- 2) Rode a linha abaixo trocando o e-mail:
--
-- update public.profiles set role = 'super_admin', active = true, manager_id = null
-- where email = 'seu-email@exemplo.com';
