import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Save,
  Search,
  UserCheck,
  Users,
  XCircle
} from 'lucide-react';
import type {
  AppDataSnapshot,
  AppUser,
  AttendanceRecord,
  AttendanceScope,
  AttendanceStatus,
  ToastMessage
} from '../types/models';
import { ROLE_LABELS } from '../types/models';
import { ATTENDANCE_COPY, type AttendanceLang } from '../lib/attendanceI18n';
import { saveAttendanceBatch, subscribeAttendanceForDate } from '../lib/dataService';
import {
  formatDateTime,
  getInitials,
  getLocalTodayDate,
  getUserBranchIds,
  shiftLocalDate,
  userHasBranchAccess
} from '../lib/format';

const LANG_STORAGE_KEY = 'rcc_attendance_lang';

function resolveInitialLang(): AttendanceLang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'bn') return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

interface AttendancePageProps {
  user: AppUser;
  data: AppDataSnapshot;
  selectedBranchId: string;
  onToast: (title: string, tone?: ToastMessage['tone'], detail?: string) => void;
}

export function AttendancePage({
  user,
  data,
  selectedBranchId,
  onToast
}: AttendancePageProps) {
  const isAdmin = user.role === 'ceo' || user.role === 'head_teacher';
  const [lang, setLang] = useState<AttendanceLang>(resolveInitialLang);
  const [scope, setScope] = useState<AttendanceScope>('students');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalTodayDate);
  const [searchQuery, setSearchQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState('ALL');

  const [savedMap, setSavedMap] = useState<Record<string, AttendanceRecord>>({});
  const [draftMap, setDraftMap] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  // Strict RBAC guard: non-admins can NEVER switch to or view teacher attendance.
  const effectiveScope: AttendanceScope = isAdmin ? scope : 'students';
  const assignedBranchIds = useMemo(() => getUserBranchIds(user), [user]);
  const showBranchLabel = isAdmin || assignedBranchIds.length > 1;
  const copy = ATTENDANCE_COPY[lang];
  const today = getLocalTodayDate();

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  // Reset unsaved drafts and batch filter when switching date or scope.
  useEffect(() => {
    setDraftMap({});
    setBatchFilter('ALL');
  }, [selectedDate, effectiveScope]);

  // Real-time subscription for selected date & role-guarded scope.
  useEffect(() => {
    if (user.role === 'student') return;
    setLoading(true);
    setLoadError('');

    const unsub = subscribeAttendanceForDate(
      effectiveScope,
      selectedDate,
      user,
      (records) => {
        setSavedMap(records);
        setLoading(false);
      },
      (errMsg) => {
        setLoadError(errMsg);
        setLoading(false);
      }
    );

    return unsub;
  }, [effectiveScope, selectedDate, user]);

  const branchMap = useMemo(
    () => new Map(data.branches.map((b) => [b.id, b])),
    [data.branches]
  );

  // Load people from existing Firestore `users` records (zero duplication).
  const roster = useMemo(() => {
    return data.users
      .filter((u) => {
        if (u.status !== 'active') return false;
        if (effectiveScope === 'students') {
          if (u.role !== 'student') return false;
          if (!userHasBranchAccess(user, u.branchId)) return false;
          if (selectedBranchId !== 'ALL' && u.branchId !== selectedBranchId) return false;
          return true;
        }
        // Teacher attendance (Admins only)
        if (u.role !== 'teacher' && u.role !== 'head_teacher') return false;
        if (selectedBranchId !== 'ALL') {
          const teacherBranches = getUserBranchIds(u);
          if (!teacherBranches.includes(selectedBranchId)) return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.users, effectiveScope, selectedBranchId, user]);

  const batchOptions = useMemo(() => {
    if (effectiveScope !== 'students') return [];
    const set = new Set<string>();
    roster.forEach((s) => {
      const label = s.batch?.trim();
      if (label) set.add(label);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [roster, effectiveScope]);

  const needle = searchQuery.trim().toLowerCase();

  const filteredRoster = useMemo(() => {
    return roster.filter((person) => {
      if (effectiveScope === 'students' && batchFilter !== 'ALL') {
        if ((person.batch?.trim() || '') !== batchFilter) return false;
      }
      if (!needle) return true;
      return (
        person.name.toLowerCase().includes(needle) ||
        person.id.toLowerCase().includes(needle) ||
        (person.batch || '').toLowerCase().includes(needle) ||
        (person.subjects || []).some((sub) => sub.toLowerCase().includes(needle))
      );
    });
  }, [roster, effectiveScope, batchFilter, needle]);

  const getEffectiveStatus = (personId: string): AttendanceStatus | null => {
    return draftMap[personId] ?? savedMap[personId]?.status ?? null;
  };

  // Daily summary counts computed live from the visible list.
  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let unmarked = 0;
    for (const person of filteredRoster) {
      const st = draftMap[person.id] ?? savedMap[person.id]?.status ?? null;
      if (st === 'present') present++;
      else if (st === 'absent') absent++;
      else if (st === 'late') late++;
      else unmarked++;
    }
    return {
      total: filteredRoster.length,
      present,
      absent,
      late,
      unmarked
    };
  }, [filteredRoster, draftMap, savedMap]);

  // Identify rows whose status differs from the last saved Firestore value.
  const dirtyEntries = useMemo(() => {
    const entries: Array<{ target: AppUser; status: AttendanceStatus }> = [];
    for (const person of roster) {
      const draft = draftMap[person.id];
      if (!draft) continue;
      if (savedMap[person.id]?.status !== draft) {
        entries.push({ target: person, status: draft });
      }
    }
    return entries;
  }, [roster, draftMap, savedMap]);

  const handleSetStatus = (personId: string, status: AttendanceStatus) => {
    setDraftMap((prev) => {
      const next = { ...prev };
      if (savedMap[personId]?.status === status) {
        delete next[personId];
      } else {
        next[personId] = status;
      }
      return next;
    });
  };

  const handleMarkAllPresent = () => {
    if (filteredRoster.length === 0) return;
    setDraftMap((prev) => {
      const next = { ...prev };
      for (const person of filteredRoster) {
        if (savedMap[person.id]?.status === 'present') {
          delete next[person.id];
        } else {
          next[person.id] = 'present';
        }
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (dirtyEntries.length === 0) {
      onToast(copy.nothingToSave, 'info');
      return;
    }
    setSaving(true);
    try {
      const savedCount = await saveAttendanceBatch(
        effectiveScope,
        selectedDate,
        dirtyEntries,
        user
      );
      setDraftMap((prev) => {
        const next = { ...prev };
        for (const e of dirtyEntries) {
          delete next[e.target.id];
        }
        return next;
      });
      onToast(copy.saveSuccess(savedCount, selectedDate), 'success');
    } catch (err) {
      onToast(
        copy.saveError,
        'danger',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDateChange = (nextDate: string) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      setSelectedDate(nextDate);
    }
  };

  if (user.role === 'student') {
    return null;
  }

  const presentPct = summary.total > 0 ? Math.round((summary.present / summary.total) * 100) : 0;

  return (
    <div lang={lang} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1}>{copy.pageTitle}</h1>
          <p>{isAdmin ? copy.pageSubtitleAdmin : copy.pageSubtitleTeacher}</p>
        </div>

        <div className="header-actions">
          <div className="lang-toggle" role="group" aria-label={copy.langToggleLabel}>
            <button
              type="button"
              className="lang-toggle-btn"
              aria-pressed={lang === 'en'}
              onClick={() => setLang('en')}
            >
              EN
            </button>
            <button
              type="button"
              className="lang-toggle-btn"
              lang="bn"
              aria-pressed={lang === 'bn'}
              onClick={() => setLang('bn')}
            >
              বাংলা
            </button>
          </div>

          <button
            type="button"
            className="btn btn-glass btn-sm"
            disabled={loading || filteredRoster.length === 0 || saving}
            onClick={handleMarkAllPresent}
          >
            <CheckCheck size={16} aria-hidden="true" />
            <span>{copy.markAllPresent}</span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={saving || loading || dirtyEntries.length === 0}
            onClick={() => void handleSave()}
          >
            <Save size={16} aria-hidden="true" />
            <span>{saving ? copy.saving : copy.saveAttendance}</span>
            {dirtyEntries.length > 0 && !saving && (
              <span className="tabular">({dirtyEntries.length})</span>
            )}
          </button>
        </div>
      </section>

      {/* Role-Based Scope Tabs (Admins see both; Teachers see ONLY Student Attendance) */}
      {isAdmin && (
        <div className="chip-scroller" role="tablist" aria-label={copy.pageTitle}>
          <button
            type="button"
            role="tab"
            className={`chip ${effectiveScope === 'students' ? 'active' : ''}`}
            aria-selected={effectiveScope === 'students'}
            onClick={() => setScope('students')}
          >
            <Users size={15} aria-hidden="true" />
            <span>{copy.tabStudents}</span>
          </button>
          <button
            type="button"
            role="tab"
            className={`chip ${effectiveScope === 'teachers' ? 'active' : ''}`}
            aria-selected={effectiveScope === 'teachers'}
            onClick={() => setScope('teachers')}
          >
            <UserCheck size={15} aria-hidden="true" />
            <span>{copy.tabTeachers}</span>
          </button>
        </div>
      )}

      {/* Live Daily Summary Counter */}
      <section className="stats-grid" aria-label="Daily attendance summary">
        <article className="glass-card stat-card">
          <div className="stat-top">
            <span className="stat-label">{copy.summaryTotal}</span>
            <div className="stat-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <CalendarCheck size={18} aria-hidden="true" />
            </div>
          </div>
          <div className="stat-value">{summary.total}</div>
          <div className="stat-foot">
            {summary.unmarked > 0
              ? `${summary.unmarked} ${copy.summaryUnmarked}`
              : copy.allSynced}
          </div>
        </article>

        <article className="glass-card stat-card">
          <div className="stat-top">
            <span className="stat-label">{copy.summaryPresent}</span>
            <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
              <CheckCircle2 size={18} aria-hidden="true" />
            </div>
          </div>
          <div className="stat-value text-success">{summary.present}</div>
          <div className="stat-foot">{presentPct}%</div>
        </article>

        <article className="glass-card stat-card">
          <div className="stat-top">
            <span className="stat-label">{copy.summaryAbsent}</span>
            <div className="stat-icon" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
              <XCircle size={18} aria-hidden="true" />
            </div>
          </div>
          <div className="stat-value text-danger">{summary.absent}</div>
          <div className="stat-foot">{selectedDate}</div>
        </article>

        <article className="glass-card stat-card">
          <div className="stat-top">
            <span className="stat-label">{copy.summaryLate}</span>
            <div className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
              <Clock size={18} aria-hidden="true" />
            </div>
          </div>
          <div className="stat-value text-warning">{summary.late}</div>
          <div className="stat-foot">
            {dirtyEntries.length > 0 ? copy.unsavedChanges(dirtyEntries.length) : copy.allSynced}
          </div>
        </article>
      </section>

      {/* Date Picker, Search & Batch Filter Toolbar */}
      <section className="glass-card toolbar">
        <div
          className={`attendance-controls-grid ${effectiveScope === 'students' ? '' : 'attendance-controls-grid-no-batch'}`}
        >
          <div className="attendance-filter-field">
            <label htmlFor="att-date">{copy.dateLabel}</label>
            <div className="attendance-date-bar">
              <button
                type="button"
                className="btn btn-glass btn-icon-sm"
                style={{ minWidth: 40, minHeight: 44 }}
                aria-label={copy.prevDay}
                onClick={() => handleDateChange(shiftLocalDate(selectedDate, -1))}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <input
                id="att-date"
                type="date"
                className="input tabular attendance-date-input"
                value={selectedDate}
                onChange={(e) => handleDateChange(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-glass btn-icon-sm"
                style={{ minWidth: 40, minHeight: 44 }}
                aria-label={copy.nextDay}
                onClick={() => handleDateChange(shiftLocalDate(selectedDate, 1))}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              {selectedDate !== today && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ minHeight: 44 }}
                  onClick={() => setSelectedDate(today)}
                >
                  {copy.todayBtn}
                </button>
              )}
            </div>
          </div>

          <div className="attendance-filter-field">
            <label htmlFor="att-search">{copy.searchLabel}</label>
            <search>
              <div className="input-icon-left">
                <Search size={16} aria-hidden="true" />
                <input
                  id="att-search"
                  type="search"
                  className="input"
                  style={{ minHeight: 44 }}
                  placeholder={
                    effectiveScope === 'students'
                      ? copy.searchPlaceholderStudent
                      : copy.searchPlaceholderTeacher
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </search>
          </div>

          {effectiveScope === 'students' && (
            <div className="attendance-filter-field">
              <label htmlFor="att-batch">{copy.batchLabel}</label>
              <select
                id="att-batch"
                className="select"
                style={{ minHeight: 44 }}
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
              >
                <option value="ALL">{copy.allBatches}</option>
                {batchOptions.map((batch) => (
                  <option key={batch} value={batch}>
                    {batch}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Error State */}
      {loadError && (
        <div className="glass-card" role="alert" style={{ borderColor: 'var(--danger)' }}>
          <div className="field-error">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{copy.loadError} ({loadError})</span>
          </div>
        </div>
      )}

      {/* Loading / Empty / Attendance List */}
      {loading ? (
        <div className="glass-card empty-state" role="status" aria-live="polite">
          <div className="att-spinner" aria-hidden="true" />
          <p>{copy.loading}</p>
        </div>
      ) : roster.length === 0 ? (
        <div className="glass-card empty-state">
          <CalendarCheck size={30} aria-hidden="true" />
          <p>{effectiveScope === 'students' ? copy.emptyStudents : copy.emptyTeachers}</p>
        </div>
      ) : filteredRoster.length === 0 ? (
        <div className="glass-card empty-state">
          <Search size={28} aria-hidden="true" />
          <p>{copy.emptyFiltered}</p>
        </div>
      ) : (
        <>
          <div className="list-stack" role="list" aria-label={effectiveScope === 'students' ? copy.tabStudents : copy.tabTeachers}>
            {filteredRoster.map((person) => {
              const saved = savedMap[person.id];
              const status = getEffectiveStatus(person.id);
              const isDirty = draftMap[person.id] !== undefined && draftMap[person.id] !== saved?.status;
              const branchLabel =
                effectiveScope === 'students'
                  ? person.branchId
                    ? branchMap.get(person.branchId)?.name || person.branchId
                    : copy.allBranches
                  : getUserBranchIds(person)
                      .map((id) => branchMap.get(id)?.name || id)
                      .join(', ') || copy.allBranches;
              const avatarCls =
                status === 'present'
                  ? 'avatar-success'
                  : status === 'absent'
                    ? 'avatar-danger'
                    : status === 'late'
                      ? 'avatar-warning'
                      : '';

              return (
                <article
                  key={person.id}
                  role="listitem"
                  className={`glass-card attendance-row ${isDirty ? 'attendance-row-dirty' : ''}`}
                >
                  <div className="record-identity" style={{ flex: 1 }}>
                    <div className={`avatar ${avatarCls}`}>
                      {getInitials(person.name)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="flex-row" style={{ gap: '0.35rem' }}>
                        <span className="record-title">{person.name}</span>
                        {status === null && (
                          <span className="badge badge-neutral">{copy.statusNotMarked}</span>
                        )}
                        {isDirty && (
                          <span className="badge badge-accent">•</span>
                        )}
                      </div>
                      <div className="record-meta">
                        {person.id}
                        {' · '}
                        {effectiveScope === 'students'
                          ? person.batch?.trim() || copy.generalBatch
                          : `${ROLE_LABELS[person.role]}${person.subjects?.length ? ` · ${person.subjects.join(', ')}` : ''}`}
                        {showBranchLabel && (
                          <>
                            {' · '}
                            {branchLabel}
                          </>
                        )}
                      </div>
                      {saved && (
                        <div className="record-meta" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                          {copy.markedBy}: {saved.markedByName} ({saved.markedBy}) ·{' '}
                          {formatDateTime(saved.updatedAt)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    className="attendance-toggle-group"
                    role="group"
                    aria-label={`${person.name} — ${copy.pageTitle}`}
                  >
                    <button
                      type="button"
                      className="att-btn att-btn-present"
                      aria-pressed={status === 'present'}
                      onClick={() => handleSetStatus(person.id, 'present')}
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      <span>{copy.statusPresent}</span>
                    </button>
                    <button
                      type="button"
                      className="att-btn att-btn-absent"
                      aria-pressed={status === 'absent'}
                      onClick={() => handleSetStatus(person.id, 'absent')}
                    >
                      <XCircle size={15} aria-hidden="true" />
                      <span>{copy.statusAbsent}</span>
                    </button>
                    <button
                      type="button"
                      className="att-btn att-btn-late"
                      aria-pressed={status === 'late'}
                      onClick={() => handleSetStatus(person.id, 'late')}
                    >
                      <Clock size={15} aria-hidden="true" />
                      <span>{copy.statusLate}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredRoster.length > 4 && (
            <div className="glass-card flex-between" style={{ flexWrap: 'wrap' }}>
              <span className="record-meta">
                {dirtyEntries.length > 0
                  ? copy.unsavedChanges(dirtyEntries.length)
                  : copy.allSynced}
              </span>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving || dirtyEntries.length === 0}
                onClick={() => void handleSave()}
              >
                <Save size={16} aria-hidden="true" />
                <span>{saving ? copy.saving : copy.saveAttendance}</span>
                {dirtyEntries.length > 0 && !saving && (
                  <span className="tabular">({dirtyEntries.length})</span>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
