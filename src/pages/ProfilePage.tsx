import { Building2, LogOut, Phone, ShieldCheck, UserRound } from 'lucide-react';
import type { AppDataSnapshot, AppUser } from '../types/models';
import { ROLE_LABELS } from '../types/models';
import { formatDate, formatINR, getInitials, getUserBranchIds } from '../lib/format';

interface ProfilePageProps {
  user: AppUser;
  data: AppDataSnapshot;
  onLogout: () => void;
}

export function ProfilePage({ user, data, onLogout }: ProfilePageProps) {
  const assignedBranchIds = getUserBranchIds(user);
  const assignedBranches = assignedBranchIds
    .map((id) => data.branches.find((b) => b.id === id))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));
  const branch = assignedBranches[0] ?? null;
  const branchDisplay =
    assignedBranchIds.length === 0
      ? 'All Branches'
      : assignedBranchIds
          .map((id) => data.branches.find((b) => b.id === id)?.name || id)
          .join(', ');
  const effectiveMonthly =
    user.role === 'student'
      ? user.customMonthlyFee ?? branch?.monthlyFeeDefault ?? data.settings.globalMonthlyFeeDefault
      : user.teacherMonthlyFee ?? 0;

  return (
    <>
      <section className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1}>My Profile</h1>
          <p>Your Coaching ID, assigned branch, and role access details.</p>
        </div>
      </section>

      <article className="glass-card-strong" style={{ padding: '1.5rem', maxWidth: '38rem' }}>
        <div className="record-identity" style={{ marginBottom: '1.25rem' }}>
          <div className="avatar" style={{ width: 58, height: 58, fontSize: '1.15rem', borderRadius: 18 }}>
            {getInitials(user.name)}
          </div>
          <div>
            <h2 style={{ fontSize: '1.3rem' }}>{user.name}</h2>
            <div className="flex-row" style={{ marginTop: 4 }}>
              <span className="badge badge-accent">{ROLE_LABELS[user.role]}</span>
              {(user.role === 'ceo' || user.canEditFee) && (
                <span className="badge badge-success">
                  <ShieldCheck size={12} /> Edit Fee Access
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="receipt-sheet" style={{ borderStyle: 'solid' }}>
          <div className="receipt-row">
            <span className="text-muted"><UserRound size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Coaching ID</span>
            <strong className="tabular">{user.id}</strong>
          </div>
          <div className="receipt-row">
            <span className="text-muted">
              <Building2 size={14} style={{ display: 'inline', verticalAlign: '-2px' }} />{' '}
              {assignedBranchIds.length > 1 ? 'Assigned Branches' : 'Assigned Branch'}
            </span>
            <strong style={{ textAlign: 'end' }}>{branchDisplay}</strong>
          </div>
          <div className="receipt-row">
            <span className="text-muted"><Phone size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Phone</span>
            <strong className="tabular">{user.phone || '—'}</strong>
          </div>
          {user.batch && (
            <div className="receipt-row">
              <span className="text-muted">Batch</span>
              <strong>{user.batch}</strong>
            </div>
          )}
          {user.subjects && user.subjects.length > 0 && (
            <div className="receipt-row">
              <span className="text-muted">Subjects</span>
              <strong>{user.subjects.join(', ')}</strong>
            </div>
          )}
          {user.role !== 'ceo' && (
            <div className="receipt-row">
              <span className="text-muted">{user.role === 'student' ? 'Monthly Tuition Fee' : 'Monthly Faculty Fee'}</span>
              <strong className="tabular">{formatINR(effectiveMonthly)}/mo</strong>
            </div>
          )}
          <div className="receipt-row">
            <span className="text-muted">Joined</span>
            <strong className="tabular">{formatDate(user.joinedAt)}</strong>
          </div>
        </div>

        <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-danger" onClick={onLogout}>
            <LogOut size={16} />
            Sign Out
          </button>
        </div>
      </article>
    </>
  );
}
