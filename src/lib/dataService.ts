import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  orderBy,
  limit,
  type Unsubscribe
} from 'firebase/firestore';
import { signInWithCustomToken, signOut, onAuthStateChanged } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import type {
  AppDataSnapshot,
  AppUser,
  Branch,
  CoachingSettings,
  Due,
  DueCategory,
  DueGenerationLog,
  FeeEditLog,
  Payment,
  PaymentMethod,
  UserRole
} from '../types/models';
import { auth, db, functions, isFirebaseConfigured } from './firebase';
import { createInitialSeed, SANDBOX_INITIAL_PINS } from './seedData';
import {
  computeDueStatus,
  generateId,
  generateReceiptNo,
  getCurrentMonthKey,
  normalizeUserId
} from './format';

const STORAGE_DATA_KEY = 'rcc_sandbox_data_v1';
const STORAGE_PINS_KEY = 'rcc_sandbox_pins_v1';
const STORAGE_SESSION_KEY = 'rcc_sandbox_session_v1';

type SandboxStore = {
  data: AppDataSnapshot;
  pins: Record<string, string>;
};

const listeners = new Set<() => void>();
function emitChange() {
  listeners.forEach((fn) => fn());
}

function loadSandbox(): SandboxStore {
  try {
    const rawData = localStorage.getItem(STORAGE_DATA_KEY);
    const rawPins = localStorage.getItem(STORAGE_PINS_KEY);
    if (rawData && rawPins) {
      return {
        data: JSON.parse(rawData) as AppDataSnapshot,
        pins: JSON.parse(rawPins) as Record<string, string>
      };
    }
  } catch {
    // Reset cleanly if corrupted
  }
  const seed = createInitialSeed();
  const store: SandboxStore = {
    data: seed,
    pins: { ...SANDBOX_INITIAL_PINS }
  };
  saveSandbox(store);
  return store;
}

function saveSandbox(store: SandboxStore) {
  localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(store.data));
  localStorage.setItem(STORAGE_PINS_KEY, JSON.stringify(store.pins));
  emitChange();
}

export function resetSandboxData() {
  if (isFirebaseConfigured) return;
  const seed = createInitialSeed();
  saveSandbox({ data: seed, pins: { ...SANDBOX_INITIAL_PINS } });
}

export function getStoredSessionUserId(): string | null {
  try {
    return localStorage.getItem(STORAGE_SESSION_KEY);
  } catch {
    return null;
  }
}

