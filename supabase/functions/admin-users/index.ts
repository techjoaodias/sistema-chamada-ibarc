// ============================================================================
// Edge Function: admin-users
// ----------------------------------------------------------------------------
// Operações de usuário que exigem a chave service_role (que NUNCA vai para o
// front-end). Só responde a quem estiver logado como super_admin ativo.
//
// Ações (POST JSON { action, ... }):
//   create        { email, password, full_name, role, manager_id?, phone? }
//   set_password  { user_id, password }
//   set_email     { user_id, email }
//   set_active    { user_id, active }   -> também bloqueia/desbloqueia o login
//   delete        { user_id }
//
// Deploy: Supabase Dashboard -> Edge Functions -> Deploy a new function ->
// "Via Editor", nome "admin-users", cole este arquivo. (Ou: supabase functions
// deploy admin-users). As variáveis SUPABASE_* já existem no ambiente.
// ============================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ROLES = ['super_admin', 'coordinator', 'supervisor', 'leader'];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function isEmail(v: unknown): v is string {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

function isPassword(v: unknown): v is string {
  return typeof v === 'string' && v.length >= 8;
}

function isUuid(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: 'Não autenticado.' }, 401);

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const callerId = userData.user.id;
  const { data: caller } = await admin
    .from('profiles')
    .select('role, active')
    .eq('id', callerId)
    .maybeSingle();
  if (!caller || caller.role !== 'super_admin' || !caller.active) {
    return json({ error: 'Apenas o super admin pode gerenciar usuários.' }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'JSON inválido.' }, 400);
  }

  try {
    switch (body.action) {
      case 'create': {
        const { email, password, full_name, role, manager_id, phone } = body;
        if (!isEmail(email)) return json({ error: 'E-mail inválido.' }, 400);
        if (!isPassword(password)) return json({ error: 'Senha deve ter ao menos 8 caracteres.' }, 400);
        if (typeof role !== 'string' || !ROLES.includes(role)) return json({ error: 'Papel inválido.' }, 400);
        if (manager_id != null && !isUuid(manager_id)) return json({ error: 'Superior inválido.' }, 400);

        const { data: created, error } = await admin.auth.admin.createUser({
          email: email.trim().toLowerCase(),
          password,
          email_confirm: true,
          user_metadata: { full_name: typeof full_name === 'string' ? full_name.trim() : '' },
        });
        if (error || !created.user) throw error ?? new Error('Falha ao criar usuário.');

        const { error: profErr } = await admin
          .from('profiles')
          .update({
            full_name: typeof full_name === 'string' ? full_name.trim() : '',
            phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
            role,
            manager_id: manager_id ?? null,
            active: true,
          })
          .eq('id', created.user.id);
        if (profErr) {
          // Desfaz para não deixar usuário "órfão" com papel errado
          await admin.auth.admin.deleteUser(created.user.id);
          throw profErr;
        }
        return json({ id: created.user.id });
      }

      case 'set_password': {
        const { user_id, password } = body;
        if (!isUuid(user_id)) return json({ error: 'Usuário inválido.' }, 400);
        if (!isPassword(password)) return json({ error: 'Senha deve ter ao menos 8 caracteres.' }, 400);
        const { error } = await admin.auth.admin.updateUserById(user_id, { password });
        if (error) throw error;
        return json({ ok: true });
      }

      case 'set_email': {
        const { user_id, email } = body;
        if (!isUuid(user_id)) return json({ error: 'Usuário inválido.' }, 400);
        if (!isEmail(email)) return json({ error: 'E-mail inválido.' }, 400);
        const { error } = await admin.auth.admin.updateUserById(user_id, {
          email: email.trim().toLowerCase(),
          email_confirm: true,
        });
        if (error) throw error;
        return json({ ok: true });
      }

      case 'set_active': {
        const { user_id, active } = body;
        if (!isUuid(user_id) || typeof active !== 'boolean') return json({ error: 'Dados inválidos.' }, 400);
        if (user_id === callerId && !active) return json({ error: 'Você não pode desativar a si mesmo.' }, 400);
        const { error: profErr } = await admin.from('profiles').update({ active }).eq('id', user_id);
        if (profErr) throw profErr;
        const { error } = await admin.auth.admin.updateUserById(user_id, {
          ban_duration: active ? 'none' : '876000h',
        });
        if (error) throw error;
        return json({ ok: true });
      }

      case 'delete': {
        const { user_id } = body;
        if (!isUuid(user_id)) return json({ error: 'Usuário inválido.' }, 400);
        if (user_id === callerId) return json({ error: 'Você não pode excluir a si mesmo.' }, 400);
        const { error } = await admin.auth.admin.deleteUser(user_id);
        if (error) throw error;
        return json({ ok: true });
      }

      default:
        return json({ error: 'Ação desconhecida.' }, 400);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : (err as { message?: string })?.message;
    return json({ error: message ?? 'Erro inesperado.' }, 400);
  }
});
