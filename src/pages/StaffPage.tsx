import { useState } from 'react';
import { Edit3, KeyRound, Plus, Search, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import type { AppDataSnapshot, AppUser } from '../types/models';
import { ROLE_LABELS } from '../types/models';
import { formatINR, getInitials, getUserBranchIds } from '../lib/format';
import { updateUserProfile } from '../lib/dataService';

interface StaffPageProps {
  user: AppUser;
  data: AppDataSnapshot;
  selectedBranchId: string;
  onAddStaff: () => void;
  onEditStaff: (staff: AppUser) => void;
  onEditTeacherFee: (staff: AppUser) => void;
  onResetPin: (staff: AppUser) => void;
  onToast: (msg: string) => void;
}

export function StaffPage({
  user,
  data,
  selectedBranchId,
  onAddStaff,
  onEditStaff,
  onEditTeacherFee,
  onResetPin,
  onToast
}: StaffPageProps) {
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'ceo' | 'head_teacher' | 'teacher'>('all');

  const branchMap = new Map(data.branches.map((b) => [b.id, b]));
  const needle = q.trim().toLowerCase();
  const canEditFee = user.role === 'ceo' || user.canEditFee;

  const staff = data.users.filter((u) => {
    if (u.role === 'student') return false;
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (selectedBranchId !== 'ALL') {
      const assigned = getUserBranchIds(u);
      if (assigned.length > 0 && !assigned.includes(selectedBranchId)) return false;
    }
    if (!needle) return true;
    return (
      u.name.toLowerCase().includes(needle) ||
      u.id.toLowerCase().includes(needle) ||
      (u.subjects || []).some((s) => s.toLowerCase().includes(needle))
    );
  });

  const toggleEditFeePerm = async (member: AppUser) => {
    if (member.role === 'ceo') return;
    try {
      const next = !member.canEditFee;
      await updateUserProfile(member.id, { canEditFee: next });
      onToast(`Edit Fee permission ${next ? 'granted to' : 'revoked from'} ${member.name}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update permission.');
    }
  };

  const toggleActive = async (member: AppUser) => {
    if (member.id === user.id || member.role === 'ceo') return;
    try {
      const next = member.status === 'active' ? 'inactive' : 'active';
      await updateUserProfile(member.id, { status: next });
      onToast(`${member.name} marked ${next}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update staff status.');
    }
  };

  return (
    <>
      <section className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1}>Staff &amp; Permissions</h1>
          <p>Add unlimited teachers dynamically, assign branches, and control &ldquo;Edit Fee&rdquo; access.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAddStaff}>
          <Plus size={16} />
          Add Teacher / Staff
        </button>
      </section>

      <div className="glass-card toolbar toolbar-row">
        <div className="chip-scroller" role="group" aria-label="Filter staff role">
          {(['all', 'teacher', 'head_teacher', 'ceo'] as const).map((r) => (
            <button
              key={r}
              type="button"
              className={`chip ${roleFilter === r ? 'active' : ''}`}
              aria-pressed={roleFilter === r}
              onClick={() => setRoleFilter(r)}
            >
              {r === 'all' ? 'All Staff' : ROLE_LABELS[r]}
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
              placeholder="Search name, ID, subject…"
              aria-label="Search staff"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </search>
      </div>

      <div className="cards-grid cards-grid-2">
        {staff.map((member) => {
          const memberBranchIds = getUserBranchIds(member);
          const branchNames = memberBranchIds.map(
            (id) => branchMap.get(id)?.name || id
          );
          const isCeo = member.role === 'ceo';
          const canManageThis = user.role === 'ceo' || (!isCeo && member.role !== 'head_teacher');

          return (
            <article key={member.id} className="glass-card record-card">
              <div className="record-head">
                <div className="record-identity">
                  <div className={`avatar ${isCeo ? 'avatar-warning' : member.status === 'active' ? 'avatar-success' : 'avatar-danger'}`}>
                    {getInitials(member.name)}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div className="record-title">{member.name}</div>
                    <div className="record-meta">{member.id} · {ROLE_LABELS[member.role]}</div>
                    <div className="record-meta">
                      {branchNames.length > 0
                        ? `${branchNames.length > 1 ? 'Branches' : 'Branch'}: ${branchNames.join(', ')}`
                        : 'Access: All Branches'}
                    </div>
                  </div>
                </div>
                {member.role !== 'ceo' && (
                  <div className="record-amount">
                    <div className="amount-primary">{formatINR(member.teacherMonthlyFee ?? 0)}</div>
                    <div className="amount-sub">Monthly Fee</div>
                  </div>
                )}
              </div>

              <div className="flex-row">
                <span className={`badge ${member.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                  {member.status === 'active' ? 'Active' : 'Inactive'}
                </span>
                {(member.canEditFee || isCeo) && (
                  <span className="badge badge-accent">
                    <ShieldCheck size={12} />
                    Edit Fee Allowed
                  </span>
                )}
                {member.subjects && member.subjects.length > 0 && (
                  <span className="badge badge-neutral">{member.subjects.join(', ')}</span>
                )}
              </div>

              {member.teacherFeeNote && (
                <div className="record-meta">Note: {member.teacherFeeNote}</div>
              )}

              {canManageThis && (
                <div className="record-actions">
                  {canEditFee && !isCeo && (
                    <button type="button" className="btn btn-glass btn-sm" onClick={() => onEditTeacherFee(member)}>
                      <Edit3 size={14} />
                      Edit Fee
                    </button>
                  )}
                  {!isCeo && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggleEditFeePerm(member)}>
                      <ShieldCheck size={14} />
                      {member.canEditFee ? 'Revoke Edit Fee' : 'Allow Edit Fee'}
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEditStaff(member)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onResetPin(member)}>
                    <KeyRound size={14} />
                    PIN
                  </button>
                  {!isCeo && member.id !== user.id && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={member.status === 'active' ? `Deactivate ${member.name}` : `Activate ${member.name}`}
                      onClick={() => void toggleActive(member)}
                    >
                      {member.status === 'active' ? <UserX size={14} /> : <UserCheck size={14} />}
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