export function subscribeSession(
  callback: (user: AppUser | null, authReady: boolean) => void
): () => void {
  if (isFirebaseConfigured && auth && db) {
    let userDocUnsub: Unsubscribe | null = null;
    const authUnsub = onAuthStateChanged(auth, (fbUser) => {
      if (userDocUnsub) {
        userDocUnsub();
        userDocUnsub = null;
      }
      if (!fbUser) {
        callback(null, true);
        return;
      }
      userDocUnsub = onSnapshot(
        doc(db!, 'users', fbUser.uid),
        (snap) => {
          if (snap.exists()) {
            const profile = { id: snap.id, ...snap.data() } as AppUser;
            if (profile.status === 'active') {
              callback(profile, true);
            } else {
              callback(null, true);
            }
          } else {
            callback(null, true);
          }
        },
        () => callback(null, true)
      );
    });
    return () => {
      authUnsub();
      if (userDocUnsub) userDocUnsub();
    };
  }

  // Sandbox mode
  const notify = () => {
    const uid = getStoredSessionUserId();
    const store = loadSandbox();
    const user = uid ? store.data.users.find((u) => u.id === uid && u.status === 'active') ?? null : null;
    callback(user, true);
  };
  notify();
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function subscribeAppData(
  currentUser: AppUser,
  callback: (snapshot: AppDataSnapshot) => void,
  onError?: (msg: string) => void
): () => void {
  if (isFirebaseConfigured && db) {
    const database = db;
    const isGlobal = currentUser.role === 'ceo' || currentUser.role === 'head_teacher';
    const isStudent = currentUser.role === 'student';

    const state: AppDataSnapshot = {
      mode: 'firebase',
      branches: [],
      users: [],
      dues: [],
      payments: [],
      feeEditLogs: [],
      dueGenerationLogs: [],
      settings: createInitialSeed().settings
    };

    const emit = () => callback({ ...state });
    const unsubs: Unsubscribe[] = [];
    const handleErr = (label: string) => (err: Error) => onError?.(`${label}: ${err.message}`);

    // Branches (all authenticated staff/students can read active/branch labels)
    unsubs.push(
      onSnapshot(
        collection(database, 'branches'),
        (snap) => {
          state.branches = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Branch));
          emit();
        },
        handleErr('Branches')
      )
    );

    // Settings
    unsubs.push(
      onSnapshot(
        doc(database, 'settings', 'coaching'),
        (snap) => {
          if (snap.exists()) {
            state.settings = snap.data() as CoachingSettings;
            emit();
          }
        },
        handleErr('Settings')
      )
    );

    // Users (teachers only query students in their branch — own profile comes from session)
    const usersQuery = isGlobal
      ? collection(database, 'users')
      : isStudent
        ? query(collection(database, 'users'), where('id', '==', currentUser.id))
        : query(
            collection(database, 'users'),
            where('role', '==', 'student'),
            where('branchId', '==', currentUser.branchId)
          );

    unsubs.push(
      onSnapshot(
        usersQuery,
        (snap) => {
          const loaded = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppUser));
          if (!isGlobal && !isStudent && !loaded.some((u) => u.id === currentUser.id)) {
            loaded.push(currentUser);
          }
          state.users = loaded;
          emit();
        },
        handleErr('Users')
      )
    );

    // Dues
    const duesQuery = isGlobal
      ? query(collection(database, 'dues'), orderBy('createdAt', 'desc'), limit(500))
      : isStudent
        ? query(collection(database, 'dues'), where('studentId', '==', currentUser.id))
        : query(collection(database, 'dues'), where('branchId', '==', currentUser.branchId));

    unsubs.push(
      onSnapshot(
        duesQuery,
        (snap) => {
          state.dues = snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as Due))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          emit();
        },
        handleErr('Dues')
      )
    );

    // Payments
    const paymentsQuery = isGlobal
      ? query(collection(database, 'payments'), orderBy('collectedAt', 'desc'), limit(500))
      : isStudent
        ? query(collection(database, 'payments'), where('studentId', '==', currentUser.id))
        : query(collection(database, 'payments'), where('branchId', '==', currentUser.branchId));

    unsubs.push(
      onSnapshot(
        paymentsQuery,
        (snap) => {
          state.payments = snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as Payment))
            .sort((a, b) => b.collectedAt.localeCompare(a.collectedAt));
          emit();
        },
        handleErr('Payments')
      )
    );

    // Audit Logs (staff only; teachers restricted to student fee logs only)
    if (!isStudent) {
      const editLogsQuery = isGlobal
        ? query(collection(database, 'feeEditLogs'), orderBy('editedAt', 'desc'), limit(200))
        : query(
            collection(database, 'feeEditLogs'),
            where('branchId', '==', currentUser.branchId),
            where('targetType', 'in', ['student_due', 'student_base_fee'])
          );
      unsubs.push(
        onSnapshot(
          editLogsQuery,
          (snap) => {
            state.feeEditLogs = snap.docs
              .map((d) => ({ id: d.id, ...d.data() } as FeeEditLog))
              .sort((a, b) => b.editedAt.localeCompare(a.editedAt));
            emit();
          },
          handleErr('Fee Edit Logs')
        )
      );
    }

    // Monthly auto-due run logs (CEO & Head Teacher)
    if (isGlobal) {
      unsubs.push(
        onSnapshot(
          query(collection(database, 'dueGenerationLogs'), orderBy('executedAt', 'desc'), limit(50)),
          (snap) => {
            state.dueGenerationLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as DueGenerationLog));
            emit();
          },
          handleErr('Auto-Due Logs')
        )
      );
    }

    return () => unsubs.forEach((u) => u());
  }

  // Sandbox mode
  const notify = () => {
    const store = loadSandbox();
    callback({ ...store.data });
  };
  notify();
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

