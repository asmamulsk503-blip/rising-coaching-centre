import { useEffect, useState, type FormEvent } from 'react';
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  Copy,
  Edit3,
  IndianRupee,
  Printer,
  RotateCcw,
  ShieldCheck
} from 'lucide-react';
import { GlassDialog } from './GlassDialog';
import type {
  AppDataSnapshot,
  AppUser,
  Branch,
  Due,
  DueCategory,
  DueGenerationLog,
  Payment,
  PaymentMethod,
  UserRole
} from '../types/models';
import { CATEGORY_LABELS, PAYMENT_METHOD_LABELS, ROLE_LABELS } from '../types/models';
import {
  addManualDue,
  createUserAccount,
  editStudentDueFee,
  editUserRecurringFee,
  recordPayment,
  resetUserPin,
  runMonthlyDueGeneration,
  saveBranch,
  toggleBranchStatus,
  updateUserProfile
} from '../lib/dataService';
import {
  formatDateTime,
  formatINR,
  formatMonthLabel,
  getCurrentMonthKey,
  getUserBranchIds
} from '../lib/format';

// ── Branch Create / Edit Modal ──────────────────────────────────
export function BranchModal({
  open,
  branch,
  onClose,
  onSaved
}: {
  open: boolean;
  branch: Branch | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [fee, setFee] = useState('1200');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(branch?.name || '');
    setCode(branch?.code || '');
    setAddress(branch?.address || '');
    setPhone(branch?.phone || '');
    setFee(String(branch?.monthlyFeeDefault ?? 1200));
    setErr('');
  }, [open, branch]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await saveBranch({
        id: branch?.id,
        name,
        code,
        address,
        phone,
        monthlyFeeDefault: Number(fee) || 0
      });
      onSaved(branch ? `Updated ${name}` : `Created branch ${name}`);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save branch.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassDialog
      open={open}
      onClose={onClose}
      title={branch ? 'Edit Branch' : 'Add New Branch'}
      subtitle="Branches support soft-closing so historical records are never lost."
    >
      <form onSubmit={handleSubmit}>
        <div className="form-row form-row-2">
          <div className="field">
            <label htmlFor="br-name">Branch Name</label>
            <input id="br-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g., South Campus" />
          </div>
          <div className="field">
            <label htmlFor="br-code">Short Code</label>
            <input
              id="br-code"
              className="input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
              required
              placeholder="e.g., SOUTH"
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="br-address">Address</label>
          <input id="br-address" className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, landmark, floor" required />
        </div>
        <div className="form-row form-row-2">
          <div className="field">
            <label htmlFor="br-phone">Contact Phone</label>
            <input id="br-phone" type="tel" className="input tabular" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit phone" />
          </div>
          <div className="field">
            <label htmlFor="br-fee">Default Monthly Fee (₹)</label>
            <input id="br-fee" type="number" min="0" step="1" className="input tabular" value={fee} onChange={(e) => setFee(e.target.value)} required />
          </div>
        </div>
        {err && <p className="field-error" role="alert">{err}</p>}
        <div className="dialog-footer">
          <button type="button" className="btn btn-glass" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : branch ? 'Save Changes' : 'Create Branch'}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
}

