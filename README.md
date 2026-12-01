# Sistema de Chamadas de Células

Aplicativo web responsivo (otimizado para **computadores** e **celulares**) em tons pastéis (**bege, branco, dourado e verde-musgo**) criado para igrejas que se reúnem semanalmente nas casas em células.

## Funcionalidades

- **Múltiplas Células:** Cadastre cada célula com usuário responsável, anfitrião/local, horário da reunião e percentual mínimo de presença (`x%`).
- **Agenda de Reuniões Semanais:** Configure os dias da semana e o período do ciclo para gerar automaticamente as datas, adicione encontros extras ou marque feriados/cancelamentos sem penalizar os membros.
- **Lista de Membros:** Cadastro individual ou importação em lote, busca rápida, controle de ativos/inativos, data de entrada ("Membro desde"), link direto para WhatsApp e histórico individual de presença.
- **Chamada Semanal Intuitiva:** Marcação em um toque (`Presente`, `Justificada` com abono, `Falta`), campo para tema/palavra compartilhada e anotações de cuidado.
- **Termômetro & Radar de Cuidado Pastoral:** O percentual de cada membro considera só as reuniões a partir da data de entrada dele. O líder vê quem está frequente, quem entrou em atenção e quem precisa de cuidado/visita pastoral (com contagem de faltas seguidas e exportação em CSV / impressão).
- **Equipe & Acessos (hierarquia):** Super Admin › Coordenador › Supervisor › Líder. Cada pessoa só enxerga o próprio perímetro (ela + quem está abaixo dela) e as células desses líderes.
- **Supabase Auth + PostgreSQL:** Toda a proteção está nas políticas de Row Level Security do banco. Quando o Supabase não está configurado no `.env`, o app funciona em **Modo Demonstração Local**.

## Papéis e permissões

| Papel | Vê | Pode editar | Gerencia usuários |
|---|---|---|---|
| **Super Admin** | Tudo | Tudo; cria/exclui células e define o responsável de cada uma | Sim (aba **Equipe & Acessos**) |
| **Coordenador** | Seus supervisores, os líderes deles e as células desses líderes | Células, calendário, membros e chamadas do seu perímetro | Não (só consulta a equipe) |
| **Supervisor** | Seus líderes e as células deles | Células, calendário, membros e chamadas do seu perímetro | Não (só consulta a equipe) |
| **Líder** | A(s) própria(s) célula(s) | Sua célula, calendário, membros e chamadas | Não |

- Todo usuário edita o próprio nome, telefone e senha em **Meu Perfil**. Papel, superior, e-mail e status só são alterados pelo Super Admin.
- O superior de alguém precisa ter um papel acima do dele (isso também impede ciclos na hierarquia).
- Não existe cadastro público: contas são criadas pelo Super Admin. Usuário criado direto no painel do Supabase nasce **inativo** até o Super Admin liberar.
- Uma célula sem usuário responsável só é visível para o Super Admin.

## Como conectar ao seu Supabase

1. Acesse o painel do seu projeto no [Supabase](https://supabase.com/).
2. **SQL Editor** → **New Query**: rode [`001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) e depois [`002_roles_hierarchy_rls.sql`](supabase/migrations/002_roles_hierarchy_rls.sql). Os dois podem ser executados de novo sem apagar dados.
3. **Authentication → Sign In / Providers**: desative **Allow new users to sign up**.
4. **Authentication → URL Configuration**: coloque a URL publicada do app em **Site URL** (usada no link de "Esqueci minha senha").
5. **Primeiro acesso (Super Admin):** em **Authentication → Users → Add user** crie o seu usuário (marque *Auto Confirm User*) e rode no SQL Editor:

   ```sql
   update public.profiles set role = 'super_admin', active = true, manager_id = null
   where email = 'seu-email@exemplo.com';
   ```

6. **Edge Function `admin-users`** (criar/excluir usuários, redefinir senha, trocar e-mail, ativar/desativar): em **Edge Functions → Deploy a new function → Via Editor**, use o nome `admin-users` e cole [`supabase/functions/admin-users/index.ts`](supabase/functions/admin-users/index.ts). Deixe **Verify JWT** desligado (a função valida o login por conta própria e só aceita super admin). Pela CLI: `supabase functions deploy admin-users --no-verify-jwt`. A chave `service_role` fica só no servidor da função, nunca no front-end.
7. **Project Settings → API**: copie a **Project URL** e a chave pública **anon / publishable** para um `.env` criado a partir de `.env.example`:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
```

Depois, no app, abra **Equipe & Acessos**, crie coordenadores, supervisores e líderes (com senha inicial) e, em **Configurar** de cada célula, escolha o usuário responsável.

## Publicação (GitHub Pages)

O workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) roda os testes, gera o build e publica em **https://techjoaodias.github.io/sistema-chamada-ibarc/** a cada push na `main`.

Configuração (uma vez só):

1. **Settings → Pages → Build and deployment → Source:** `GitHub Actions`.
2. **Settings → Secrets and variables → Actions → aba Variables:** crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (chave pública *anon/publishable*; nunca a `service_role`).
3. No Supabase, **Authentication → URL Configuration:** Site URL = `https://techjoaodias.github.io/sistema-chamada-ibarc/` e a mesma URL em **Redirect URLs**.

## Executando localmente

```bash
npm install
npm run dev
```

Testes e build de produção:

```bash
npm test
npm run build
```
