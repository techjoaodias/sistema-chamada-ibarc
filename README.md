# Sistema de Chamadas de Células

Aplicativo web responsivo (otimizado para **computadores** e **celulares**) em tons pastéis (**bege, branco, dourado e verde-musgo**) criado para igrejas que se reúnem semanalmente nas casas em células.

## Funcionalidades

- **Múltiplas Células:** Cadastre cada célula com líder, anfitrião/local, horário da reunião e percentual mínimo de presença (`x%`).
- **Agenda de Reuniões Semanais:** Configure os dias da semana e o período do ciclo para gerar automaticamente as datas, adicione encontros extras ou marque feriados/cancelamentos sem penalizar os membros.
- **Lista de Membros:** Cadastro individual ou importação em lote, busca rápida, controle de ativos/inativos, link direto para WhatsApp e histórico individual de presença.
- **Chamada Semanal Intuitiva:** Marcação em um toque (`Presente`, `Justificada` com abono, `Falta`), campo para tema/palavra compartilhada e anotações de cuidado.
- **Termômetro & Radar de Cuidado Pastoral:** A cada falta o percentual do membro é atualizado e o líder vê rapidamente quem está frequente, quem entrou em atenção e quem precisa de cuidado/visita pastoral (com contagem de faltas seguidas e exportação em CSV / impressão).
- **Supabase Auth + PostgreSQL:** Integrado ao Supabase com Row Level Security. Quando não configurado no `.env`, funciona automaticamente em **Modo Demonstração Local**.

## Como conectar ao seu Supabase

1. Acesse o painel do seu projeto no [Supabase](https://supabase.com/).
2. Vá em **SQL Editor** → **New Query**, cole o conteúdo de [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) e execute (**Run**).
3. Vá em **Project Settings** → **API** e copie a **Project URL** e a chave pública **anon / publishable**.
4. Crie um arquivo `.env` na raiz do projeto a partir de `.env.example`:

```bash
cp .env.example .env
```

Preencha:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
```

## Executando localmente

```bash
npm install
npm run dev
```

Para gerar o build de produção:

```bash
npm run build
```

## Subindo para o GitHub

```bash
git remote add origin https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git
git push -u origin main
```