// ── Branch Soft Close / Reopen Modal ────────────────────────────
export function BranchStatusModal({
  open,
  branch,
  onClose,
  onSaved
}: {
  open: boolean;
  branch: Branch | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  if (!branch) return null;
  const closing = branch.status === 'active';

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await toggleBranchStatus(branch.id, closing ? 'closed' : 'active', reason);
      onSaved(closing ? `${branch.name} marked Closed (records preserved)` : `${branch.name} reopened and set Active`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassDialog
      open={open}
      onClose={onClose}
      title={closing ? 'Close Branch (Soft Delete)' : 'Reopen Branch'}
      subtitle={closing ? `${branch.name} will be archived safely.` : `Restore ${branch.name} to Active status.`}
    >
      <form onSubmit={handleConfirm}>
        <div className="glass-subcard" style={{ marginBottom: '1rem' }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            {closing
              ? 'All students, historical dues, receipts, and teacher logs stay intact. The monthly auto-due scheduler will skip closed branches automatically.'
              : 'Reopening resumes active branch operations and includes active students in upcoming automatic monthly due runs.'}
          </p>
        </div>
        {closing && (
          <div className="field">
            <label htmlFor="close-reason">Closure Reason (optional)</label>
            <textarea id="close-reason" className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g., Merged with Main Campus" />
          </div>
        )}
        <div className="dialog-footer">
          <button type="button" className="btn btn-glass" onClick={onClose}>Cancel</button>
          <button type="submit" className={`btn ${closing ? 'btn-danger' : 'btn-success'}`} disabled={busy}>
            {closing ? <Archive size={16} /> : <RotateCcw size={16} />}
            {busy ? 'Updating…' : closing ? 'Mark as Closed' : 'Reopen Branch'}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
}

// ── Add / Edit User Modal (Unlimited Teachers / Students / Staff) ──
export function UserModal({
  open,
  actor,
  editingUser,
  defaultRole,
  branches,
  onClose,
  onSaved
}: {
  open: boolean;
  actor: AppUser;
  editingUser: AppUser | null;
  defaultRole: UserRole;
  branches: Branch[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [role, setRole] = useState<UserRole>(defaultRole);
  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [branchId, setBranchId] = useState('');
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [phone, setPhone] = useState('');
  const [batch, setBatch] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [subjects, setSubjects] = useState('');
  const [customMonthlyFee, setCustomMonthlyFee] = useState('');
  const [teacherMonthlyFee, setTeacherMonthlyFee] = useState('');
  const [canEditFee, setCanEditFee] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const activeBranches = branches.filter((b) => b.status === 'active');
  const actorBranchIds = getUserBranchIds(actor);

  // For teachers, show all active branches plus any currently assigned closed branch.
  const teacherBranchOptions = branches.filter(
    (b) => b.status === 'active' || selectedBranchIds.includes(b.id)
  );

  // For students, multi-branch teachers may pick among all of their assigned branches.
  const studentBranchOptions = branches.filter((b) => {
    if (actor.role === 'teacher') {
      return actorBranchIds.includes(b.id) && (b.status === 'active' || b.id === branchId);
    }
    return b.status === 'active' || b.id === branchId;
  });

  useEffect(() => {
    if (!open) return;
    setErr('');
    if (editingUser) {
      const existingBranchIds = getUserBranchIds(editingUser);
      setRole(editingUser.role);
      setUserId(editingUser.id);
      setName(editingUser.name);
      setPin('');
      setBranchId(editingUser.branchId || existingBranchIds[0] || '');
      setSelectedBranchIds(existingBranchIds);
      setPhone(editingUser.phone || '');
      setBatch(editingUser.batch || '');
      setGuardianName(editingUser.guardianName || '');
      setGuardianPhone(editingUser.guardianPhone || '');
      setSubjects(editingUser.subjects?.join(', ') || '');
      setCustomMonthlyFee(editingUser.customMonthlyFee != null ? String(editingUser.customMonthlyFee) : '');
      setTeacherMonthlyFee(editingUser.teacherMonthlyFee != null ? String(editingUser.teacherMonthlyFee) : '');
      setCanEditFee(editingUser.canEditFee);
    } else {
      const nextRole = actor.role === 'teacher' ? 'student' : defaultRole;
      const defaultBranchId =
        actor.role === 'teacher'
          ? (actorBranchIds[0] || '')
          : (activeBranches[0]?.id || '');
      setRole(nextRole);
      const prefix = nextRole === 'student' ? 'RCC-STU' : nextRole === 'teacher' ? 'RCC-TCH' : nextRole === 'head_teacher' ? 'RCC-HT' : 'RCC-CEO';
      setUserId(`${prefix}-${Math.floor(2000 + Math.random() * 7999)}`);
      setName('');
      setPin(String(Math.floor(1000 + Math.random() * 9000)));
      setBranchId(defaultBranchId);
      setSelectedBranchIds(defaultBranchId ? [defaultBranchId] : []);
      setPhone('');
      setBatch('');
      setGuardianName('');
      setGuardianPhone('');
      setSubjects('');
      setCustomMonthlyFee('');
      setTeacherMonthlyFee(nextRole === 'teacher' ? '15000' : '');
      setCanEditFee(nextRole === 'head_teacher');
    }
  }, [open, editingUser, defaultRole, actor.role, actor.branchId]);

  const toggleTeacherBranch = (id: string) => {
    setErr('');
    setSelectedBranchIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');

    if (role === 'teacher' && selectedBranchIds.length === 0) {
      setErr('Select at least one branch for this teacher.');
      return;
    }
    if (role === 'student' && !branchId) {
      setErr('Select a branch for this student.');
      return;
    }

    setBusy(true);
    try {
      const parsedSubjects = subjects
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const resolvedBranchId =
        role === 'ceo' || role === 'head_teacher'
          ? null
          : role === 'teacher'
            ? selectedBranchIds[0]
            : branchId;
      const resolvedBranchIds = role === 'teacher' ? selectedBranchIds : undefined;

      if (editingUser) {
        await updateUserProfile(editingUser.id, {
          name: name.trim(),
          phone: phone.trim(),
          branchId: resolvedBranchId,
          ...(role === 'teacher' ? { branchIds: resolvedBranchIds } : {}),
          batch: batch.trim() || undefined,
          guardianName: guardianName.trim() || undefined,
          guardianPhone: guardianPhone.trim() || undefined,
          subjects: parsedSubjects,
          canEditFee: actor.role === 'ceo' || actor.role === 'head_teacher' ? canEditFee : editingUser.canEditFee
        });
        onSaved(`Updated ${name}`);
      } else {
        await createUserAccount({
          id: userId,
          name,
          role,
          pin,
          branchId: resolvedBranchId,
          branchIds: resolvedBranchIds,
          phone,
          batch,
          guardianName,
          guardianPhone,
          subjects: parsedSubjects,
          customMonthlyFee: customMonthlyFee ? Number(customMonthlyFee) : null,
          teacherMonthlyFee: teacherMonthlyFee ? Number(teacherMonthlyFee) : 0,
          canEditFee
        });
        onSaved(`Created ${ROLE_LABELS[role]} account ${userId}`);
      }
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to save user.');
    } finally {
      setBusy(false);
    }
  };

  const canAssignRole = actor.role === 'ceo' || actor.role === 'head_teacher';

  return (
    <GlassDialog
      open={open}
      onClose={onClose}
      wide
      title={editingUser ? `Edit ${ROLE_LABELS[editingUser.role]}` : `Add ${ROLE_LABELS[role]}`}
      subtitle="No account limits — add unlimited teachers and students dynamically."
    >
      <form onSubmit={handleSubmit}>
        <div className="form-row form-row-2">
          <div className="field">
            <label htmlFor="u-id">Coaching ID</label>
            <input
              id="u-id"
              className="input tabular"
              value={userId}
              disabled={Boolean(editingUser)}
              onChange={(e) => setUserId(e.target.value.toUpperCase())}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="u-role">Role</label>
            <select
              id="u-role"
              className="select"
              value={role}
              disabled={Boolean(editingUser) || !canAssignRole}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="student">Student</option>
              <option value="teacher">Teacher</option>
              {actor.role === 'ceo' && <option value="head_teacher">Head Teacher</option>}
              {actor.role === 'ceo' && <option value="ceo">CEO / Founder</option>}
            </select>
          </div>
        </div>

        <div className="form-row form-row-2">
          <div className="field">
            <label htmlFor="u-name">Full Name</label>
            <input id="u-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Enter full name" />
          </div>
          <div className="field">
            <label htmlFor="u-phone">Phone Number</label>
            <input id="u-phone" type="tel" className="input tabular" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
          </div>
        </div>

        {!editingUser && (
          <div className="field">
            <label htmlFor="u-pin">Initial Security PIN (4–8 digits)</label>
            <input
              id="u-pin"
              className="input tabular"
              inputMode="numeric"
              pattern="\d{4,8}"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
              required
            />
            <span className="field-hint">Share this ID &amp; PIN with the user. They can sign in without email.</span>
          </div>
        )}

        {role === 'teacher' && (
          <fieldset className="branch-fieldset">
            <legend>Assigned Branches (select one or more)</legend>
            {teacherBranchOptions.length === 0 ? (
              <p className="field-hint">No active branches found. Create a branch first.</p>
            ) : (
              <>
                <div className="branch-checkbox-grid">
                  {teacherBranchOptions.map((b) => {
                    const checked = selectedBranchIds.includes(b.id);
                    return (
                      <label key={b.id} className="branch-checkbox-card">
                        <input
                          type="checkbox"
                          name="teacherBranches"
                          value={b.id}
                          checked={checked}
                          onChange={() => toggleTeacherBranch(b.id)}
                        />
                        <span className="branch-checkbox-meta">
                          <span className="branch-checkbox-title">
                            <span>{b.name}</span>
                            <span className="badge badge-neutral">{b.code}</span>
                            {b.status === 'closed' && (
                              <span className="badge badge-warning">Closed</span>
                            )}
                          </span>
                          <span className="branch-checkbox-sub">
                            Default ₹{b.monthlyFeeDefault}/mo
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                <span className="field-hint" style={{ display: 'block', marginTop: '0.4rem' }}>
                  {selectedBranchIds.length === 0
                    ? 'Select at least one branch.'
                    : `${selectedBranchIds.length} branch${selectedBranchIds.length === 1 ? '' : 'es'} selected — teacher can view, manage, and take attendance across all selected branches.`}
                </span>
              </>
            )}
          </fieldset>
        )}

        {role === 'student' && (
          <div className="field">
            <label htmlFor="u-branch">Assigned Branch</label>
            <select
              id="u-branch"
              className="select"
              value={branchId}
              disabled={actor.role === 'teacher' && studentBranchOptions.length <= 1}
              onChange={(e) => setBranchId(e.target.value)}
              required
            >
              <option value="">Select branch…</option>
              {studentBranchOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code}) — Default ₹{b.monthlyFeeDefault}/mo
                </option>
              ))}
            </select>
          </div>
        )}

        {role === 'student' && (
          <>
            <div className="form-row form-row-2">
              <div className="field">
                <label htmlFor="u-batch">Class / Batch</label>
                <input id="u-batch" className="input" value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="e.g., Class 10 — Science" />
              </div>
              {!editingUser && (
                <div className="field">
                  <label htmlFor="u-stufee">Custom Monthly Fee (₹, optional)</label>
                  <input id="u-stufee" type="number" min="0" className="input tabular" value={customMonthlyFee} onChange={(e) => setCustomMonthlyFee(e.target.value)} placeholder="Blank = branch default" />
                </div>
              )}
            </div>
            <div className="form-row form-row-2">
              <div className="field">
                <label htmlFor="u-gname">Guardian Name</label>
                <input id="u-gname" className="input" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} placeholder="Parent / Guardian" />
              </div>
              <div className="field">
                <label htmlFor="u-gphone">Guardian Phone</label>
                <input id="u-gphone" type="tel" className="input tabular" value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} placeholder="Emergency contact" />
              </div>
            </div>
          </>
        )}

        {(role === 'teacher' || role === 'head_teacher') && (
          <>
            <div className="form-row form-row-2">
              <div className="field">
                <label htmlFor="u-subjects">Subjects (comma-separated)</label>
                <input id="u-subjects" className="input" value={subjects} onChange={(e) => setSubjects(e.target.value)} placeholder="Physics, Math" />
              </div>
              {!editingUser && (
                <div className="field">
                  <label htmlFor="u-tchfee">Monthly Fee / Stipend (₹)</label>
                  <input id="u-tchfee" type="number" min="0" className="input tabular" value={teacherMonthlyFee} onChange={(e) => setTeacherMonthlyFee(e.target.value)} placeholder="e.g., 15000" />
                </div>
              )}
            </div>
            {(actor.role === 'ceo' || actor.role === 'head_teacher') && (
              <label className="switch-row" style={{ marginBottom: '0.75rem', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <ShieldCheck size={15} style={{ color: 'var(--accent)' }} />
                    Grant &ldquo;Edit Fee&rdquo; Permission
                  </div>
                  <div className="field-hint">Allows adjusting, discounting, or modifying individual fees with audit logs.</div>
                </div>
                <input
                  type="checkbox"
                  className="switch-input"
                  checked={canEditFee}
                  onChange={(e) => setCanEditFee(e.target.checked)}
                />
              </label>
            )}
          </>
        )}

        {err && <p className="field-error" role="alert">{err}</p>}
        <div className="dialog-footer">
          <button type="button" className="btn btn-glass" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : editingUser ? 'Save Changes' : 'Create Account'}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
}

// ── Reset PIN Modal ─────────────────────────────────────────────
export function ResetPinModal({
  open,
  user,
  onClose,
  onSaved
}: {
  open: boolean;
  user: AppUser | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) {
      setNewPin('');
      setErr('');
    }
  }, [open]);

  if (!user) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await resetUserPin(user.id, newPin);
      onSaved(`PIN updated for ${user.name} (${user.id})`);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to reset PIN.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassDialog open={open} onClose={onClose} title="Reset Security PIN" subtitle={`${user.name} · ${user.id}`}>
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="reset-pin-input">New PIN (4–8 digits)</label>
          <input
            id="reset-pin-input"
            className="input tabular"
            inputMode="numeric"
            pattern="\d{4,8}"
            maxLength={8}
            placeholder="e.g., 5678"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            required
          />
        </div>
        {err && <p className="field-error" role="alert">{err}</p>}
        <div className="dialog-footer">
          <button type="button" className="btn btn-glass" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Updating…' : 'Update PIN'}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
}

// ── Manual Due Modal ────────────────────────────────────────────
export function ManualDueModal({
  open,
  actor,
  students,
  preselectedStudentId,
  data,
  onClose,
  onSaved
}: {
  open: boolean;
  actor: AppUser;
  students: AppUser[];
  preselectedStudentId?: string;
  data: AppDataSnapshot;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [studentId, setStudentId] = useState('');
  const [category, setCategory] = useState<DueCategory>('exam_fee');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [month, setMonth] = useState(getCurrentMonthKey());
  const [dueDate, setDueDate] = useState(`${getCurrentMonthKey()}-20`);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setStudentId(preselectedStudentId || students[0]?.id || '');
    setCategory('exam_fee');
    setTitle('');
    setAmount('');
    const m = getCurrentMonthKey();
    setMonth(m);
    setDueDate(`${m}-20`);
    setNotes('');
    setErr('');
  }, [open, preselectedStudentId, students]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await addManualDue(
        { studentId, title, category, amount: Number(amount), month, dueDate, notes },
        actor,
        data
      );
      onSaved(`Added "${title}" (₹${amount})`);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to add due.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassDialog
      open={open}
      onClose={onClose}
      title="Add Manual Due"
      subtitle="Create custom charges like exam fees, late fines, or special charges."
    >
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="md-student">Student</label>
          <select id="md-student" className="select" value={studentId} onChange={(e) => setStudentId(e.target.value)} required disabled={students.length === 0}>
            {students.length === 0 ? (
              <option value="">No students added yet — add a student first</option>
            ) : (
              students.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
              ))
            )}
          </select>
        </div>
        <div className="form-row form-row-2">
          <div className="field">
            <label htmlFor="md-cat">Category</label>
            <select id="md-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value as DueCategory)}>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="md-amt">Amount (₹)</label>
            <input id="md-amt" type="number" min="1" step="1" className="input tabular" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g., 350" required />
          </div>
        </div>
        <div className="field">
          <label htmlFor="md-title">Due Title</label>
          <input id="md-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Annual Mock Test Fee" required />
        </div>
        <div className="form-row form-row-2">
          <div className="field">
            <label htmlFor="md-month">Billing Month</label>
            <input id="md-month" type="month" className="input tabular" value={month} onChange={(e) => setMonth(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="md-date">Due Date</label>
            <input id="md-date" type="date" className="input tabular" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          </div>
        </div>
        <div className="field">
          <label htmlFor="md-notes">Notes (optional)</label>
          <textarea id="md-notes" className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add details visible to the student" />
        </div>
        {err && <p className="field-error" role="alert">{err}</p>}
        <div className="dialog-footer">
          <button type="button" className="btn btn-glass" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Adding…' : 'Add Custom Due'}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
}

// ── Dedicated "Edit Fee" Modal (Student Dues, Base Fee & Teacher Fee) ──
export type EditFeeTarget =
  | { kind: 'due'; due: Due }
  | { kind: 'student_base'; user: AppUser; branchDefault: number }
  | { kind: 'teacher_fee'; user: AppUser };

export function EditFeeModal({
  open,
  target,
  actor,
  onClose,
  onSaved
}: {
  open: boolean;
  target: EditFeeTarget | null;
  actor: AppUser;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [useBranchDefault, setUseBranchDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open || !target) return;
    setErr('');
    setReason('');
    if (target.kind === 'due') {
      setAmount(String(target.due.amount));
      setUseBranchDefault(false);
    } else if (target.kind === 'student_base') {
      const hasCustom = target.user.customMonthlyFee != null && target.user.customMonthlyFee > 0;
      setAmount(String(hasCustom ? target.user.customMonthlyFee : target.branchDefault));
      setUseBranchDefault(!hasCustom);
    } else {
      setAmount(String(target.user.teacherMonthlyFee ?? 0));
      setUseBranchDefault(false);
    }
  }, [open, target]);

  if (!target) return null;

  const currentVal =
    target.kind === 'due'
      ? target.due.amount
      : target.kind === 'student_base'
        ? target.user.customMonthlyFee ?? target.branchDefault
        : target.user.teacherMonthlyFee ?? 0;

  const previewVal =
    target.kind === 'student_base' && useBranchDefault ? target.branchDefault : Number(amount || 0);
  const delta = previewVal - currentVal;

  const heading =
    target.kind === 'due'
      ? 'Edit Fee Amount'
      : target.kind === 'student_base'
        ? 'Edit Student Monthly Fee'
        : 'Edit Teacher Monthly Fee';

  const subtitle =
    target.kind === 'due'
      ? `${target.due.studentName} · ${target.due.title}`
      : `${target.user.name} (${target.user.id})`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (target.kind === 'due') {
        await editStudentDueFee(target.due, Number(amount), reason, actor);
        onSaved(`Fee updated to ${formatINR(Number(amount))}`);
      } else if (target.kind === 'student_base') {
        await editUserRecurringFee(
          target.user,
          useBranchDefault ? null : Number(amount),
          reason,
          actor,
          target.branchDefault
        );
        onSaved(`Updated recurring monthly fee for ${target.user.name}`);
      } else {
        await editUserRecurringFee(target.user, Number(amount), reason, actor);
        onSaved(`Updated monthly fee for ${target.user.name}`);
      }
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to update fee.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassDialog open={open} onClose={onClose} title={heading} subtitle={subtitle}>
      <form onSubmit={handleSubmit}>
        <div className="glass-subcard flex-between" style={{ marginBottom: '1rem' }}>
          <div>
            <div className="record-meta">Current Amount</div>
            <div className="amount-primary tabular">{formatINR(currentVal)}</div>
          </div>
          <div style={{ textAlign: 'end' }}>
            <div className="record-meta">Adjustment</div>
            <div
              className={`amount-primary tabular ${delta < 0 ? 'text-success' : delta > 0 ? 'text-warning' : 'text-muted'}`}
            >
              {delta === 0 ? 'No change' : `${delta > 0 ? '+' : '−'}${formatINR(Math.abs(delta))}`}
            </div>
          </div>
        </div>

        {target.kind === 'student_base' && (
          <label className="switch-row" style={{ marginBottom: '0.9rem', cursor: 'pointer' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>Use Branch Default ({formatINR(target.branchDefault)})</div>
              <div className="field-hint">Turn off to set an individual discounted or custom rate.</div>
            </div>
            <input
              type="checkbox"
              className="switch-input"
              checked={useBranchDefault}
              onChange={(e) => {
                setUseBranchDefault(e.target.checked);
                if (e.target.checked) setAmount(String(target.branchDefault));
              }}
            />
          </label>
        )}

        <div className="field">
          <label htmlFor="ef-amt">New Amount (₹)</label>
          <input
            id="ef-amt"
            type="number"
            min={target.kind === 'due' ? target.due.paidAmount : 0}
            step="1"
            className="input tabular"
            disabled={target.kind === 'student_base' && useBranchDefault}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          {target.kind === 'due' && (
            <span className="field-hint">
              {target.due.paidAmount > 0
                ? `Minimum ₹${target.due.paidAmount} (already paid). Original: ${formatINR(target.due.originalAmount)}.`
                : `Set to 0 to waive this due completely. Original amount: ${formatINR(target.due.originalAmount)}.`}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="ef-reason">Reason for Fee Edit (recorded in audit log)</label>
          <textarea
            id="ef-reason"
            className="textarea"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Merit scholarship discount, sibling concession, or faculty increment"
            required
          />
        </div>

        {err && <p className="field-error" role="alert">{err}</p>}
        <div className="dialog-footer">
          <button type="button" className="btn btn-glass" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Edit3 size={15} />
            {busy ? 'Saving…' : 'Apply Fee Edit'}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
}

// ── Record Payment Modal ────────────────────────────────────────
export function RecordPaymentModal({
  open,
  due,
  actor,
  onClose,
  onRecorded
}: {
  open: boolean;
  due: Due | null;
  actor: AppUser;
  onClose: () => void;
  onRecorded: (payment: Payment) => void;
}) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open || !due) return;
    setAmount(String(Math.max(0, due.amount - due.paidAmount)));
    setMethod('upi');
    setReference('');
    setNotes('');
    setErr('');
  }, [open, due]);

  if (!due) return null;
  const remaining = Math.max(0, due.amount - due.paidAmount);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const payment = await recordPayment(due, Number(amount), method, actor, reference, notes);
      onRecorded(payment);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to record payment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassDialog open={open} onClose={onClose} title="Collect Payment" subtitle={`${due.studentName} · ${due.title}`}>
      <form onSubmit={handleSubmit}>
        <div className="glass-subcard flex-between" style={{ marginBottom: '1rem' }}>
          <span className="record-meta">Balance Remaining</span>
          <strong className="amount-primary tabular text-danger">{formatINR(remaining)}</strong>
        </div>

        <div className="form-row form-row-2">
          <div className="field">
            <label htmlFor="pay-amt">Amount Received (₹)</label>
            <input
              id="pay-amt"
              type="number"
              min="1"
              max={remaining}
              step="1"
              className="input tabular"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="pay-method">Payment Method</label>
            <select id="pay-method" className="select" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="pay-ref">UTR / Reference (optional)</label>
          <input id="pay-ref" className="input tabular" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g., UPI transaction ID" />
        </div>

        <div className="field">
          <label htmlFor="pay-notes">Notes (optional)</label>
          <input id="pay-notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Partial installment, late waiver, etc." />
        </div>

        {err && <p className="field-error" role="alert">{err}</p>}
        <div className="dialog-footer">
          <button type="button" className="btn btn-glass" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <IndianRupee size={15} />
            {busy ? 'Recording…' : `Record ${formatINR(Number(amount || 0))}`}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
}

// ── Printable / Shareable Fee Receipt Modal ─────────────────────
export function ReceiptModal({
  open,
  payment,
  centreName,
  onClose,
  onCopied
}: {
  open: boolean;
  payment: Payment | null;
  centreName: string;
  onClose: () => void;
  onCopied: () => void;
}) {
  if (!payment) return null;

  const copySummary = async () => {
    const text = [
      `${centreName} — Fee Receipt`,
      `Receipt No: ${payment.receiptNo}`,
      `Student: ${payment.studentName} (${payment.studentId})`,
      `Branch: ${payment.branchName}`,
      `Item: ${payment.dueTitle}`,
      `Amount Paid: ${formatINR(payment.amount)}`,
      `Method: ${PAYMENT_METHOD_LABELS[payment.method]}${payment.reference ? ` (${payment.reference})` : ''}`,
      `Date: ${formatDateTime(payment.collectedAt)}`,
      `Collected By: ${payment.collectedByName}`
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      onCopied();
    } catch {
      onCopied();
    }
  };

  return (
    <GlassDialog open={open} onClose={onClose} title="Payment Receipt" subtitle={payment.receiptNo}>
      <div className="receipt-sheet">
        <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
          <img src="/logo.png" alt="" className="logo-badge" style={{ width: 60, height: 60, borderRadius: 16, marginInline: 'auto', marginBottom: 8 }} />
          <div style={{ fontWeight: 800, fontSize: '1.08rem' }}>{centreName}</div>
          <div className="record-meta">Official Fee Payment Receipt</div>
          <div style={{ marginTop: 8 }}>
            <span className="badge badge-success">
              <CheckCircle2 size={13} /> Paid Successfully
            </span>
          </div>
        </div>
        <div className="receipt-row"><span className="text-muted">Receipt No</span><strong className="tabular">{payment.receiptNo}</strong></div>
        <div className="receipt-row"><span className="text-muted">Student</span><strong>{payment.studentName} ({payment.studentId})</strong></div>
        <div className="receipt-row"><span className="text-muted">Branch</span><strong>{payment.branchName}</strong></div>
        <div className="receipt-row"><span className="text-muted">Particulars</span><strong style={{ textAlign: 'end' }}>{payment.dueTitle}</strong></div>
        <div className="receipt-row"><span className="text-muted">Payment Mode</span><strong>{PAYMENT_METHOD_LABELS[payment.method]}</strong></div>
        {payment.reference && <div className="receipt-row"><span className="text-muted">Reference</span><strong className="tabular">{payment.reference}</strong></div>}
        <div className="receipt-row"><span className="text-muted">Date &amp; Time</span><strong className="tabular">{formatDateTime(payment.collectedAt)}</strong></div>
        <div className="receipt-row"><span className="text-muted">Collected By</span><strong>{payment.collectedByName}</strong></div>
        <div className="receipt-row" style={{ paddingTop: '0.8rem', borderTop: '1.5px solid var(--divider)' }}>
          <span style={{ fontWeight: 700 }}>Amount Paid</span>
          <strong className="amount-primary tabular text-success">{formatINR(payment.amount)}</strong>
        </div>
      </div>

      <div className="dialog-footer no-print">
        <button type="button" className="btn btn-glass" onClick={copySummary}>
          <Copy size={15} />
          Copy Summary
        </button>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <Printer size={15} />
          Print / Save PDF
        </button>
      </div>
    </GlassDialog>
  );
}

// ── Trigger Monthly Auto-Due Generation Modal ───────────────────
export function AutoDueRunModal({
  open,
  actor,
  onClose,
  onComplete
}: {
  open: boolean;
  actor: AppUser;
  onClose: () => void;
  onComplete: (log: DueGenerationLog) => void;
}) {
  const [month, setMonth] = useState(getCurrentMonthKey());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) {
      setErr('');
    }
  }, [open]);

  const handleRun = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const log = await runMonthlyDueGeneration(month, actor);
      onComplete(log);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to generate monthly dues.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassDialog
      open={open}
      onClose={onClose}
      title="Run Monthly Auto-Due Batch"
      subtitle="Idempotent billing — students already billed for this month are automatically skipped."
    >
      <form onSubmit={handleRun}>
        <div className="glass-subcard" style={{ marginBottom: '1rem' }}>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Generates monthly tuition dues for all active students in active branches directly into your live Firestore database. Already-billed students and closed branches are skipped automatically.
          </p>
        </div>
        <div className="field">
          <label htmlFor="auto-due-month">Target Billing Month</label>
          <input id="auto-due-month" type="month" className="input tabular" value={month} onChange={(e) => setMonth(e.target.value)} required />
          <span className="field-hint">Will generate tuition dues for {formatMonthLabel(month)}.</span>
        </div>
        {err && <p className="field-error" role="alert">{err}</p>}
        <div className="dialog-footer">
          <button type="button" className="btn btn-glass" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <CalendarClock size={16} />
            {busy ? 'Generating…' : 'Generate Monthly Dues'}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
}
