import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Database, Plus, ShieldAlert } from 'lucide-react';
import { isSupabaseConfigured, supabase, LOGO_URL } from './lib/supabase';
import {
  addMembersBulk,
  adminUsers,
  changeMyPassword,
  createMeetingsBatch,
  getMyProfile,
  listProfiles,
  updateProfile,
  type CellPayload,
  deleteCell,
  deleteMeeting,
  deleteMember,
  listCells,
  loadCellBundle,
  resetDemoDatabase,
  saveMeetingAttendance,
  updateMeeting,
  updateMember,
  upsertCell,
} from './lib/dataService';
import type {
  AttendanceRecord,
  AttendanceStatus,
  CellGroup,
  CellMeeting,
  CellMember,
  UserProfile,
} from './types/attendance';
import { ROLE_LABELS } from './types/attendance';
import { AuthScreen } from './components/AuthScreen';
import { HeaderAndSidebar, type AppTab } from './components/HeaderNav';
import { CellModal } from './components/CellModal';
import { RollCallView } from './components/RollCallView';
import { CalendarView } from './components/CalendarView';
import { MembersView } from './components/MembersView';
import { ThermometerView } from './components/ThermometerView';
import { TeamView } from './components/TeamView';
import { ProfileModal } from './components/ProfileModal';