// ========== AUTHENTICATION ==========

export async function loginWithIdAndPin(rawUserId: string, pin: string): Promise<AppUser> {
  const userId = normalizeUserId(rawUserId);
  const cleanPin = pin.trim();

  if (!userId || !/^\d{4,8}$/.test(cleanPin)) {
    throw new Error('Enter a valid ID and a 4 to 8 digit numeric PIN.');
  }

  if (isFirebaseConfigured && auth && functions) {
    const loginFn = httpsCallable<{ userId: string; pin: string }, { customToken: string; user: AppUser }>(
      functions,
      'loginWithPin'
    );
    const result = await loginFn({ userId, pin: cleanPin });
    await signInWithCustomToken(auth, result.data.customToken);
    return result.data.user;
  }

  // Sandbox mode check
  await new Promise((r) => setTimeout(r, 260));
  const store = loadSandbox();
  const user = store.data.users.find((u) => u.id === userId);
  if (!user) {
    throw new Error(`No account found with ID "${userId}".`);
  }
  if (user.status !== 'active') {
    throw new Error('This account has been deactivated. Contact the CEO or Head Teacher.');
  }
  const expectedPin = store.pins[userId];
  if (expectedPin !== cleanPin) {
    throw new Error('Incorrect PIN. Please check your digits and try again.');
  }
  localStorage.setItem(STORAGE_SESSION_KEY, userId);
  emitChange();
  return user;
}

export async function logoutSession(): Promise<void> {
  if (isFirebaseConfigured && auth) {
    await signOut(auth);
    return;
  }
  localStorage.removeItem(STORAGE_SESSION_KEY);
  emitChange();
}

// ========== BRANCHES (SOFT DELETE) ==========

export interface BranchInput {
  id?: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  monthlyFeeDefault: number;
}

export async function saveBranch(input: BranchInput): Promise<Branch> {
  const now = new Date().toISOString();
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!input.name.trim() || !code) {
    throw new Error('Branch name and code are required.');
  }

  if (isFirebaseConfigured && db) {
    const branchId = input.id || `BR-${code}`;
    const ref = doc(db, 'branches', branchId);
    if (input.id) {
      await updateDoc(ref, {
        name: input.name.trim(),
        code,
        address: input.address.trim(),
        phone: input.phone.trim(),
        monthlyFeeDefault: Number(input.monthlyFeeDefault) || 0,
        updatedAt: now
      });
      return {
        id: branchId,
        name: input.name.trim(),
        code,
        address: input.address.trim(),
        phone: input.phone.trim(),
        monthlyFeeDefault: Number(input.monthlyFeeDefault) || 0,
        status: 'active',
        createdAt: now,
        updatedAt: now
      };
    } else {
      const payload: Branch = {
        id: branchId,
        name: input.name.trim(),
        code,
        address: input.address.trim(),
        phone: input.phone.trim(),
        monthlyFeeDefault: Number(input.monthlyFeeDefault) || 0,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        closedAt: null,
        closedReason: null
      };
      await setDoc(ref, payload);
      return payload;
    }
  }

  const store = loadSandbox();
  if (input.id) {
    const idx = store.data.branches.findIndex((b) => b.id === input.id);
    if (idx === -1) throw new Error('Branch not found.');
    const updated: Branch = {
      ...store.data.branches[idx],
      name: input.name.trim(),
      code,
      address: input.address.trim(),
      phone: input.phone.trim(),
      monthlyFeeDefault: Number(input.monthlyFeeDefault) || 0,
      updatedAt: now
    };
    store.data.branches[idx] = updated;
    saveSandbox(store);
    return updated;
  }

  let newId = `BR-${code}`;
  if (store.data.branches.some((b) => b.id === newId)) {
    newId = generateId(`BR-${code}`);
  }
  const branch: Branch = {
    id: newId,
    name: input.name.trim(),
    code,
    address: input.address.trim(),
    phone: input.phone.trim(),
    monthlyFeeDefault: Number(input.monthlyFeeDefault) || 0,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    closedAt: null,
    closedReason: null
  };
  store.data.branches.unshift(branch);
  saveSandbox(store);
  return branch;
}

