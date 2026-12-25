import { useState } from 'react';
import {
  CalendarClock,
  Edit3,
  History,
  IndianRupee,
  Plus,
  Receipt,
  Search
} from 'lucide-react';
import type { AppDataSnapshot, AppUser, Due, DueStatus, Payment } from '../types/models';
import { CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from '../types/models';
import { formatDate, formatDateTime, formatINR, userHasBranchAccess } from '../lib/format';

interface FeesPageProps {
  user: AppUser;
  data: AppDataSnapshot;
  selectedBranchId: string;
  onOpenManualDue: () => void;
  onOpenAutoDue: () => void;
  onOpenEditDue: (due: Due) => void;
  onOpenPay: (due: Due) => void;
  onOpenReceipt: (payment: Payment) => void;
}

type FeeSubTab = 'dues' | 'payments' | 'edits';

export function FeesPage({
  user,
  data,
  selectedBranchId,
  onOpenManualDue,
  onOpenAutoDue,
  onOpenEditDue,
  onOpenPay,
  onOpenReceipt
}: FeesPageProps) {
  const [subTab, setSubTab] = useState<FeeSubTab>('dues');
  const [statusFilter, setStatusFilter] = useState<'all' | DueStatus>('all');
  const [q, setQ] = useState('');

  const isStudent = user.role === 'student';
  const isGlobal = user.role === 'ceo' || user.role === 'head_teacher';
  const canEditFee = user.role === 'ceo' || user.canEditFee;
  const needle = q.trim().toLowerCase();

  const dues = data.dues.filter((d) => {
    if (isStudent && d.studentId !== user.id) return false;
    if (!isStudent && !userHasBranchAccess(user, d.branchId)) return false;
    if (!isStudent && selectedBranchId !== 'ALL' && d.branchId !== selectedBranchId) return false;
    if (statusFilter !== 'all' && d.status !== statusFilter) return false;
    if (!needle) return true;
    return (
      d.studentName.toLowerCase().includes(needle) ||
      d.studentId.toLowerCase().includes(needle) ||
      d.title.toLowerCase().includes(needle) ||
      d.month.includes(needle)
    );
  });

  const payments = data.payments.filter((p) => {
    if (isStudent && p.studentId !== user.id) return false;
    if (!isStudent && !userHasBranchAccess(user, p.branchId)) return false;
    if (!isStudent && selectedBranchId !== 'ALL' && p.branchId !== selectedBranchId) return false;
    if (!needle) return true;
    return (
      p.studentName.toLowerCase().includes(needle) ||
      p.receiptNo.toLowerCase().includes(needle) ||
      p.dueTitle.toLowerCase().includes(needle)
    );
  });

  const edits = data.feeEditLogs.filter((l) => {
    if (isStudent) return false;
    if (l.branchId && !userHasBranchAccess(user, l.branchId)) return false;
    if (selectedBranchId !== 'ALL' && l.branchId && l.branchId !== selectedBranchId) return false;
    if (!needle) return true;
    return l.targetName.toLowerCase().includes(needle) || l.reason.toLowerCase().includes(needle);
  });

  return (
    <>
      <section className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1}>
            {isStudent ? 'My Fees & Receipts' : 'Fee & Due Ledger'}
          </h1>
          <p>
            {isStudent
              ? 'View your monthly tuition dues, custom charges, discounts, and payment receipts.'
              : 'Track auto-generated monthly dues, add custom charges, edit fees, and issue receipts.'}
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

      <div className="glass-card toolbar">
        <div className="toolbar toolbar-row">
          <div className="chip-scroller" role="group" aria-label="Ledger section">
            <button type="button" className={`chip ${subTab === 'dues' ? 'active' : ''}`} aria-pressed={subTab === 'dues'} onClick={() => setSubTab('dues')}>
              Dues ({dues.length})
            </button>
            <button type="button" className={`chip ${subTab === 'payments' ? 'active' : ''}`} aria-pressed={subTab === 'payments'} onClick={() => setSubTab('payments')}>
              Receipts ({payments.length})
            </button>
            {!isStudent && (
              <button type="button" className={`chip ${subTab === 'edits' ? 'active' : ''}`} aria-pressed={subTab === 'edits'} onClick={() => setSubTab('edits')}>
                Fee Edit Log ({edits.length})
              </button>
            )}
          </div>

          <search className="toolbar-search">
            <div className="input-icon-left">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                className="input"
                style={{ minHeight: 42 }}
                placeholder="Search student, title, receipt…"
                aria-label="Search fee ledger"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </search>
        </div>

        {subTab === 'dues' && (
          <div className="chip-scroller" role="group" aria-label="Filter due status">
            {(['all', 'unpaid', 'partial', 'paid', 'waived'] as const).map((s) => (
              <button
                key={s}
                type="button"
                className={`chip ${statusFilter === s ? 'active' : ''}`}
                aria-pressed={statusFilter === s}
                onClick={() => setStatusFilter(s)}
              >
                {s === 'all' ? 'All Statuses' : s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'dues' && (
        <div className="cards-grid cards-grid-2">
          {dues.length === 0 ? (
            <div className="glass-card empty-state" style={{ gridColumn: '1 / -1' }}>
              <IndianRupee size={28} />
              <p>No dues match your current filters.</p>
            </div>
          ) : (
            dues.map((due) => {
              const remaining = Math.max(0, due.amount - due.paidAmount);
              const badgeCls =
                due.status === 'paid'
                  ? 'badge-success'
                  : due.status === 'partial'
                    ? 'badge-warning'
                    : due.status === 'waived'
                      ? 'badge-neutral'
                      : 'badge-danger';
              const discounted = due.amount < due.originalAmount;
              return (
                <article key={due.id} className="glass-card record-card">
                  <div className="record-head">
                    <div style={{ minWidth: 0 }}>
                      <div className="flex-row" style={{ marginBottom: 4 }}>
                        <span className={`badge ${badgeCls}`}>
                          {due.status[0].toUpperCase() + due.status.slice(1)}
                        </span>
                        <span className="badge badge-info">
                          {due.type === 'auto_monthly' ? 'Auto Monthly' : CATEGORY_LABELS[due.category]}
                        </span>
                      </div>
                      <div className="record-title">{due.title}</div>
                      <div className="record-meta">
                        {isStudent ? due.branchName : `${due.studentName} (${due.studentId}) · ${due.branchName}`}
                      </div>
                      <div className="record-meta">Due {formatDate(due.dueDate)}</div>
                    </div>

                    <div className="record-amount">
                      <div className="amount-primary">{formatINR(due.amount)}</div>
                      {discounted && (
                        <div className="amount-sub" style={{ textDecoration: 'line-through' }}>
                          {formatINR(due.originalAmount)}
                        </div>
                      )}
                      {due.paidAmount > 0 && remaining > 0 && (
                        <div className="amount-sub text-danger">Bal {formatINR(remaining)}</div>
                      )}
                    </div>
                  </div>

                  {due.lastEditReason && (
                    <div className="glass-subcard record-meta" style={{ padding: '0.5rem 0.7rem' }}>
                      <strong style={{ color: 'var(--text-secondary)' }}>Fee Edited:</strong> {due.lastEditReason} ({due.lastEditedByName})
                    </div>
                  )}

                  {!isStudent && (
                    <div className="record-actions">
                      {remaining > 0 && due.status !== 'waived' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenPay(due)}>
                          <IndianRupee size={14} />
                          Collect {formatINR(remaining)}
                        </button>
                      )}
                      {canEditFee && (due.status === 'unpaid' || due.status === 'partial') && (
                        <button type="button" className="btn btn-glass btn-sm" onClick={() => onOpenEditDue(due)}>
                          <Edit3 size={14} />
                          Edit Fee
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {subTab === 'payments' && (
        <div className="cards-grid cards-grid-2">
          {payments.length === 0 ? (
            <div className="glass-card empty-state" style={{ gridColumn: '1 / -1' }}>
              <Receipt size={28} />
              <p>No payment receipts found.</p>
            </div>
          ) : (
            payments.map((pay) => (
              <article key={pay.id} className="glass-card record-card">
                <div className="record-head">
                  <div style={{ minWidth: 0 }}>
                    <span className="badge badge-success" style={{ marginBottom: 4 }}>{PAYMENT_METHOD_LABELS[pay.method]}</span>
                    <div className="record-title">{pay.dueTitle}</div>
                    <div className="record-meta">{pay.studentName} · {pay.receiptNo}</div>
                    <div className="record-meta">{formatDateTime(pay.collectedAt)}</div>
                  </div>
                  <div className="record-amount">
                    <div className="amount-primary text-success">{formatINR(pay.amount)}</div>
                    <div className="amount-sub">{pay.branchName}</div>
                  </div>
                </div>
                <div className="record-actions">
                  <button type="button" className="btn btn-glass btn-sm" onClick={() => onOpenReceipt(pay)}>
                    <Receipt size={14} />
                    View / Print Receipt
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {subTab === 'edits' && !isStudent && (
        <div className="list-stack">
          {edits.length === 0 ? (
            <div className="glass-card empty-state">
              <History size={28} />
              <p>No fee adjustment logs recorded yet.</p>
            </div>
          ) : (
            edits.map((log) => {
              const diff = log.newAmount - log.oldAmount;
              return (
                <article key={log.id} className="glass-card record-head" style={{ flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="flex-row" style={{ marginBottom: 4 }}>
                      <span className="badge badge-accent">
                        {log.targetType === 'teacher_fee'
                          ? 'Teacher Fee'
                          : log.targetType === 'student_base_fee'
                            ? 'Base Monthly Fee'
                            : 'Student Due'}
                      </span>
                      <span className="record-meta">{formatDateTime(log.editedAt)}</span>
                    </div>
                    <div className="record-title">{log.targetName}</div>
                    <div className="record-meta">
                      Reason: {log.reason} · By {log.editedByName}
                    </div>
                  </div>
                  <div className="record-amount">
                    <div className="amount-primary tabular">
                      {formatINR(log.oldAmount)} → {formatINR(log.newAmount)}
                    </div>
                    <div className={`amount-sub ${diff < 0 ? 'text-success' : 'text-warning'}`}>
                      {diff > 0 ? `+${formatINR(diff)}` : `−${formatINR(Math.abs(diff))}`}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </>
  );
}
