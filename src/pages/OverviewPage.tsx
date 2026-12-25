import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  GraduationCap,
  IndianRupee,
  Plus,
  Receipt,
  TrendingUp,
  Users
} from 'lucide-react';
import type { AppDataSnapshot, AppTab, AppUser, Due, Payment } from '../types/models';
import { CATEGORY_LABELS, ROLE_LABELS } from '../types/models';
import {
  formatDate,
  formatINR,
  formatMonthLabel,
  getCurrentMonthKey,
  getUserBranchIds,
  userHasBranchAccess
} from '../lib/format';

interface OverviewPageProps {
  user: AppUser;
  data: AppDataSnapshot;
  selectedBranchId: string;
  onNavigate: (tab: AppTab) => void;
  onOpenManualDue: () => void;
  onOpenAutoDue: () => void;
  onOpenPay: (due: Due) => void;
  onOpenReceipt: (payment: Payment) => void;
}

export function OverviewPage({
  user,
  data,
  selectedBranchId,
  onNavigate,
  onOpenManualDue,
  onOpenAutoDue,
  onOpenPay,
  onOpenReceipt
}: OverviewPageProps) {
  const isStudent = user.role === 'student';
  const isGlobal = user.role === 'ceo' || user.role === 'head_teacher';
  const activeMonth = getCurrentMonthKey();

  const scopedDues = data.dues.filter((d) => {
    if (isStudent) return d.studentId === user.id;
    if (!userHasBranchAccess(user, d.branchId)) return false;
    return selectedBranchId === 'ALL' ? true : d.branchId === selectedBranchId;
  });

  const scopedPayments = data.payments.filter((p) => {
    if (isStudent) return p.studentId === user.id;
    if (!userHasBranchAccess(user, p.branchId)) return false;
    return selectedBranchId === 'ALL' ? true : p.branchId === selectedBranchId;
  });

  const scopedStudents = data.users.filter((u) => {
    if (u.role !== 'student' || u.status !== 'active') return false;
    if (!userHasBranchAccess(user, u.branchId)) return false;
    return selectedBranchId === 'ALL' ? true : u.branchId === selectedBranchId;
  });

  const branchLabel =
    selectedBranchId !== 'ALL'
      ? data.branches.find((b) => b.id === selectedBranchId)?.name || selectedBranchId
      : user.role === 'teacher'
        ? getUserBranchIds(user)
            .map((id) => data.branches.find((b) => b.id === id)?.name || id)
            .join(', ')
        : '';

  const activeBranches = data.branches.filter((b) => b.status === 'active');
  const closedBranches = data.branches.filter((b) => b.status === 'closed');

  const totalBilled = scopedDues.reduce((sum, d) => sum + (d.status === 'waived' ? 0 : d.amount), 0);
  const totalCollected = scopedDues.reduce((sum, d) => sum + d.paidAmount, 0);
  const totalPending = scopedDues.reduce((sum, d) => sum + (d.status === 'waived' ? 0 : Math.max(0, d.amount - d.paidAmount)), 0);
  const collectionPct = totalBilled > 0 ? Math.min(100, Math.round((totalCollected / totalBilled) * 100)) : 100;

  const pendingDues = scopedDues
    .filter((d) => d.status === 'unpaid' || d.status === 'partial')
    .slice(0, 5);

  const recentPayments = scopedPayments.slice(0, 5);

  return (
    <>
      <section className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1}>
            Welcome, {user.name.split(' ')[0]}
          </h1>
          <p>
            {ROLE_LABELS[user.role]} · {formatMonthLabel(activeMonth)}
            {branchLabel && <> · {branchLabel}</>}
          </p>
        </div>

        {!isStudent && (
          <div className="header-actions">
            {isGlobal && (
              <button type="button" className="btn btn-glass" onClick={onOpenAutoDue}>
                <CalendarClock size={16} />
                Run Auto-Dues
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={onOpenManualDue}>
              <Plus size={16} />
              Add Manual Due
            </button>
          </div>
        )}
      </section>

      <section className="stats-grid" aria-label="Key metrics">
        <article className="glass-card stat-card">
          <div className="stat-top">
            <span className="stat-label">{isStudent ? 'Total Paid' : 'Total Collected'}</span>
            <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
              <CheckCircle2 size={18} aria-hidden="true" />
            </div>
          </div>
          <div className="stat-value text-success">{formatINR(totalCollected)}</div>
          <div className="stat-foot">{collectionPct}% of billed fees</div>
        </article>

        <article className="glass-card stat-card">
          <div className="stat-top">
            <span className="stat-label">{isStudent ? 'Pending Dues' : 'Outstanding Dues'}</span>
            <div className="stat-icon" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
              <AlertCircle size={18} aria-hidden="true" />
            </div>
          </div>
          <div className="stat-value text-danger">{formatINR(totalPending)}</div>
          <div className="stat-foot">
            {scopedDues.filter((d) => d.status === 'unpaid' || d.status === 'partial').length} open invoices
          </div>
        </article>

        {isStudent ? (
          <>
            <article className="glass-card stat-card">
              <div className="stat-top">
                <span className="stat-label">Total Billed</span>
                <div className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  <IndianRupee size={18} aria-hidden="true" />
                </div>
              </div>
              <div className="stat-value">{formatINR(totalBilled)}</div>
              <div className="stat-foot">{scopedDues.length} total records</div>
            </article>
            <article className="glass-card stat-card">
              <div className="stat-top">
                <span className="stat-label">Batch</span>
                <div className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
                  <GraduationCap size={18} aria-hidden="true" />
                </div>
              </div>
              <div className="stat-value" style={{ fontSize: '1.05rem', whiteSpace: 'normal' }}>
                {user.batch || 'Enrolled Student'}
              </div>
              <div className="stat-foot">{user.id}</div>
            </article>
          </>
        ) : (
          <>
            <article className="glass-card stat-card">
              <div className="stat-top">
                <span className="stat-label">Active Students</span>
                <div className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  <Users size={18} aria-hidden="true" />
                </div>
              </div>
              <div className="stat-value">{scopedStudents.length}</div>
              <div className="stat-foot">Unlimited capacity</div>
            </article>

            <article className="glass-card stat-card">
              <div className="stat-top">
                <span className="stat-label">Branches</span>
                <div className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
                  <Building2 size={18} aria-hidden="true" />
                </div>
              </div>
              <div className="stat-value">{activeBranches.length}</div>
              <div className="stat-foot">{closedBranches.length} soft-closed</div>
            </article>
          </>
        )}
      </section>

      <section className="glass-card">
        <div className="flex-between" style={{ marginBottom: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingUp size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <h2 style={{ fontSize: '1rem' }}>
              {isStudent ? 'Your Fee Clearance Progress' : 'Fee Collection Progress'}
            </h2>
          </div>
          <span className="badge badge-accent tabular">{collectionPct}%</span>
        </div>
        <div className="progress-track" role="progressbar" aria-valuenow={collectionPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${collectionPct}%` }} />
        </div>
        <div className="flex-between record-meta" style={{ marginTop: '0.45rem' }}>
          <span>Collected {formatINR(totalCollected)}</span>
          <span>Total Billed {formatINR(totalBilled)}</span>
        </div>
      </section>

      <div className="split-layout">
        <section className="glass-card" aria-labelledby="pending-heading">
          <div className="flex-between" style={{ marginBottom: '0.85rem' }}>
            <h2 id="pending-heading" style={{ fontSize: '1.02rem' }}>
              {isStudent ? 'Upcoming & Pending Dues' : 'Pending Dues'}
            </h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('fees')}>
              View All
            </button>
          </div>

          {pendingDues.length === 0 ? (
            <div className="empty-state">
              <CheckCircle2 size={30} style={{ color: 'var(--success)' }} />
              <p>All fees are settled! No pending dues.</p>
            </div>
          ) : (
            <div className="list-stack">
              {pendingDues.map((due) => {
                const rem = Math.max(0, due.amount - due.paidAmount);
                return (
                  <div key={due.id} className="glass-subcard flex-between" style={{ flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                        {isStudent ? due.title : due.studentName}
                      </div>
                      <div className="record-meta">
                        {isStudent ? CATEGORY_LABELS[due.category] : `${due.title} · ${due.branchName}`}
                        {' · Due '}
                        {formatDate(due.dueDate)}
                      </div>
                    </div>
                    <div className="flex-row">
                      <div className="record-amount">
                        <div className="amount-primary text-danger">{formatINR(rem)}</div>
                        <span className={`badge ${due.status === 'partial' ? 'badge-warning' : 'badge-danger'}`}>
                          {due.status === 'partial' ? 'Partial' : 'Unpaid'}
                        </span>
                      </div>
                      {!isStudent && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenPay(due)}>
                          Collect
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="glass-card" aria-labelledby="recent-pay-heading">
          <div className="flex-between" style={{ marginBottom: '0.85rem' }}>
            <h2 id="recent-pay-heading" style={{ fontSize: '1.02rem' }}>Recent Receipts</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('fees')}>
              Ledger
            </button>
          </div>

          {recentPayments.length === 0 ? (
            <div className="empty-state">
              <Receipt size={28} />
              <p>No payments recorded yet.</p>
            </div>
          ) : (
            <div className="list-stack">
              {recentPayments.map((pay) => (
                <button
                  key={pay.id}
                  type="button"
                  className="glass-subcard flex-between"
                  style={{ width: '100%', textAlign: 'start', border: '1px solid var(--glass-border-outer)' }}
                  onClick={() => onOpenReceipt(pay)}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{pay.dueTitle}</div>
                    <div className="record-meta">
                      {isStudent ? pay.receiptNo : `${pay.studentName} · ${pay.receiptNo}`}
                    </div>
                  </div>
                  <strong className="tabular text-success">{formatINR(pay.amount)}</strong>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {isGlobal && data.dueGenerationLogs[0] && (
        <section className="glass-card">
          <div className="flex-between" style={{ flexWrap: 'wrap' }}>
            <div className="record-identity">
              <div className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                <CalendarClock size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>Automatic Monthly Due Scheduler</div>
                <div className="record-meta">
                  Schedule: {data.settings.autoDueScheduleLabel} · Last run ({data.dueGenerationLogs[0].month}):{' '}
                  {data.dueGenerationLogs[0].generatedCount} dues generated ({formatINR(data.dueGenerationLogs[0].totalAmountGenerated)})
                </div>
              </div>
            </div>
            <button type="button" className="btn btn-glass btn-sm" onClick={onOpenAutoDue}>
              Trigger Now
            </button>
          </div>
        </section>
      )}
    </>
  );
}