export async function toggleBranchStatus(
  branchId: string,
  nextStatus: 'active' | 'closed',
  reason?: string
): Promise<void> {
  const now = new Date().toISOString();
  const patch =
    nextStatus === 'closed'
      ? { status: 'closed' as const, closedAt: now, closedReason: reason?.trim() || 'Closed by administration', updatedAt: now }
      : { status: 'active' as const, closedAt: null, closedReason: null, updatedAt: now };

  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'branches', branchId), patch);
    return;
  }

  const store = loadSandbox();
  const idx = store.data.branches.findIndex((b) => b.id === branchId);
  if (idx === -1) throw new Error('Branch not found.');
  store.data.branches[idx] = { ...store.data.branches[idx], ...patch };
  saveSandbox(store);
}

// ========== USERS (UNLIMITED TEACHERS / STUDENTS / STAFF) ==========

export interface CreateUserInput {
  id: string;
  name: string;
  role: UserRole;
  pin: string;
  branchId: string | null;
  phone: string;
  guardianName?: string;
  guardianPhone?: string;
  batch?: string;
  subjects?: string[];
  customMonthlyFee?: number | null;
  teacherMonthlyFee?: number | null;
  teacherFeeNote?: string;
  canEditFee?: boolean;
}

export async function createUserAccount(input: CreateUserInput): Promise<AppUser> {
  const userId = normalizeUserId(input.id);
  const cleanPin = input.pin.trim();
  if (!userId || !input.name.trim()) {
    throw new Error('User ID and full name are required.');
  }
  if (!/^\d{4,8}$/.test(cleanPin)) {
    throw new Error('PIN must be 4 to 8 numeric digits.');
  }
  if ((input.role === 'teacher' || input.role === 'student') && !input.branchId) {
    throw new Error('Teachers and students must be assigned to a branch.');
  }

  if (isFirebaseConfigured && functions) {
    const createFn = httpsCallable<CreateUserInput, { user: AppUser }>(functions, 'createUserAccount');
    const res = await createFn({
      ...input,
      id: userId,
      pin: cleanPin
    });
    return res.data.user;
  }

  const store = loadSandbox();
  if (store.data.users.some((u) => u.id === userId)) {
    throw new Error(`User ID "${userId}" is already registered.`);
  }
  const now = new Date().toISOString();
  const user: AppUser = {
    id: userId,
    name: input.name.trim(),
    role: input.role,
    status: 'active',
    branchId: input.role === 'ceo' || input.role === 'head_teacher' ? null : input.branchId,
    phone: input.phone.trim(),
    guardianName: input.guardianName?.trim() || undefined,
    guardianPhone: input.guardianPhone?.trim() || undefined,
    batch: input.batch?.trim() || undefined,
    subjects: input.subjects?.filter(Boolean),
    customMonthlyFee:
      input.role === 'student' && input.customMonthlyFee != null && input.customMonthlyFee > 0
        ? Number(input.customMonthlyFee)
        : null,
    teacherMonthlyFee:
      input.role === 'teacher' || input.role === 'head_teacher'
        ? Number(input.teacherMonthlyFee ?? 0)
        : null,
    teacherFeeNote: input.teacherFeeNote?.trim() || undefined,
    canEditFee: input.role === 'ceo' ? true : input.role === 'student' ? false : Boolean(input.canEditFee),
    joinedAt: now.slice(0, 10),
    updatedAt: now
  };
  store.data.users.unshift(user);
  store.pins[userId] = cleanPin;
  saveSandbox(store);
  return user;
}

export async function updateUserProfile(
  userId: string,
  updates: Partial<Pick<AppUser, 'name' | 'phone' | 'branchId' | 'status' | 'batch' | 'guardianName' | 'guardianPhone' | 'subjects' | 'canEditFee' | 'customMonthlyFee' | 'teacherMonthlyFee' | 'teacherFeeNote'>>
): Promise<void> {
  const now = new Date().toISOString();
  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable(functions, 'updateUserAccount');
    await fn({ userId, updates });
    return;
  }

  const store = loadSandbox();
  const idx = store.data.users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error('User not found.');
  store.data.users[idx] = {
    ...store.data.users[idx],
    ...updates,
    updatedAt: now
  };
  saveSandbox(store);
}