export default function App() {
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [demoUnlocked, setDemoUnlocked] = useState(!isSupabaseConfigured);
  const [recoveryMode, setRecoveryMode] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [showProfile, setShowProfile] = useState(false);

  const [cells, setCells] = useState<CellGroup[]>([]);
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [members, setMembers] = useState<CellMember[]>([]);
  const [meetings, setMeetings] = useState<CellMeeting[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);

  const [activeTab, setActiveTab] = useState<AppTab>('rollcall');
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [cellModalMode, setCellModalMode] = useState<'create' | 'edit' | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });

    // Link de "esqueci minha senha" chega com #type=recovery na URL
    if (window.location.hash.includes('type=recovery')) setRecoveryMode(true);

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      setSession(nextSession);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const isAuthenticated = isSupabaseConfigured ? Boolean(session) : demoUnlocked;
  const userId = session?.user?.id ?? null;

  const isSuperAdmin = profile?.role === 'super_admin';
  const showTeamTab = Boolean(profile && profile.role !== 'leader');
  const hasAccess = Boolean(profile?.active);

  const refreshProfiles = useCallback(async () => {
    try {
      const [mine, all] = await Promise.all([getMyProfile(), listProfiles()]);
      setProfile(mine);
      setProfiles(all);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar perfil.');
    } finally {
      setProfileLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      setProfileLoaded(false);
      void refreshProfiles();
    } else {
      setProfile(null);
      setProfiles([]);
      setProfileLoaded(false);
    }
  }, [isAuthenticated, userId, refreshProfiles]);

  const refreshCells = useCallback(async (preferredId?: string | null) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listCells();
      setCells(list);
      setSelectedCellId((current) => {
        const target = preferredId ?? current;
        if (target && list.some((c) => c.id === target)) return target;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar células.');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshBundle = useCallback(async (cellId: string) => {
    setErrorMsg(null);
    try {
      const bundle = await loadCellBundle(cellId);
      setMembers(bundle.members);
      setMeetings(bundle.meetings);
      setRecords(bundle.records);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar dados da célula.');
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && hasAccess) {
      void refreshCells();
    } else {
      setCells([]);
      setSelectedCellId(null);
    }
  }, [isAuthenticated, hasAccess, userId, refreshCells]);

  useEffect(() => {
    if (isAuthenticated && hasAccess && selectedCellId) {
      setSelectedMeetingId(null);
      void refreshBundle(selectedCellId);
    } else {
      setMembers([]);
      setMeetings([]);
      setRecords([]);
    }
  }, [isAuthenticated, hasAccess, selectedCellId, refreshBundle]);

  const selectedCell = cells.find((c) => c.id === selectedCellId) ?? null;

  async function handleSaveCell(payload: CellPayload, autoGenerateDates: string[]) {
    const saved = await upsertCell(payload);
    if (autoGenerateDates.length > 0) {
      await createMeetingsBatch(saved.id, autoGenerateDates);
    }
    await refreshCells(saved.id);
    await refreshBundle(saved.id);
  }

  async function handleDeleteCell(cellId: string) {
    await deleteCell(cellId);
    await refreshCells(null);
  }

  async function handleSignOut() {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
      setActiveTab('rollcall');
    } else {
      setDemoUnlocked(false);
    }
  }

  function handleResetDemo() {
    resetDemoDatabase();
    void refreshCells(null);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center">
        <div className="text-sm font-semibold text-[#6C655A]">Carregando...</div>
      </div>
    );
  }

  if (!isAuthenticated || recoveryMode) {
    return (
      <AuthScreen
        key={recoveryMode && isAuthenticated ? 'recovery' : 'login'}
        onEnterDemo={() => setDemoUnlocked(true)}
        recovery={recoveryMode && isAuthenticated}
        onRecoveryDone={() => {
          setRecoveryMode(false);
          window.history.replaceState(null, '', window.location.pathname);
        }}
      />
    );
  }

  if (!profileLoaded) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center">
        <div className="text-sm font-semibold text-[#6C655A]">Carregando perfil...</div>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center px-4">
        <div className="bg-white rounded-3xl border border-[#E7DDCD] p-8 max-w-md text-center">
          <ShieldAlert className="w-10 h-10 text-[#C59B48] mx-auto mb-3" />
          <h2 className="text-2xl font-bold text-[#1E3A2F]">Acesso pendente</h2>
          <p className="text-sm text-[#6C655A] mt-2">
            Sua conta ({session?.user?.email}) ainda não foi liberada ou está desativada. Fale com o
            administrador da página.
          </p>
          {errorMsg && <p className="text-xs text-[#9B3A32] mt-3">{errorMsg}</p>}
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#1E3A2F] text-white text-sm font-semibold cursor-pointer"
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  const myManager = profile?.manager_id ? profiles.find((p) => p.id === profile.manager_id) ?? null : null;
  const currentTab: AppTab = activeTab === 'team' && !showTeamTab ? 'rollcall' : activeTab;

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#222B24]">
      <HeaderAndSidebar
        activeTab={currentTab}
        onSelectTab={setActiveTab}
        cells={cells}
        selectedCellId={selectedCellId}
        onSelectCell={setSelectedCellId}
        onNewCell={() => setCellModalMode('create')}
        onEditCell={() => setCellModalMode('edit')}
        userEmail={session?.user?.email ?? profile?.email ?? null}
        userName={profile?.full_name ?? null}
        roleLabel={profile ? ROLE_LABELS[profile.role] : null}
        canCreateCell={isSuperAdmin}
        showTeamTab={showTeamTab}
        onOpenProfile={() => setShowProfile(true)}
        onSignOut={handleSignOut}
        onResetDemo={!isSupabaseConfigured ? handleResetDemo : undefined}
      />

      <main className="lg:pl-72 pb-24 lg:pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 space-y-5">
          {!isSupabaseConfigured && (
            <div className="no-print rounded-2xl bg-[#F8F1E2] border border-[#E6D3A8] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6C5A34]">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#A77D2C] shrink-0" />
                <span>
                  <strong>Modo Demonstração Local:</strong> Configure{' '}
                  <code className="bg-white/80 px-1 rounded">.env</code> com seu projeto Supabase
                  para salvar em nuvem com login real.
                </span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl bg-[#FCEAE8] border border-[#F2C4BE] px-4 py-3 text-sm text-[#9B3A32]">
              {errorMsg}
            </div>
          )}

          {currentTab === 'team' && profile ? (
            <TeamView
              me={profile}
              profiles={profiles}
              cells={cells}
              onUpdateProfile={updateProfile}
              onAdminAction={adminUsers}
              onRefresh={async () => {
                await refreshProfiles();
                await refreshCells(selectedCellId);
              }}
            />
          ) : loading && cells.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E7DDCD] p-12 text-center text-sm text-[#6C655A]">
              Carregando células...
            </div>
          ) : !selectedCell ? (
            <div className="bg-white rounded-3xl border border-[#E7DDCD] p-10 sm:p-14 text-center max-w-xl mx-auto mt-6 shadow-xs">
              <img
                src={LOGO_URL}
                alt="Logo"
                className="w-20 h-20 mx-auto rounded-2xl object-contain bg-[#FAF7F2] border border-[#E7DDCD] p-1 mb-4"
              />
              <h2 className="text-3xl font-bold text-[#1E3A2F]">
                Bem-vindo à Chamada de Células
              </h2>
              <p className="text-sm text-[#6C655A] mt-2">
                {isSuperAdmin
                  ? 'Cadastre a primeira célula, escolha o usuário responsável, defina o dia da reunião e inclua os membros.'
                  : 'Ainda não há célula atribuída a você. Peça ao administrador para vincular sua célula ao seu usuário.'}
              </p>
              {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setCellModalMode('create')}
                className="mt-6 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#1E3A2F] hover:bg-[#284D3F] text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#E7C983]" />
                Cadastrar Primeira Célula
              </button>
              )}
            </div>
          ) : (
            <>
              {currentTab === 'rollcall' && (
                <RollCallView
                  cell={selectedCell}
                  members={members}
                  meetings={meetings}
                  records={records}
                  selectedMeetingId={selectedMeetingId}
                  onSelectMeeting={setSelectedMeetingId}
                  onGoToCalendar={() => setActiveTab('calendar')}
                  onGoToMembers={() => setActiveTab('members')}
                  onSaveAttendance={async (meetingId, entries, topic) => {
                    await saveMeetingAttendance(
                      meetingId,
                      entries as Array<{
                        member_id: string;
                        status: AttendanceStatus;
                        note?: string | null;
                      }>,
                      true
                    );
                    if (topic !== undefined) {
                      await updateMeeting(meetingId, { topic });
                    }
                    await refreshBundle(selectedCell.id);
                  }}
                />
              )}

              {currentTab === 'calendar' && (
                <CalendarView
                  cell={selectedCell}
                  meetings={meetings}
                  onGenerateBatch={async (dates) => {
                    const res = await createMeetingsBatch(selectedCell.id, dates);
                    await refreshBundle(selectedCell.id);
                    return res;
                  }}
                  onUpdateMeeting={async (meetingId, patch) => {
                    await updateMeeting(meetingId, patch);
                    await refreshBundle(selectedCell.id);
                  }}
                  onDeleteMeeting={async (meetingId) => {
                    await deleteMeeting(meetingId);
                    await refreshBundle(selectedCell.id);
                  }}
                  onOpenRollCall={(meetingId) => {
                    setSelectedMeetingId(meetingId);
                    setActiveTab('rollcall');
                  }}
                />
              )}

              {currentTab === 'members' && (
                <MembersView
                  cell={selectedCell}
                  members={members}
                  meetings={meetings}
                  records={records}
                  onAddBulk={async (items) => {
                    await addMembersBulk(selectedCell.id, items);
                    await refreshBundle(selectedCell.id);
                  }}
                  onUpdateMember={async (memberId, patch) => {
                    await updateMember(memberId, patch);
                    await refreshBundle(selectedCell.id);
                  }}
                  onDeleteMember={async (memberId) => {
                    await deleteMember(memberId);
                    await refreshBundle(selectedCell.id);
                  }}
                />
              )}

              {currentTab === 'thermometer' && (
                <ThermometerView
                  cell={selectedCell}
                  members={members}
                  meetings={meetings}
                  records={records}
                  onUpdateMinPct={async (newMinPct) => {
                    // Sem leader_id: só o super admin troca o responsável
                    const { id, name, leader_name, host_location, description, weekdays, meeting_time, start_date, end_date } =
                      selectedCell;
                    await upsertCell({
                      id,
                      name,
                      leader_name,
                      host_location,
                      description,
                      weekdays,
                      meeting_time,
                      start_date,
                      end_date,
                      min_attendance_pct: newMinPct,
                    });
                    await refreshCells(selectedCell.id);
                  }}
                />
              )}
            </>
          )}
        </div>
      </main>

      {cellModalMode && (
        <CellModal
          initialCell={cellModalMode === 'edit' ? selectedCell : null}
          onClose={() => setCellModalMode(null)}
          onSave={handleSaveCell}
          onDelete={cellModalMode === 'edit' && isSuperAdmin ? handleDeleteCell : undefined}
          canAssignLeader={isSuperAdmin}
          profiles={profiles}
        />
      )}

      {showProfile && profile && (
        <ProfileModal
          profile={profile}
          managerName={myManager ? myManager.full_name || myManager.email : null}
          onClose={() => setShowProfile(false)}
          onSave={async (patch) => {
            await updateProfile(profile.id, patch);
            await refreshProfiles();
          }}
          onChangePassword={changeMyPassword}
        />
      )}
    </div>
  );
}
