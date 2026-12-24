import { useState } from 'react';
import {
  Edit3,
  KeyRound,
  Plus,
  Search,
  UserCheck,
  UserX
} from 'lucide-react';
import type { AppDataSnapshot, AppUser } from '../types/models';
import { formatINR, getInitials } from '../lib/format';
import { updateUserProfile } from '../lib/dataService';

interface StudentsPageProps {
  user: AppUser;
  data: AppDataSnapshot;
  selectedBranchId: string;
  onAddStudent: () => void;
  onEditStudent: (student: AppUser) => void;
  onEditStudentFee: (student: AppUser, branchDefault: number) => void;
  onAddManualDueFor: (studentId: string) => void;
  onResetPin: (student: AppUser) => void;
  onToast: (msg: string) => void;
}

export function StudentsPage({
  user,
  data,
  selectedBranchId,
  onAddStudent,
  onEditStudent,
  onEditStudentFee,
  onAddManualDueFor,
  onResetPin,
  onToast
}: StudentsPageProps) {
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');

  const isGlobal = user.role === 'ceo' || user.role === 'head_teacher';
  const canEditFee = user.role === 'ceo' || user.canEditFee;
  const effectiveBranchId = isGlobal ? selectedBranchId : user.branchId || 'ALL';
  const needle = q.trim().toLowerCase();

  const branchMap = new Map(data.branches.map((b) => [b.id, b]));

  const students = data.users.filter((u) => {
    if (u.role !== 'student') return false;
    if (effectiveBranchId !== 'ALL' && u.branchId !== effectiveBranchId) return false;
    if (statusFilter !== 'all' && u.status !== statusFilter) return false;
    if (!needle) return true;
    return (
      u.name.toLowerCase().includes(needle) ||
      u.id.toLowerCase().includes(needle) ||
      (u.batch || '').toLowerCase().includes(needle) ||
      (u.phone || '').includes(needle)
    );
  });

  const handleToggleActive = async (student: AppUser) => {
    try {
      const next = student.status === 'active' ? 'inactive' : 'active';
      await updateUserProfile(student.id, { status: next });
      onToast(`${student.name} marked ${next}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update student status.');
    }
  };

  return (
    <>
      <section className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1}>Students</h1>
          <p>Dynamically manage unlimited student profiles, custom fees, and pending dues.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAddStudent}>
          <Plus size={16} />
          Add Student
        </button>
      </section>

      <div className="glass-card toolbar toolbar-row">
        <div className="chip-scroller" role="group" aria-label="Filter student status">
          {(['active', 'inactive', 'all'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`chip ${statusFilter === st ? 'active' : ''}`}
              aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(st)}
            >
              {st[0].toUpperCase() + st.slice(1)}
            </button>
          ))}
        </div>
        <search className="toolbar-search">
          <div className="input-icon-left">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="input"
              style={{ minHeight: 42 }}
              placeholder="Search name, ID, batch…"
              aria-label="Search students"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </search>
      </div>

      <div className="cards-grid cards-grid-2">
        {students.length === 0 ? (
          <div className="glass-card empty-state" style={{ gridColumn: '1 / -1' }}>
            <p>No students found in this filter.</p>
          </div>
        ) : (
          students.map((st) => {
            const branch = st.branchId ? branchMap.get(st.branchId) : undefined;
            const baseFee = branch?.monthlyFeeDefault ?? data.settings.globalMonthlyFeeDefault;
            const effectiveFee = st.customMonthlyFee != null && st.customMonthlyFee > 0 ? st.customMonthlyFee : baseFee;
            const pendingBal = data.dues
              .filter((d) => d.studentId === st.id && d.status !== 'waived')
              .reduce((sum, d) => sum + Math.max(0, d.amount - d.paidAmount), 0);

            return (
              <article key={st.id} className="glass-card record-card">
                <div className="record-head">
                  <div className="record-identity">
                    <div className={`avatar ${st.status === 'active' ? '' : 'avatar-danger'}`}>
                      {getInitials(st.name)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="record-title">{st.name}</div>
                      <div className="record-meta">{st.id} · {branch?.name || st.branchId}</div>
                      <div className="record-meta">
                        {st.batch || 'General Batch'}
                        {branch?.status === 'closed' && ' · (Archived Branch)'}
                      </div>
                    </div>
                  </div>
                  <div className="record-amount">
                    <div className="amount-primary">{formatINR(effectiveFee)}/mo</div>
                    <div className={`amount-sub ${pendingBal > 0 ? 'text-danger' : 'text-success'}`}>
                      {pendingBal > 0 ? `Due ${formatINR(pendingBal)}` : 'All Paid'}
                    </div>
                  </div>
                </div>

                <div className="flex-row">
                  <span className={`badge ${st.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                    {st.status === 'active' ? 'Active' : 'Inactive'}
                  </span>
                  {st.customMonthlyFee != null && st.customMonthlyFee > 0 && (
                    <span className="badge badge-info">Custom Rate</span>
                  )}
                  {st.guardianPhone && <span className="record-meta">Guardian: {st.guardianPhone}</span>}
                </div>

                <div className="record-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => onAddManualDueFor(st.id)}>
                    <Plus size={14} />
                    Add Due
                  </button>
                  {canEditFee && (
                    <button type="button" className="btn btn-glass btn-sm" onClick={() => onEditStudentFee(st, baseFee)}>
                      <Edit3 size={14} />
                      Edit Fee
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEditStudent(st)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onResetPin(st)}>
                    <KeyRound size={14} />
                    PIN
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void handleToggleActive(st)}
                    aria-label={st.status === 'active' ? `Deactivate ${st.name}` : `Activate ${st.name}`}
                  >
                    {st.status === 'active' ? <UserX size={14} /> : <UserCheck size={14} />}
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </>
  );
}