export async function resetUserPin(userId: string, newPin: string): Promise<void> {
  const cleanPin = newPin.trim();
  if (!/^\d{4,8}$/.test(cleanPin)) {
    throw new Error('New PIN must be 4 to 8 numeric digits.');
  }
  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable(functions, 'updateUserPin');
    await fn({ userId, newPin: cleanPin });
    return;
  }
  const store = loadSandbox();
  if (!store.data.users.some((u) => u.id === userId)) throw new Error('User not found.');
  store.pins[userId] = cleanPin;
  saveSandbox(store);
}

// ========== FEES, MANUAL DUES, EDIT FEE & PAYMENTS ==========

export interface ManualDueInput {
  studentId: string;
  title: string;
  category: DueCategory;
  amount: number;
  month: string;
  dueDate: string;
  notes?: string;
}

export async function addManualDue(input: ManualDueInput, actor: AppUser, data: AppDataSnapshot): Promise<Due> {
  const amount = Number(input.amount);
  if (!input.title.trim() || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('Enter a valid due title and positive amount.');
  }
  const student = data.users.find((u) => u.id === input.studentId && u.role === 'student');
  if (!student || !student.branchId) throw new Error('Student not found.');
  const branch = data.branches.find((b) => b.id === student.branchId);
  const now = new Date().toISOString();
  const due: Due = {
    id: generateId('DUE'),
    studentId: student.id,
    studentName: student.name,
    branchId: student.branchId,
    branchName: branch?.name || student.branchId,
    title: input.title.trim(),
    category: input.category,
    type: 'manual',
    month: input.month || getCurrentMonthKey(),
    originalAmount: amount,
    amount,
    paidAmount: 0,
    status: 'unpaid',
    dueDate: input.dueDate || `${getCurrentMonthKey()}-15`,
    notes: input.notes?.trim() || undefined,
    createdBy: actor.id,
    createdByName: actor.name,
    createdAt: now,
    updatedAt: now
  };

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'dues', due.id), due);
    return due;
  }

  const store = loadSandbox();
  store.data.dues.unshift(due);
  saveSandbox(store);
  return due;
}

export async function editStudentDueFee(
  due: Due,
  newAmount: number,
  reason: string,
  actor: AppUser
): Promise<void> {
  if (!actor.canEditFee && actor.role !== 'ceo') {
    throw new Error('You do not have the "Edit Fee" permission.');
  }
  if (due.status === 'paid' || due.status === 'waived') {
    throw new Error('Paid or waived dues cannot be modified.');
  }
  const amt = Math.max(0, Number(newAmount));
  if (!Number.isFinite(amt)) throw new Error('Enter a valid amount.');
  if (amt < due.paidAmount) {
    throw new Error(`Adjusted fee cannot be lower than already paid amount (₹${due.paidAmount}).`);
  }
  if (!reason.trim()) throw new Error('Please provide a reason for the fee adjustment.');

  const now = new Date().toISOString();
  const nextStatus = amt === 0 ? 'waived' : computeDueStatus(amt, due.paidAmount);
  const log: FeeEditLog = {
    id: generateId('EDIT'),
    targetType: 'student_due',
    targetId: due.id,
    targetName: `${due.studentName} — ${due.title}`,
    branchId: due.branchId,
    oldAmount: due.amount,
    newAmount: amt,
    reason: reason.trim(),
    editedBy: actor.id,
    editedByName: actor.name,
    editedByRole: actor.role,
    editedAt: now
  };

  if (isFirebaseConfigured && db) {
    const batch = writeBatch(db);
    batch.update(doc(db, 'dues', due.id), {
      amount: amt,
      status: nextStatus,
      lastEditedBy: actor.id,
      lastEditedByName: actor.name,
      lastEditReason: reason.trim(),
      lastEditLogId: log.id,
      updatedAt: now
    });
    batch.set(doc(db, 'feeEditLogs', log.id), log);
    await batch.commit();
    return;
  }

  const store = loadSandbox();
  const idx = store.data.dues.findIndex((d) => d.id === due.id);
  if (idx === -1) throw new Error('Due record not found.');
  store.data.dues[idx] = {
    ...store.data.dues[idx],
    amount: amt,
    status: nextStatus,
    lastEditedBy: actor.id,
    lastEditedByName: actor.name,
    lastEditReason: reason.trim(),
    lastEditLogId: log.id,
    updatedAt: now
  };
  store.data.feeEditLogs.unshift(log);
  saveSandbox(store);
}

