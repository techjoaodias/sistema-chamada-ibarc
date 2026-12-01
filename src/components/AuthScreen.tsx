import { useState, type FormEvent } from 'react';
import { Lock, Mail, Sparkles, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface AuthScreenProps {
  onEnterDemo: () => void;
}

export function AuthScreen({ onEnterDemo }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setLoading(true);
    setError(null);
    setInfoMessage(null);

    try {
      if (mode === 'login') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpErr) throw signUpErr;
        if (!data.session) {
          setInfoMessage(
            'Cadastro criado! Verifique seu e-mail para confirmar a conta antes de entrar.'
          );
          setMode('login');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível autenticar.';
      setError(
        msg.includes('Invalid login credentials')
          ? 'E-mail ou senha incorretos.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden">
      <div
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[540px] h-[540px] rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, #EEDCB3 0%, transparent 70%)' }}
      />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white/95 backdrop-blur border border-[#E7DDCD] rounded-3xl shadow-[0_20px_50px_-24px_rgba(30,58,47,0.16)] p-7 sm:p-9">
          <div className="flex flex-col items-center text-center mb-7">
            <div className="w-24 h-24 rounded-2xl bg-[#FAF7F2] border border-[#E7DDCD] p-1.5 shadow-sm mb-4 flex items-center justify-center overflow-hidden">
              <img
                src="/logo.png"
                alt="Logo"
                className="w-full h-full object-contain rounded-xl"
              />
            </div>
            <h1 className="text-3xl font-bold text-[#1E3A2F] tracking-tight">
              Chamada de Células
            </h1>
            <p className="text-sm text-[#6C655A] mt-1.5 max-w-xs">
              Presença semanal nas casas e termômetro pastoral para acompanhar cada membro.
            </p>
          </div>

          {isSupabaseConfigured ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex rounded-xl bg-[#F3ECE1] p-1 border border-[#E7DDCD]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                    mode === 'login'
                      ? 'bg-white text-[#1E3A2F] shadow-xs'
                      : 'text-[#6C655A] hover:text-[#1E3A2F]'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${
                    mode === 'signup'
                      ? 'bg-white text-[#1E3A2F] shadow-xs'
                      : 'text-[#6C655A] hover:text-[#1E3A2F]'
                  }`}
                >
                  Criar Conta
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1.5">
                  E-mail do Líder / Supervisor
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#A08B63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="lider@igreja.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-sm text-[#1E3A2F] placeholder:text-[#A59D90] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40 focus:border-[#C59B48]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#A08B63] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7DDCD] text-sm text-[#1E3A2F] placeholder:text-[#A59D90] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40 focus:border-[#C59B48]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E8577] hover:text-[#1E3A2F]"
                    aria-label="Mostrar senha"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-[#FCEAE8] border border-[#F2C4BE] px-3.5 py-2.5 text-xs font-medium text-[#9B3A32]">
                  {error}
                </div>
              )}

              {infoMessage && (
                <div className="rounded-xl bg-[#E6F2EA] border border-[#C3E0CC] px-3.5 py-2.5 text-xs font-medium text-[#1F5E3B]">
                  {infoMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#1E3A2F] hover:bg-[#284D3F] disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? 'Processando...' : mode === 'login' ? 'Acessar Células' : 'Cadastrar Acesso'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#F8F1E2] border border-[#E6D3A8] p-4 text-left">
                <div className="flex items-center gap-2 text-[#8A6116] font-semibold text-sm mb-1">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  Modo Demonstração Disponível
                </div>
                <p className="text-xs text-[#6C5A34] leading-relaxed">
                  As variáveis <code className="px-1 py-0.5 rounded bg-white/70">VITE_SUPABASE_URL</code> e{' '}
                  <code className="px-1 py-0.5 rounded bg-white/70">VITE_SUPABASE_ANON_KEY</code> ainda não
                  foram preenchidas no <code className="px-1 py-0.5 rounded bg-white/70">.env</code>. Você pode
                  explorar tudo localmente agora mesmo e conectar ao Supabase quando quiser.
                </p>
              </div>

              <button
                type="button"
                onClick={onEnterDemo}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#C59B48] to-[#B28734] hover:brightness-105 text-white font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                Entrar no Modo Demonstração
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-[#8E8577] mt-5">
          Otimizado para computador, tablet e celular
        </p>
      </div>
    </div>
  );
}
