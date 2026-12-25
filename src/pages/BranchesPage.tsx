import { useState } from 'react';
import { Archive, Building2, Edit3, MapPin, Phone, Plus, RotateCcw } from 'lucide-react';
import type { AppDataSnapshot, AppUser, Branch } from '../types/models';
import { formatDate, formatINR, getUserBranchIds } from '../lib/format';

interface BranchesPageProps {
  user: AppUser;
  data: AppDataSnapshot;
  onAddBranch: () => void;
  onEditBranch: (branch: Branch) => void;
  onToggleBranchStatus: (branch: Branch) => void;
  onSelectBranch: (branchId: string) => void;
}

export function BranchesPage({
  user,
  data,
  onAddBranch,
  onEditBranch,
  onToggleBranchStatus,
  onSelectBranch
}: BranchesPageProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'closed'>('all');
  const canManage = user.role === 'ceo' || user.role === 'head_teacher';

  const visible = data.branches.filter((b) => (filter === 'all' ? true : b.status === filter));

  return (
    <>
      <section className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1}>Branches</h1>
          <p>Dynamic multi-branch management with safe soft-close archiving to protect all history.</p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary" onClick={onAddBranch}>
            <Plus size={16} />
            Add Branch
          </button>
        )}
      </section>

      <div className="glass-card">
        <div className="chip-scroller" role="group" aria-label="Branch status filter">
          {(['all', 'active', 'closed'] as const).map((f) => {
            const count =
              f === 'all'
                ? data.branches.length
                : data.branches.filter((b) => b.status === f).length;
            return (
              <button
                key={f}
                type="button"
                className={`chip ${filter === f ? 'active' : ''}`}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f === 'all' ? 'All Branches' : f === 'active' ? 'Active' : 'Closed (Archived)'} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <div className="cards-grid cards-grid-2">
        {visible.length === 0 ? (
          <div className="glass-card empty-state" style={{ gridColumn: '1 / -1' }}>
            <Building2 size={28} />
            <p>No branches found in this filter.</p>
          </div>
        ) : (
          visible.map((br) => {
            const studentCount = data.users.filter((u) => u.role === 'student' && u.branchId === br.id).length;
            const teacherCount = data.users.filter((u) => u.role === 'teacher' && getUserBranchIds(u).includes(br.id)).length;
            const collected = data.dues
              .filter((d) => d.branchId === br.id)
              .reduce((sum, d) => sum + d.paidAmount, 0);
            const pending = data.dues
              .filter((d) => d.branchId === br.id && d.status !== 'waived')
              .reduce((sum, d) => sum + Math.max(0, d.amount - d.paidAmount), 0);

            return (
              <article key={br.id} className="glass-card record-card" style={{ opacity: br.status === 'closed' ? 0.9 : 1 }}>
                <div className="record-head">
                  <div className="record-identity">
                    <div className={`avatar ${br.status === 'active' ? '' : 'avatar-warning'}`}>
                      <Building2 size={18} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="flex-row">
                        <span className="record-title">{br.name}</span>
                        <span className={`badge ${br.status === 'active' ? 'badge-success' : 'badge-neutral'}`}>
                          {br.status === 'active' ? 'Active' : 'Closed'}
                        </span>
                      </div>
                      <div className="record-meta">Code: {br.code} · Default {formatINR(br.monthlyFeeDefault)}/mo</div>
                    </div>
                  </div>
                </div>

                <div className="list-stack" style={{ gap: '0.3rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <MapPin size={14} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
                    <span>{br.address}</span>
                  </div>
                  {br.phone && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Phone size={14} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
                      <a href={`tel:${br.phone}`} className="text-accent tabular">{br.phone}</a>
                    </div>
                  )}
                </div>

                <div className="glass-subcard" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.4rem', textAlign: 'center' }}>
                  <div>
                    <div className="record-meta">Students</div>
                    <strong className="tabular">{studentCount}</strong>
                  </div>
                  <div>
                    <div className="record-meta">Teachers</div>
                    <strong className="tabular">{teacherCount}</strong>
                  </div>
                  <div>
                    <div className="record-meta">Collected</div>
                    <strong className="tabular text-success">{formatINR(collected)}</strong>
                  </div>
                  <div>
                    <div className="record-meta">Pending</div>
                    <strong className="tabular text-danger">{formatINR(pending)}</strong>
                  </div>
                </div>

                {br.status === 'closed' && (
                  <div className="glass-subcard record-meta" style={{ borderColor: 'var(--warning)' }}>
                    <strong>Archived {br.closedAt ? formatDate(br.closedAt) : ''}:</strong>{' '}
                    {br.closedReason || 'All historical student and payment records preserved.'}
                  </div>
                )}

                <div className="record-actions">
                  <button type="button" className="btn btn-glass btn-sm" onClick={() => onSelectBranch(br.id)}>
                    Inspect Fees
                  </button>
                  {canManage && (
                    <>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEditBranch(br)}>
                        <Edit3 size={14} />
                        Edit
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${br.status === 'active' ? 'btn-danger' : 'btn-success'}`}
                        onClick={() => onToggleBranchStatus(br)}
                      >
                        {br.status === 'active' ? <Archive size={14} /> : <RotateCcw size={14} />}
                        {br.status === 'active' ? 'Close Branch' : 'Reopen'}
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </>
  );
}