export async function editUserRecurringFee(
  target: AppUser,
  newAmount: number | null,
  reason: string,
  actor: AppUser,
  branchDefault = 0
): Promise<void> {
  if (!actor.canEditFee && actor.role !== 'ceo') {
    throw new Error('You do not have the "Edit Fee" permission.');
  }
  if (!reason.trim()) throw new Error('Please provide a reason for the fee adjustment.');

  const now = new Date().toISOString();
  const isTeacher = target.role === 'teacher' || target.role === 'head_teacher';
  const oldAmount = isTeacher
    ? (target.teacherMonthlyFee ?? 0)
    : (target.customMonthlyFee ?? branchDefault);
  const cleanAmount = newAmount === null ? null : Math.max(0, Number(newAmount));

  const log: FeeEditLog = {
    id: generateId('EDIT'),
    targetType: isTeacher ? 'teacher_fee' : 'student_base_fee',
    targetId: target.id,
    targetName: isTeacher
      ? `${target.name} (Teacher Monthly Fee)`
      : `${target.name} (Recurring Monthly Fee)`,
    branchId: target.branchId,
    oldAmount,
    newAmount: cleanAmount ?? branchDefault,
    reason: reason.trim(),
    editedBy: actor.id,
    editedByName: actor.name,
    editedByRole: actor.role,
    editedAt: now
  };

  if (isFirebaseConfigured && db && functions) {
    const fn = httpsCallable(functions, 'editUserFee');
    await fn({
      targetUserId: target.id,
      newAmount: cleanAmount,
      reason: reason.trim()
    });
    return;
  }

  const store = loadSandbox();
  const idx = store.data.users.findIndex((u) => u.id === target.id);
  if (idx === -1) throw new Error('User not found.');
  if (isTeacher) {
    store.data.users[idx] = {
      ...store.data.users[idx],
      teacherMonthlyFee: cleanAmount ?? 0,
      teacherFeeNote: reason.trim(),
      updatedAt: now
    };
  } else {
    store.data.users[idx] = {
      ...store.data.users[idx],
      customMonthlyFee: cleanAmount,
      updatedAt: now
    };
  }
  store.data.feeEditLogs.unshift(log);
  saveSandbox(store);
}

export async function recordPayment(
  due: Due,
  amount: number,
  method: PaymentMethod,
  actor: AppUser,
  reference?: string,
  notes?: string
): Promise<Payment> {
  const payAmt = Number(amount);
  const remaining = Math.max(0, due.amount - due.paidAmount);
  if (!Number.isFinite(payAmt) || payAmt <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }
  if (payAmt > remaining) {
    throw new Error(`Payment exceeds remaining balance (₹${remaining}).`);
  }

  const now = new Date().toISOString();
  const newPaid = due.paidAmount + payAmt;
  const nextStatus = computeDueStatus(due.amount, newPaid);
  const payment: Payment = {
    id: generateId('PAY'),
    receiptNo: generateReceiptNo(due.month),
    dueId: due.id,
    dueTitle: due.title,
    studentId: due.studentId,
    studentName: due.studentName,
    branchId: due.branchId,
    branchName: due.branchName,
    amount: payAmt,
    method,
    reference: reference?.trim() || undefined,
    collectedBy: actor.id,
    collectedByName: actor.name,
    collectedAt: now,
    notes: notes?.trim() || undefined
  };

  if (isFirebaseConfigured && db) {
    const batch = writeBatch(db);
    batch.set(doc(db, 'payments', payment.id), payment);
    batch.update(doc(db, 'dues', due.id), {
      paidAmount: newPaid,
      status: nextStatus,
      lastPaymentId: payment.id,
      updatedAt: now
    });
    await batch.commit();
    return payment;
  }

  const store = loadSandbox();
  const idx = store.data.dues.findIndex((d) => d.id === due.id);
  if (idx === -1) throw new Error('Due record not found.');
  store.data.dues[idx] = {
    ...store.data.dues[idx],
    paidAmount: newPaid,
    status: nextStatus,
    lastPaymentId: payment.id,
    updatedAt: now
  };
  store.data.payments.unshift(payment);
  saveSandbox(store);
  return payment;
}

