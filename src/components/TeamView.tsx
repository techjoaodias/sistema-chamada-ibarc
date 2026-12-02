import { useMemo, useState, type FormEvent } from 'react';
import {
  Network,
  UserPlus,
  Search,
  Pencil,
  Power,
  Trash2,
  X,
  Home,
  ChevronRight,
} from 'lucide-react';
import {
  ROLE_LABELS,
  ROLE_RANK,
  type CellGroup,
  type UserProfile,
  type UserRole,
} from '../types/attendance';
import type { AdminUserAction } from '../lib/dataService';
import { isSupabaseConfigured } from '../lib/supabase';

interface TeamViewProps {
  me: UserProfile;
  profiles: UserProfile[];
  cells: CellGroup[];
  onUpdateProfile: (
    id: string,
    patch: Partial<Pick<UserProfile, 'full_name' | 'phone' | 'role' | 'manager_id'>>
  ) => Promise<void>;
  onAdminAction: (payload: AdminUserAction) => Promise<void>;
  onRefresh: () => Promise<void>;
}

const ROLES: UserRole[] = ['super_admin', 'coordinator', 'supervisor', 'leader'];

const ROLE_BADGE: Record<UserRole, string> = {
  super_admin: 'bg-[#1E3A2F] text-white border-[#1E3A2F]',
  coordinator: 'bg-[#F8F1E2] text-[#8A6116] border-[#E6D3A8]',
  supervisor: 'bg-[#E6F2EA] text-[#1F5E3B] border-[#C3E0CC]',
  leader: 'bg-white text-[#5C554B] border-[#E7DDCD]',
};

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-base sm:text-sm text-[#1E3A2F] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40';
const labelCls = 'block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1';

/**
 * Painel "Equipe": árvore Coordenador > Supervisor > Líder > Células.
 * Super admin gerencia tudo; coordenadores e supervisores só consultam o próprio perímetro.
 */
export function TeamView({ me, profiles, cells, onUpdateProfile, onAdminAction, onRefresh }: TeamViewProps) {
  const isAdmin = me.role === 'super_admin';
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<UserProfile | 'new' | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const childrenOf = useMemo(() => {
    const map = new Map<string | null, UserProfile[]>();
    for (const p of profiles) {
      // Superior fora do que eu enxergo -> vira raiz da minha árvore
      const parent =
        p.manager_id && byId.has(p.manager_id) && p.manager_id !== me.manager_id ? p.manager_id : null;
      const list = map.get(parent) ?? [];
      list.push(p);
      map.set(parent, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          ROLE_RANK[b.role] - ROLE_RANK[a.role] ||
          (a.full_name || a.email).localeCompare(b.full_name || b.email, 'pt-BR')
      );
    }
    return map;
  }, [profiles, byId, me.manager_id]);

  // Meu superior direto aparece no perfil, não na árvore da equipe
  const roots = (childrenOf.get(null) ?? []).filter((p) => p.id !== me.manager_id);

  const cellsByLeader = useMemo(() => {
    const map = new Map<string, CellGroup[]>();
    for (const c of cells) {
      if (!c.leader_id) continue;
      const list = map.get(c.leader_id) ?? [];
      list.push(c);
      map.set(c.leader_id, list);
    }
    return map;
  }, [cells]);

  const orphanCells = cells.filter((c) => !c.leader_id || !byId.has(c.leader_id));

  const q = search.trim().toLowerCase();
  const flatMatches = q
    ? profiles.filter(
        (p) =>
          p.id !== me.manager_id &&
          (p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q))
      )
    : null;

  async function run(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setBusyId(null);
    }
  }

  function renderNode(p: UserProfile, depth: number) {
    const kids = childrenOf.get(p.id) ?? [];
    const ownCells = cellsByLeader.get(p.id) ?? [];
    return (
      <div key={p.id}>
        {renderRow(p, depth, ownCells)}
        {!q && kids.map((k) => renderNode(k, depth + 1))}
      </div>
    );
  }

  function renderRow(p: UserProfile, depth: number, ownCells: CellGroup[]) {
    const busy = busyId === p.id;
    const isMe = p.id === me.id;
    return (
      <div
        className={`flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 py-3 pr-3 border-b border-[#EFE7D9] last:border-b-0 ${
          p.active ? '' : 'opacity-55'
        }`}
        style={{ paddingLeft: `${12 + depth * 20}px` }}
      >
        <div className="flex items-start gap-2 min-w-0 flex-1">
          {depth > 0 && <ChevronRight className="w-3.5 h-3.5 mt-1 text-[#C9B994] shrink-0" />}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-semibold text-[#1E3A2F] truncate">
                {p.full_name || p.email}
                {isMe && <span className="text-[#A77D2C]"> (você)</span>}
              </span>
              <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${ROLE_BADGE[p.role]}`}>
                {ROLE_LABELS[p.role]}
              </span>
              {!p.active && (
                <span className="px-2 py-0.5 rounded-md border border-[#F2C4BE] bg-[#FCEAE8] text-[10px] font-bold uppercase text-[#9B3A32]">
                  Inativo
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#6C655A] truncate">{p.email}</p>
            {ownCells.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {ownCells.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E7DDCD] text-[10px] font-semibold text-[#5C554B]">
                    <Home className="w-3 h-3 text-[#A08B63]" />
                    {c.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-1 shrink-0 pl-5 sm:pl-0">
            <button
              type="button"
              title="Editar"
              disabled={busy}
              onClick={() => setEditing(p)}
              className="p-2 rounded-lg text-[#6C655A] hover:bg-[#F3ECE1] cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
            </button>
            {!isMe && (
              <button
                type="button"
                title={p.active ? 'Desativar acesso' : 'Reativar acesso'}
                disabled={busy}
                onClick={() => run(p.id, () => onAdminAction({ action: 'set_active', user_id: p.id, active: !p.active }))}
                className={`p-2 rounded-lg hover:bg-[#F3ECE1] cursor-pointer ${p.active ? 'text-[#1F5E3B]' : 'text-[#9B3A32]'}`}
              >
                <Power className="w-4 h-4" />
              </button>
            )}
            {!isMe &&
              (confirmDeleteId === p.id ? (
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(p.id, async () => {
                        await onAdminAction({ action: 'delete', user_id: p.id });
                        setConfirmDeleteId(null);
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#9B3A32] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Excluir
                  </button>
                  <button type="button" onClick={() => setConfirmDeleteId(null)} className="px-2 py-1.5 rounded-lg text-[11px] text-[#6C655A] cursor-pointer">
                    Não
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  title="Excluir usuário"
                  disabled={busy}
                  onClick={() => setConfirmDeleteId(p.id)}
                  className="p-2 rounded-lg text-[#9B3A32] hover:bg-[#FCEAE8] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ))}
          </div>
        )}
      </div>
    );
  }

  const counts = ROLES.map((r) => ({ role: r, n: profiles.filter((p) => p.role === r && p.active && p.id !== me.manager_id).length }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-bold text-[#1E3A2F] flex items-center gap-2">
            <Network className="w-7 h-7 text-[#C59B48]" />
            Equipe
          </h2>
          <p className="text-sm text-[#6C655A] mt-1">
            {isAdmin
              ? 'Gerencie usuários, papéis e quem responde a quem. Cada um só enxerga o próprio perímetro.'
              : 'Pessoas e células sob a sua responsabilidade.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A2F] hover:bg-[#284D3F] text-white text-sm font-semibold cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#E7C983]" />
            Novo usuário
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {counts.map(({ role, n }) => (
          <div key={role} className="bg-white rounded-2xl border border-[#E7DDCD] px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8577]">{ROLE_LABELS[role]}</p>
            <p className="text-2xl font-bold text-[#1E3A2F]">{n}</p>
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-2xl bg-[#FCEAE8] border border-[#F2C4BE] px-4 py-3 text-sm text-[#9B3A32]">{error}</div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-[#A08B63] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome ou e-mail"
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-base sm:text-sm text-[#1E3A2F]"
        />
      </div>

      <div className="bg-white rounded-3xl border border-[#E7DDCD] overflow-hidden">
        {flatMatches
          ? flatMatches.length > 0
            ? flatMatches.map((p) => renderRow(p, 0, cellsByLeader.get(p.id) ?? []))
            : <p className="p-6 text-sm text-center text-[#6C655A]">Ninguém encontrado.</p>
          : roots.map((p) => renderNode(p, 0))}
      </div>

      {isAdmin && orphanCells.length > 0 && (
        <div className="rounded-2xl bg-[#F8F1E2] border border-[#E6D3A8] px-4 py-3 text-xs text-[#6C5A34]">
          <strong>Células sem responsável</strong> (só o administrador enxerga):{' '}
          {orphanCells.map((c) => c.name).join(', ')}. Abra cada uma em “Configurar” e escolha o usuário responsável.
        </div>
      )}

      {editing && (
        <UserFormModal
          user={editing === 'new' ? null : editing}
          me={me}
          profiles={profiles}
          onClose={() => setEditing(null)}
          onSubmit={async (data) => {
            if (editing === 'new') {
              await onAdminAction({ action: 'create', ...data, password: data.password ?? '' });
            } else {
              await onUpdateProfile(editing.id, {
                full_name: data.full_name,
                phone: data.phone,
                role: data.role,
                manager_id: data.manager_id,
              });
              if (data.email !== editing.email) {
                await onAdminAction({ action: 'set_email', user_id: editing.id, email: data.email });
              }
              if (data.password) {
                await onAdminAction({ action: 'set_password', user_id: editing.id, password: data.password });
              }
            }
            await onRefresh();
          }}
        />
      )}
    </div>
  );
}

interface UserFormData {
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  manager_id: string | null;
  password: string | null;
}

function UserFormModal({
  user,
  me,
  profiles,
  onClose,
  onSubmit,
}: {
  user: UserProfile | null;
  me: UserProfile;
  profiles: UserProfile[];
  onClose: () => void;
  onSubmit: (data: UserFormData) => Promise<void>;
}) {
  const [email, setEmail] = useState(user?.email ?? '');
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [role, setRole] = useState<UserRole>(user?.role ?? 'leader');
  const [managerId, setManagerId] = useState<string>(user?.manager_id ?? '');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Superior precisa ter papel acima (mesma regra do banco)
  const managerOptions = profiles.filter(
    (p) => p.id !== user?.id && p.active && ROLE_RANK[p.role] > ROLE_RANK[role]
  );
  const managerValid = !managerId || managerOptions.some((p) => p.id === managerId);
  const isSelf = user?.id === me.id;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!user && password.length < 8) {
      setError('Defina uma senha inicial com ao menos 8 caracteres.');
      return;
    }
    if (user && password && password.length < 8) {
      setError('A nova senha precisa ter ao menos 8 caracteres.');
      return;
    }
    if (!managerValid) {
      setError('O superior escolhido precisa ter um papel acima do papel do usuário.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        email: email.trim().toLowerCase(),
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        role,
        manager_id: role === 'super_admin' ? null : managerId || null,
        password: password || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar usuário.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E3A2F]/35 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-[#FAF7F2] border border-[#E7DDCD] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] overscroll-contain pb-[env(safe-area-inset-bottom)] sm:pb-0 overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-[#E7DDCD]">
          <h2 className="text-xl font-bold text-[#1E3A2F]">{user ? 'Editar usuário' : 'Novo usuário'}</h2>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-[#6C655A] hover:bg-[#F3ECE1] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Nome *</label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>E-mail (login) *</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Telefone</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Papel *</label>
              <select
                value={role}
                disabled={isSelf}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className={`${inputCls} cursor-pointer`}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Superior</label>
              <select
                value={role === 'super_admin' ? '' : managerId}
                disabled={role === 'super_admin'}
                onChange={(e) => setManagerId(e.target.value)}
                className={`${inputCls} cursor-pointer`}
              >
                <option value="">— Nenhum —</option>
                {managerOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name || p.email} · {ROLE_LABELS[p.role]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>{user ? 'Redefinir senha (opcional)' : 'Senha inicial *'}</label>
              <input
                type="text"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className={inputCls}
              />
              <p className="text-[11px] text-[#6C655A] mt-1">
                Passe a senha para a pessoa; ela pode trocá-la em “Meu Perfil”.
              </p>
            </div>
          </div>

          {isSelf && <p className="text-[11px] text-[#6C655A]">Você não pode alterar o seu próprio papel.</p>}
          {!isSupabaseConfigured && (
            <p className="text-[11px] text-[#8A6116]">Modo demonstração: senhas e e-mails não são aplicados de verdade.</p>
          )}

          {error && (
            <div className="rounded-xl bg-[#FCEAE8] border border-[#F2C4BE] px-3.5 py-2.5 text-xs font-medium text-[#9B3A32]">{error}</div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl border border-[#E7DDCD] bg-white text-sm font-semibold text-[#6C655A] cursor-pointer">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#1E3A2F] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
              {saving ? 'Salvando...' : user ? 'Salvar' : 'Criar usuário'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
