export function formatINR(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0
  }).format(Math.round(safe));
  return `${symbol}${formatted}`;
}

export function getCurrentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getLocalTodayDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function shiftLocalDate(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getLocalTodayDate();
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getNextMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric'
  }).format(new Date(y, m - 1, 1));
}

export function formatDate(isoOrDate: string): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate.length === 10 ? `${isoOrDate}T00:00:00` : isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(d);
}

export function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(d);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function normalizeUserId(raw: string): string {
  return raw.trim().toUpperCase();
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-4)}${rand}`;
}

export function generateReceiptNo(monthKey: string): string {
  const compact = monthKey.replace('-', '');
  const seq = Math.floor(1000 + Math.random() * 9000);
  return `RCC-REC-${compact}-${seq}`;
}

export function computeDueStatus(amount: number, paidAmount: number, currentStatus?: string): 'unpaid' | 'partial' | 'paid' | 'waived' {
  if (currentStatus === 'waived' || amount <= 0) return 'waived';
  if (paidAmount >= amount) return 'paid';
  if (paidAmount > 0) return 'partial';
  return 'unpaid';
}

export function withViewTransition(update: () => void, focusTargetId?: string): void {
  const runFocus = () => {
    if (!focusTargetId) return;
    requestAnimationFrame(() => {
      document.getElementById(focusTargetId)?.focus({ preventScroll: true });
    });
  };

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  if (typeof doc.startViewTransition !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    runFocus();
    return;
  }

  const transition = doc.startViewTransition(() => {
    update();
  });
  transition.finished.finally(runFocus);
}

/**
 * Returns a deduplicated list of assigned branch IDs for a user.
 * Uses `branchIds` when present, falling back cleanly to the legacy single `branchId` field.
 */
export function getUserBranchIds(
  user: { branchId?: string | null; branchIds?: string[] | null }
): string[] {
  const result: string[] = [];
  if (Array.isArray(user.branchIds)) {
    for (const raw of user.branchIds) {
      if (typeof raw === 'string') {
        const clean = raw.trim();
        if (clean && !result.includes(clean)) result.push(clean);
      }
    }
  }
  if (result.length === 0 && typeof user.branchId === 'string' && user.branchId.trim()) {
    result.push(user.branchId.trim());
  }
  return result;
}

/**
 * Checks whether a user has access to the given branchId.
 * CEO and Head Teacher have access to all branches; Teachers to all assigned branches.
 */
export function userHasBranchAccess(
  user: { role: string; branchId?: string | null; branchIds?: string[] | null },
  branchId: string | null | undefined
): boolean {
  if (user.role === 'ceo' || user.role === 'head_teacher') return true;
  if (!branchId) return false;
  return getUserBranchIds(user).includes(branchId);
}

