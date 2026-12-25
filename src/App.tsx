import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarCheck,
  GraduationCap,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  UserCheck,
  UserRound
} from 'lucide-react';
import type {
  AppDataSnapshot,
  AppTab,
  AppUser,
  Branch,
  Due,
  DueGenerationLog,
  Payment,
  ToastMessage,
  UserRole
} from './types/models';
import { ROLE_LABELS } from './types/models';
import { logoutSession, subscribeAppData, subscribeSession } from './lib/dataService';
import {
  formatINR,
  generateId,
  getInitials,
  getUserBranchIds,
  userHasBranchAccess,
  withViewTransition
} from './lib/format';
import { LoginView } from './components/LoginView';
import { DeveloperWatermark } from './components/DeveloperWatermark';
import { InstallPwaBanner } from './components/InstallPwaBanner';
import { ToastStack } from './components/ToastStack';
import { GlassDialog } from './components/GlassDialog';
import {
  AutoDueRunModal,
  BranchModal,
  BranchStatusModal,
  EditFeeModal,
  ManualDueModal,
  RecordPaymentModal,
  ReceiptModal,
  ResetPinModal,
  UserModal,
  type EditFeeTarget
} from './components/ActionModals';
import { OverviewPage } from './pages/OverviewPage';
import { AttendancePage } from './pages/AttendancePage';
import { FeesPage } from './pages/FeesPage';
import { StudentsPage } from './pages/StudentsPage';
import { BranchesPage } from './pages/BranchesPage';
import { StaffPage } from './pages/StaffPage';
import { SettingsPage } from './pages/SettingsPage';
import { ProfilePage } from './pages/ProfilePage';

const THEME_KEY = 'rcc_theme';

function resolveInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(resolveInitialTheme);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [data, setData] = useState<AppDataSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Modal states
  const [branchModal, setBranchModal] = useState<{ open: boolean; branch: Branch | null }>({ open: false, branch: null });
  const [branchStatusModal, setBranchStatusModal] = useState<{ open: boolean; branch: Branch | null }>({ open: false, branch: null });
  const [userModal, setUserModal] = useState<{ open: boolean; editing: AppUser | null; defaultRole: UserRole }>({
    open: false,
    editing: null,
    defaultRole: 'student'
  });
  const [resetPinUser, setResetPinUser] = useState<AppUser | null>(null);
  const [manualDueModal, setManualDueModal] = useState<{ open: boolean; studentId?: string }>({ open: false });
  const [editFeeTarget, setEditFeeTarget] = useState<EditFeeTarget | null>(null);
  const [payDue, setPayDue] = useState<Due | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [autoDueOpen, setAutoDueOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const pushToast = (title: string, tone: ToastMessage['tone'] = 'success', detail?: string) => {
    const id = generateId('TOAST');
    setToasts((prev) => [...prev.slice(-3), { id, tone, title, detail }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const unsub = subscribeSession((user, ready) => {
      setCurrentUser(user);
      setAuthReady(ready);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setData(null);
      return;
    }
    const unsub = subscribeAppData(
      currentUser,
      (snapshot) => setData(snapshot),
      (errMsg) => pushToast('Sync warning', 'danger', errMsg)
    );
    return unsub;
  }, [currentUser]);

  // Honor PWA shortcut query params (?tab=fees, ?tab=attendance, etc.)
  useEffect(() => {
    const tabParam = new URLSearchParams(window.location.search).get('tab') as AppTab | null;
    if (tabParam) setActiveTab(tabParam);
  }, []);

  // Guard restricted routes if a student navigates via URL param.
  useEffect(() => {
    if (currentUser?.role === 'student' && activeTab === 'attendance') {
      setActiveTab('overview');
    }
  }, [currentUser, activeTab]);

  const navItems = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'student') {
      return [
        { id: 'overview' as AppTab, label: 'Home', icon: LayoutDashboard },
        { id: 'fees' as AppTab, label: 'My Fees', icon: IndianRupee },
        { id: 'profile' as AppTab, label: 'Profile', icon: UserRound }
      ];
    }
    if (currentUser.role === 'teacher') {
      return [
        { id: 'overview' as AppTab, label: 'Home', icon: LayoutDashboard },
        { id: 'attendance' as AppTab, label: 'Attendance', icon: CalendarCheck },
        { id: 'fees' as AppTab, label: 'Fees', icon: IndianRupee },
        { id: 'students' as AppTab, label: 'Students', icon: GraduationCap },
        { id: 'profile' as AppTab, label: 'Profile', icon: UserRound }
      ];
    }
    return [
      { id: 'overview' as AppTab, label: 'Home', icon: LayoutDashboard },
      { id: 'attendance' as AppTab, label: 'Attendance', icon: CalendarCheck },
      { id: 'fees' as AppTab, label: 'Fees', icon: IndianRupee },
      { id: 'students' as AppTab, label: 'Students', icon: GraduationCap },
      { id: 'branches' as AppTab, label: 'Branches', icon: Building2 },
      { id: 'staff' as AppTab, label: 'Staff', icon: UserCheck },
      ...(currentUser.role === 'ceo' ? [{ id: 'settings' as AppTab, label: 'Settings', icon: Settings }] : [])
    ];
  }, [currentUser]);

  const navigate = (tab: AppTab) => {
    setMoreMenuOpen(false);
    if (tab === activeTab) return;
    withViewTransition(() => setActiveTab(tab), 'page-heading');
  };

  const handleLogout = async () => {
    setMoreMenuOpen(false);
    await logoutSession();
    setActiveTab('overview');
    setSelectedBranchId('ALL');
  };

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  // Mobile dock shows max 5 crisp buttons; when more than 5 exist, the 5th opens a glass sheet
  const hasOverflowTabs = navItems.length > 5;
  const mobileDockItems = hasOverflowTabs ? navItems.slice(0, 4) : navItems;
  const overflowItems = hasOverflowTabs ? navItems.slice(4) : [];
  const isOverflowActive =
    hasOverflowTabs && (overflowItems.some((item) => item.id === activeTab) || activeTab === 'profile');

  if (!authReady) {
    return (
      <div className="auth-shell">
        <div className="glass-card" style={{ padding: '1.75rem 2.25rem', textAlign: 'center' }}>
          <img
            src="/logo.png"
            alt="Rising Coaching Centre logo"
            className="logo-badge"
            style={{ width: 76, height: 76, borderRadius: 20, marginInline: 'auto', marginBottom: 12 }}
          />
          <strong style={{ display: 'block', fontSize: '1.05rem' }}>Rising Coaching Centre</strong>
          <p className="record-meta" style={{ marginTop: 4 }}>Loading workspace…</p>
        </div>
        <DeveloperWatermark />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginView
          theme={theme}
          onToggleTheme={toggleTheme}
          onSuccess={(u) => {
            setCurrentUser(u);
            setActiveTab('overview');
            pushToast(`Welcome back, ${u.name}`, 'success', ROLE_LABELS[u.role]);
          }}
        />
        <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
        <DeveloperWatermark />
      </>
    );
  }

  const isGlobal = currentUser.role === 'ceo' || currentUser.role === 'head_teacher';
  const teacherBranchIds = currentUser.role === 'teacher' ? getUserBranchIds(currentUser) : [];
  const canFilterBranches = isGlobal || teacherBranchIds.length > 1;
  const visibleBranchFilterOptions = (data?.branches || []).filter(
    (b) => isGlobal || teacherBranchIds.includes(b.id)
  );
  const activeBranchFilter =
    selectedBranchId !== 'ALL' &&
    !isGlobal &&
    !teacherBranchIds.includes(selectedBranchId)
      ? 'ALL'
      : selectedBranchId;

  const branchStudents = (data?.users || []).filter(
    (u) =>
      u.role === 'student' &&
      userHasBranchAccess(currentUser, u.branchId) &&
      (activeBranchFilter === 'ALL' || u.branchId === activeBranchFilter)
  );

  return (
    <div className="app-shell">
      {/* Desktop Frosted Glass Sidebar */}
      <aside className="sidebar" aria-label="Sidebar">
        <div className="sidebar-brand">
          <img src="/logo.png" alt="Rising Coaching Centre" />
          <div>
            <div className="sidebar-brand-title">Rising Coaching</div>
            <div className="sidebar-brand-sub">Management Suite</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="sidebar-link"
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => navigate(item.id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-profile">
          <div className="record-identity">
            <div className="avatar" style={{ width: 36, height: 36, fontSize: '0.78rem' }}>
              {getInitials(currentUser.name)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser.name}
              </div>
              <div className="record-meta">{ROLE_LABELS[currentUser.role]}</div>
            </div>
          </div>
          <div className="flex-between">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('profile')}>
              Profile
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleLogout()}>
              <LogOut size={14} />
              Exit
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main-wrap">
        {/* Sticky Glass Top Bar */}
        <header className="topbar">
          <div className="topbar-brand-mobile">
            <img src="/logo.png" alt="Rising Coaching Centre" />
            <div className="topbar-title-group">
              <div className="topbar-title">{data?.settings.centreName || 'Rising Coaching Centre'}</div>
              <div className="topbar-subtitle">
                {ROLE_LABELS[currentUser.role]} · {currentUser.id}
              </div>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {currentUser.role === 'ceo' && (
              <button
                type="button"
                className="btn btn-ghost btn-icon-sm"
                aria-label="Settings"
                onClick={() => navigate('settings')}
              >
                <Settings size={18} />
              </button>
            )}
          </div>

          {canFilterBranches && data && (
            <div className="mobile-branch-bar">
              <select
                className="branch-select-pill"
                aria-label="Filter active branch"
                value={activeBranchFilter}
                onChange={(e) => setSelectedBranchId(e.target.value)}
              >
                <option value="ALL">{isGlobal ? 'All Branches' : 'All My Branches'}</option>
                {visibleBranchFilterOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}{b.status === 'closed' ? ' (Closed)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </header>

        <main className="page-content">
          <InstallPwaBanner />

          {!data ? (
            <div className="glass-card empty-state">
              <p>Syncing coaching records…</p>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewPage
                  user={currentUser}
                  data={data}
                  selectedBranchId={activeBranchFilter}
                  onNavigate={navigate}
                  onOpenManualDue={() => setManualDueModal({ open: true })}
                  onOpenAutoDue={() => setAutoDueOpen(true)}
                  onOpenPay={(due) => setPayDue(due)}
                  onOpenReceipt={(p) => setReceiptPayment(p)}
                />
              )}

              {activeTab === 'attendance' && currentUser.role !== 'student' && (
                <AttendancePage
                  user={currentUser}
                  data={data}
                  selectedBranchId={activeBranchFilter}
                  onToast={pushToast}
                />
              )}

              {activeTab === 'fees' && (
                <FeesPage
                  user={currentUser}
                  data={data}
                  selectedBranchId={activeBranchFilter}
                  onOpenManualDue={() => setManualDueModal({ open: true })}
                  onOpenAutoDue={() => setAutoDueOpen(true)}
                  onOpenEditDue={(due) => setEditFeeTarget({ kind: 'due', due })}
                  onOpenPay={(due) => setPayDue(due)}
                  onOpenReceipt={(p) => setReceiptPayment(p)}
                />
              )}

              {activeTab === 'students' && currentUser.role !== 'student' && (
                <StudentsPage
                  user={currentUser}
                  data={data}
                  selectedBranchId={activeBranchFilter}
                  onAddStudent={() => setUserModal({ open: true, editing: null, defaultRole: 'student' })}
                  onEditStudent={(st) => setUserModal({ open: true, editing: st, defaultRole: 'student' })}
                  onEditStudentFee={(st, branchDefault) => setEditFeeTarget({ kind: 'student_base', user: st, branchDefault })}
                  onAddManualDueFor={(studentId) => setManualDueModal({ open: true, studentId })}
                  onResetPin={(st) => setResetPinUser(st)}
                  onToast={(msg) => pushToast(msg)}
                />
              )}

              {activeTab === 'branches' && isGlobal && (
                <BranchesPage
                  user={currentUser}
                  data={data}
                  onAddBranch={() => setBranchModal({ open: true, branch: null })}
                  onEditBranch={(b) => setBranchModal({ open: true, branch: b })}
                  onToggleBranchStatus={(b) => setBranchStatusModal({ open: true, branch: b })}
                  onSelectBranch={(brId) => {
                    setSelectedBranchId(brId);
                    navigate('fees');
                  }}
                />
              )}

              {activeTab === 'staff' && isGlobal && (
                <StaffPage
                  user={currentUser}
                  data={data}
                  selectedBranchId={activeBranchFilter}
                  onAddStaff={() => setUserModal({ open: true, editing: null, defaultRole: 'teacher' })}
                  onEditStaff={(m) => setUserModal({ open: true, editing: m, defaultRole: m.role })}
                  onEditTeacherFee={(m) => setEditFeeTarget({ kind: 'teacher_fee', user: m })}
                  onResetPin={(m) => setResetPinUser(m)}
                  onToast={(msg) => pushToast(msg)}
                />
              )}

              {activeTab === 'settings' && currentUser.role === 'ceo' && (
                <SettingsPage
                  user={currentUser}
                  data={data}
                  onOpenAutoDue={() => setAutoDueOpen(true)}
                  onToast={(msg) => pushToast(msg)}
                />
              )}

              {activeTab === 'profile' && (
                <ProfilePage user={currentUser} data={data} onLogout={() => void handleLogout()} />
              )}
            </>
          )}
        </main>
      </div>

      {/* Floating iOS Glass Bottom Navigation Dock (Mobile / Tablet) */}
      <nav className="bottom-dock" aria-label="Bottom Navigation">
        {mobileDockItems.map((item) => {
          const Icon = item.icon;
          const shortLabel = item.id === 'attendance' ? 'Attend.' : item.label;
          return (
            <button
              key={item.id}
              type="button"
              className="dock-btn"
              aria-current={activeTab === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
        {hasOverflowTabs && (
          <button
            type="button"
            className="dock-btn"
            aria-current={isOverflowActive ? 'page' : undefined}
            aria-expanded={moreMenuOpen}
            onClick={() => setMoreMenuOpen(true)}
          >
            <Menu size={20} aria-hidden="true" />
            <span>More</span>
          </button>
        )}
      </nav>

      {/* Overflow navigation bottom sheet for mobile admins */}
      {hasOverflowTabs && (
        <GlassDialog
          open={moreMenuOpen}
          onClose={() => setMoreMenuOpen(false)}
          title="More"
          subtitle={`${currentUser.name} · ${ROLE_LABELS[currentUser.role]}`}
        >
          <div className="more-sheet-list">
            {overflowItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="more-sheet-item"
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  onClick={() => navigate(item.id)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.7rem' }}>
                    <Icon size={18} aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              className="more-sheet-item"
              aria-current={activeTab === 'profile' ? 'page' : undefined}
              onClick={() => navigate('profile')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.7rem' }}>
                <UserRound size={18} aria-hidden="true" />
                <span>Profile</span>
              </span>
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginTop: '0.4rem', width: '100%' }}
              onClick={() => void handleLogout()}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </GlassDialog>
      )}

      {/* Modals */}
      {data && (
        <>
          <BranchModal
            open={branchModal.open}
            branch={branchModal.branch}
            onClose={() => setBranchModal({ open: false, branch: null })}
            onSaved={(msg) => pushToast(msg)}
          />

          <BranchStatusModal
            open={branchStatusModal.open}
            branch={branchStatusModal.branch}
            onClose={() => setBranchStatusModal({ open: false, branch: null })}
            onSaved={(msg) => pushToast(msg)}
          />

          <UserModal
            open={userModal.open}
            actor={currentUser}
            editingUser={userModal.editing}
            defaultRole={userModal.defaultRole}
            branches={data.branches}
            onClose={() => setUserModal({ open: false, editing: null, defaultRole: 'student' })}
            onSaved={(msg) => pushToast(msg)}
          />

          <ResetPinModal
            open={Boolean(resetPinUser)}
            user={resetPinUser}
            onClose={() => setResetPinUser(null)}
            onSaved={(msg) => pushToast(msg)}
          />

          <ManualDueModal
            open={manualDueModal.open}
            actor={currentUser}
            students={branchStudents}
            preselectedStudentId={manualDueModal.studentId}
            data={data}
            onClose={() => setManualDueModal({ open: false })}
            onSaved={(msg) => pushToast(msg)}
          />

          <EditFeeModal
            open={Boolean(editFeeTarget)}
            target={editFeeTarget}
            actor={currentUser}
            onClose={() => setEditFeeTarget(null)}
            onSaved={(msg) => pushToast(msg)}
          />

          <RecordPaymentModal
            open={Boolean(payDue)}
            due={payDue}
            actor={currentUser}
            onClose={() => setPayDue(null)}
            onRecorded={(payment) => {
              pushToast(`Collected ${formatINR(payment.amount)}`, 'success', payment.receiptNo);
              setReceiptPayment(payment);
            }}
          />

          <ReceiptModal
            open={Boolean(receiptPayment)}
            payment={receiptPayment}
            centreName={data.settings.centreName}
            onClose={() => setReceiptPayment(null)}
            onCopied={() => pushToast('Receipt summary copied to clipboard')}
          />

          <AutoDueRunModal
            open={autoDueOpen}
            actor={currentUser}
            onClose={() => setAutoDueOpen(false)}
            onComplete={(log: DueGenerationLog) =>
              pushToast(
                `Auto-Due Run Complete (${log.month})`,
                'success',
                `Created ${log.generatedCount} dues · Skipped ${log.skippedExistingCount} existing`
              )
            }
          />
        </>
      )}

      <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      <DeveloperWatermark />
    </div>
  );
}

export default App;