// ========== AUTOMATIC MONTHLY DUE GENERATION ==========

export async function runMonthlyDueGeneration(
  monthKey: string,
  actor: AppUser
): Promise<DueGenerationLog> {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new Error('Select a valid month (YYYY-MM).');
  }

  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable<{ month: string }, DueGenerationLog>(
      functions,
      'triggerMonthlyDueGeneration'
    );
    const res = await fn({ month: monthKey });
    return res.data;
  }

  // Sandbox mirror of the exact Cloud Function idempotent algorithm
  const store = loadSandbox();
  const now = new Date().toISOString();
  const activeBranchMap = new Map<string, Branch>();
  for (const br of store.data.branches) {
    if (br.status === 'active') activeBranchMap.set(br.id, br);
  }
  const existingDueIds = new Set(store.data.dues.map((d) => d.id));
  const dueDay = String(Math.min(28, Math.max(1, store.data.settings.dueDayOfMonth || 10))).padStart(2, '0');

  let generatedCount = 0;
  let skippedExistingCount = 0;
  let skippedClosedBranchCount = 0;
  let totalAmountGenerated = 0;

  for (const user of store.data.users) {
    if (user.role !== 'student' || user.status !== 'active') continue;
    if (!user.branchId || !activeBranchMap.has(user.branchId)) {
      skippedClosedBranchCount++;
      continue;
    }
    const dueId = `monthly_${user.id}_${monthKey}`;
    if (existingDueIds.has(dueId)) {
      skippedExistingCount++;
      continue;
    }
    const branch = activeBranchMap.get(user.branchId)!;
    const feeAmount =
      user.customMonthlyFee != null && user.customMonthlyFee > 0
        ? user.customMonthlyFee
        : branch.monthlyFeeDefault || store.data.settings.globalMonthlyFeeDefault;

    const newDue: Due = {
      id: dueId,
      studentId: user.id,
      studentName: user.name,
      branchId: branch.id,
      branchName: branch.name,
      title: `Monthly Tuition — ${monthKey}`,
      category: 'tuition',
      type: 'auto_monthly',
      month: monthKey,
      originalAmount: feeAmount,
      amount: feeAmount,
      paidAmount: 0,
      status: 'unpaid',
      dueDate: `${monthKey}-${dueDay}`,
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: `Auto Scheduler (${actor.name})`,
      createdAt: now,
      updatedAt: now
    };
    store.data.dues.unshift(newDue);
    existingDueIds.add(dueId);
    generatedCount++;
    totalAmountGenerated += feeAmount;
  }

  const log: DueGenerationLog = {
    id: generateId(`RUN-${monthKey}`),
    month: monthKey,
    triggerType: 'manual',
    generatedCount,
    skippedExistingCount,
    skippedClosedBranchCount,
    totalAmountGenerated,
    triggeredBy: `${actor.name} (${actor.id})`,
    executedAt: now
  };
  store.data.dueGenerationLogs.unshift(log);
  saveSandbox(store);
  return log;
}

// ========== GLOBAL SETTINGS ==========

export async function updateSettings(patch: Partial<CoachingSettings>): Promise<void> {
  const now = new Date().toISOString();
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'settings', 'coaching'), { ...patch, updatedAt: now }, { merge: true });
    return;
  }
  const store = loadSandbox();
  store.data.settings = {
    ...store.data.settings,
    ...patch,
    updatedAt: now
  };
  saveSandbox(store);
}
