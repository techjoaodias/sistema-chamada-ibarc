import { useState, type FormEvent } from 'react';
import { X, UserCircle2 } from 'lucide-react';
import { ROLE_LABELS, type UserProfile } from '../types/attendance';

interface ProfileModalProps {
  profile: UserProfile;
  managerName: string | null;
  onClose: () => void;
  onSave: (patch: { full_name: string; phone: string | null }) => Promise<void>;
  onChangePassword: (newPassword: string) => Promise<void>;
}

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7DDCD] text-base sm:text-sm text-[#1E3A2F] focus:outline-none focus:ring-2 focus:ring-[#C59B48]/40';
const labelCls = 'block text-xs font-semibold uppercase tracking-wider text-[#6C655A] mb-1';

/** Cada usuário edita os próprios dados (nunca papel, superior ou status). */
export function ProfileModal({ profile, managerName, onClose, onSave, onChangePassword }: ProfileModalProps) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (newPassword && newPassword.length < 8) {
      setError('A nova senha precisa ter ao menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('A confirmação não confere com a nova senha.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ full_name: fullName.trim(), phone: phone.trim() || null });
      if (newPassword) {
        await onChangePassword(newPassword);
        setNewPassword('');
        setConfirmPassword('');
      }
      setInfo('Dados salvos.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E3A2F]/35 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-[#FAF7F2] border border-[#E7DDCD] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] overscroll-contain pb-[env(safe-area-inset-bottom)] sm:pb-0 overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-[#E7DDCD]">
          <div className="flex items-center gap-2.5">
            <UserCircle2 className="w-6 h-6 text-[#A77D2C]" />
            <h2 className="text-xl font-bold text-[#1E3A2F]">Meu Perfil</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-[#6C655A] hover:bg-[#F3ECE1] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="rounded-2xl bg-white border border-[#E7DDCD] p-3.5 text-xs text-[#6C655A] space-y-1">
            <p>
              E-mail: <strong className="text-[#1E3A2F]">{profile.email}</strong>
            </p>
            <p>
              Papel: <strong className="text-[#1E3A2F]">{ROLE_LABELS[profile.role]}</strong>
              {managerName && (
                <>
                  {' '}· Superior: <strong className="text-[#1E3A2F]">{managerName}</strong>
                </>
              )}
            </p>
            <p className="text-[11px]">Papel, superior e e-mail são alterados apenas pelo administrador.</p>
          </div>

          <div>
            <label className={labelCls}>Nome</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>WhatsApp / Telefone</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
          </div>

          <div className="pt-2 border-t border-[#E7DDCD]">
            <p className="text-xs font-semibold text-[#1E3A2F] mb-2">Trocar senha (opcional)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Nova senha"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputCls}
              />
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Confirmar"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-[#FCEAE8] border border-[#F2C4BE] px-3.5 py-2.5 text-xs font-medium text-[#9B3A32]">{error}</div>
          )}
          {info && (
            <div className="rounded-xl bg-[#E6F2EA] border border-[#C3E0CC] px-3.5 py-2.5 text-xs font-medium text-[#1F5E3B]">{info}</div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl border border-[#E7DDCD] bg-white text-sm font-semibold text-[#6C655A] cursor-pointer">
              Fechar
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#1E3A2F] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
