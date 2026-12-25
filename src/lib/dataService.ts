import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe
} from 'firebase/firestore';
import { signInAnonymously, signOut } from 'firebase/auth';
import type {
  AppDataSnapshot,
  AppUser,
  AttendanceRecord,
  AttendanceScope,
  AttendanceStatus,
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
import { auth, db, isFirebaseConfigured } from './firebase';
import { hashPin, isValidPinFormat, verifyPin } from './pinAuth';
import {
  computeDueStatus,
  generateId,
  generateReceiptNo,
  getCurrentMonthKey,
  getUserBranchIds,
  normalizeUserId,
  userHasBranchAccess
} from './format';

const SESSION_USER_KEY = 'rcc_active_user_id_v2';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
// Firestore Security Rules allow up to 20 get()/exists() lookups per batch.
// Keeping chunks at 8 guarantees unlimited students bill cleanly on Spark plan.
const BATCH_CHUNK_SIZE = 8;

export const INITIAL_CEO_ID = 'RCC-CEO-001';
export const INITIAL_CEO_NAME = 'Asmamul Sk';
export const INITIAL_CEO_PHONE = '9749949417';

export const DEFAULT_COACHING_SETTINGS: CoachingSettings = {
  centreName: 'Rising Coaching Centre',
  tagline: 'Learn Today, Lead Tomorrow',
  globalMonthlyFeeDefault: 1200,
  dueDayOfMonth: 10,
  autoDueScheduleLabel: 'Manual monthly run from CEO Dashboard',
  currencySymbol: '₹',
  contactPhone: INITIAL_CEO_PHONE,
  updatedAt: ''
};

interface AuthCredentialRecord {
  pinHash: string;
  pinSalt: string;
  algorithm: 'pbkdf2-sha256';
  failedAttempts: number;
  lockedUntil: string | null;
  updatedAt: string;
}

const sessionListeners = new Set<() => void>();
function emitSessionChange() {
  sessionListeners.forEach((fn) => fn());
}

/**
 * Strips `undefined` keys so Firestore never rejects writes with
 * "Unsupported field value: undefined".
 */
function cleanFirestorePayload<T extends object>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function requireDb() {
  if (!isFirebaseConfigured || !db) {
    throw new Error(
      'Firebase is not configured. Set VITE_FIREBASE_* environment variables and rebuild.'
    );
  }
  return db;
}

/**
 * Optionally establishes a Firebase Anonymous Auth session when enabled
 * in Firebase Console -> Authentication -> Sign-in method.
 * Never blocks login if Anonymous Auth is disabled in a Spark setup.
 */
async function ensureAuthSessionIfAvailable(): Promise<void> {
  if (!auth || auth.currentUser) return;
  try {
    await signInAnonymously(auth);
  } catch {
    // Proceed — if Firestore rules require request.auth != null, the subsequent
    // Firestore read/write will surface a clear permission error.
  }
}

export function getStoredSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_USER_KEY);
  } catch {
    return null;
  }
}

function setStoredSessionUserId(userId: string | null) {
  try {
    if (userId) {
      localStorage.setItem(SESSION_USER_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
  emitSessionChange();
}

// ========== FIRST-TIME CEO CHECK & SETUP (NO DEMO DATA) ==========

export async function checkCeoInitialized(): Promise<{ initialized: boolean; error?: string }> {
  if (!isFirebaseConfigured || !db) {
    return { initialized: false, error: 'Firebase environment variables are missing.' };
  }
  try {
    await ensureAuthSessionIfAvailable();
    const ceoSnap = await getDoc(doc(db, 'users', INITIAL_CEO_ID));
    return { initialized: ceoSnap.exists() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { initialized: true, error: msg };
  }
}

export async function setupInitialCeo(pin: string, phone = INITIAL_CEO_PHONE): Promise<AppUser> {
  const database = requireDb();
  const cleanPin = pin.trim();
  if (!isValidPinFormat(cleanPin)) {
    throw new Error('Choose a 4 to 8 digit numeric PIN.');
  }

  await ensureAuthSessionIfAvailable();

  const ceoRef = doc(database, 'users', INITIAL_CEO_ID);
  const existing = await getDoc(ceoRef);
  if (existing.exists()) {
    throw new Error('CEO account (RCC-CEO-001) is already set up. Please sign in.');
  }

  const now = new Date().toISOString();
  const { hash, salt, algorithm } = await hashPin(cleanPin);

  const ceoUser: AppUser = {
    id: INITIAL_CEO_ID,
    name: INITIAL_CEO_NAME,
    role: 'ceo',
    status: 'active',
    branchId: null,
    phone: phone.trim() || INITIAL_CEO_PHONE,
    canEditFee: true,
    joinedAt: now.slice(0, 10),
    updatedAt: now
  };

  const cred: AuthCredentialRecord = {
    pinHash: hash,
    pinSalt: salt,
    algorithm,
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: now
  };

  const settings: CoachingSettings = {
    ...DEFAULT_COACHING_SETTINGS,
    contactPhone: ceoUser.phone,
    updatedAt: now
  };

  const batch = writeBatch(database);
  batch.set(ceoRef, cleanFirestorePayload(ceoUser));
  batch.set(doc(database, 'authCredentials', INITIAL_CEO_ID), cred);
  batch.set(doc(database, 'settings', 'coaching'), settings, { merge: true });
  await batch.commit();

  setStoredSessionUserId(ceoUser.id);
  return ceoUser;
}

// ========== SESSION & REAL-TIME FIRESTORE SUBSCRIPTIONS ==========

export function subscribeSession(
  callback: (user: AppUser | null, authReady: boolean) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    callback(null, true);
    return () => {};
  }

  const database = db;
  let userDocUnsub: Unsubscribe | null = null;
  let active = true;

  const sync = async () => {
    if (userDocUnsub) {
      userDocUnsub();
      userDocUnsub = null;
    }

    const uid = getStoredSessionUserId();
    if (!uid) {
      if (active) callback(null, true);
      return;
    }

    await ensureAuthSessionIfAvailable();
    if (!active) return;

    userDocUnsub = onSnapshot(
      doc(database, 'users', uid),
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          const profile = { id: snap.id, ...snap.data() } as AppUser;
          if (profile.status === 'active') {
            callback(profile, true);
            return;
          }
        }
        setStoredSessionUserId(null);
        callback(null, true);
      },
      () => {
        if (!active) return;
        setStoredSessionUserId(null);
        callback(null, true);
      }
    );
  };

  void sync();
  sessionListeners.add(sync);

  return () => {
    active = false;
    sessionListeners.delete(sync);
    if (userDocUnsub) userDocUnsub();
  };
}

export function subscribeAppData(
  currentUser: AppUser,
  callback: (snapshot: AppDataSnapshot) => void,
  onError?: (msg: string) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    onError?.('Firebase is not configured. Add your VITE_FIREBASE_* environment variables.');
    return () => {};
  }

  const database = db;
  const isGlobal = currentUser.role === 'ceo' || currentUser.role === 'head_teacher';
  const isStudent = currentUser.role === 'student';

  const state: AppDataSnapshot = {
    branches: [],
    users: [],
    dues: [],
    payments: [],
    feeEditLogs: [],
    dueGenerationLogs: [],
    settings: { ...DEFAULT_COACHING_SETTINGS }
  };

  const emit = () => callback({ ...state });
  const unsubs: Unsubscribe[] = [];
  const handleErr = (label: string) => (err: Error) => onError?.(`${label}: ${err.message}`);

  // Branches
  unsubs.push(
    onSnapshot(
      collection(database, 'branches'),
      (snap) => {
        state.branches = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Branch))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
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
          state.settings = { ...DEFAULT_COACHING_SETTINGS, ...(snap.data() as Partial<CoachingSettings>) };
          emit();
        } else {
          emit();
        }
      },
      handleErr('Settings')
    )
  );

  // Teacher branch access list (supports multi-branch teachers + legacy single branchId)
  const teacherBranchIds = currentUser.role === 'teacher' ? getUserBranchIds(currentUser) : [];
  const scopedBranchQuery = (colName: string) => {
    if (teacherBranchIds.length === 1) {
      return query(collection(database, colName), where('branchId', '==', teacherBranchIds[0]));
    }
    if (teacherBranchIds.length > 1 && teacherBranchIds.length <= 30) {
      return query(collection(database, colName), where('branchId', 'in', teacherBranchIds));
    }
    return collection(database, colName);
  };

  // Users (client-side sorting & multi-branch filtering avoids composite indexes on Spark plan)
  const usersQuery = isGlobal
    ? collection(database, 'users')
    : isStudent
      ? query(collection(database, 'users'), where('id', '==', currentUser.id))
      : teacherBranchIds.length === 1
        ? query(
            collection(database, 'users'),
            where('role', '==', 'student'),
            where('branchId', '==', teacherBranchIds[0])
          )
        : query(collection(database, 'users'), where('role', '==', 'student'));

  unsubs.push(
    onSnapshot(
      usersQuery,
      (snap) => {
        const loaded = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as AppUser))
          .filter((u) => {
            if (isGlobal || isStudent) return true;
            return u.role === 'student' && Boolean(u.branchId && teacherBranchIds.includes(u.branchId));
          });
        if (!isGlobal && !isStudent && !loaded.some((u) => u.id === currentUser.id)) {
          loaded.push(currentUser);
        }
        state.users = loaded.sort((a, b) => (b.joinedAt || '').localeCompare(a.joinedAt || ''));
        emit();
      },
      handleErr('Users')
    )
  );

  // Dues
  const duesQuery = isGlobal
    ? collection(database, 'dues')
    : isStudent
      ? query(collection(database, 'dues'), where('studentId', '==', currentUser.id))
      : scopedBranchQuery('dues');

  unsubs.push(
    onSnapshot(
      duesQuery,
      (snap) => {
        state.dues = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Due))
          .filter((d) => isGlobal || isStudent || teacherBranchIds.includes(d.branchId))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        emit();
      },
      handleErr('Dues')
    )
  );

  // Payments
  const paymentsQuery = isGlobal
    ? collection(database, 'payments')
    : isStudent
      ? query(collection(database, 'payments'), where('studentId', '==', currentUser.id))
      : scopedBranchQuery('payments');

  unsubs.push(
    onSnapshot(
      paymentsQuery,
      (snap) => {
        state.payments = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Payment))
          .filter((p) => isGlobal || isStudent || teacherBranchIds.includes(p.branchId))
          .sort((a, b) => (b.collectedAt || '').localeCompare(a.collectedAt || ''));
        emit();
      },
      handleErr('Payments')
    )
  );

  // Fee Edit Audit Logs (staff only; teachers restricted to student logs in their assigned branches)
  if (!isStudent) {
    const editLogsQuery = isGlobal
      ? collection(database, 'feeEditLogs')
      : scopedBranchQuery('feeEditLogs');
    unsubs.push(
      onSnapshot(
        editLogsQuery,
        (snap) => {
          state.feeEditLogs = snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as FeeEditLog))
            .filter(
              (l) =>
                isGlobal ||
                (Boolean(l.branchId && teacherBranchIds.includes(l.branchId)) &&
                  (l.targetType === 'student_due' || l.targetType === 'student_base_fee'))
            )
            .sort((a, b) => (b.editedAt || '').localeCompare(a.editedAt || ''));
          emit();
        },
        handleErr('Fee Edit Logs')
      )
    );
  }

  // Monthly Due Generation Logs (CEO & Head Teacher)
  if (isGlobal) {
    unsubs.push(
      onSnapshot(
        collection(database, 'dueGenerationLogs'),
        (snap) => {
          state.dueGenerationLogs = snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as DueGenerationLog))
            .sort((a, b) => (b.executedAt || '').localeCompare(a.executedAt || ''));
          emit();
        },
        handleErr('Auto-Due Logs')
      )
    );
  }

  return () => unsubs.forEach((u) => u());
}

// ========== AUTHENTICATION (CUSTOM ID + PIN DIRECT VIA FIRESTORE) ==========

export async function loginWithIdAndPin(rawUserId: string, pin: string): Promise<AppUser> {
  const database = requireDb();
  const userId = normalizeUserId(rawUserId);
  const cleanPin = pin.trim();

  if (!userId || !isValidPinFormat(cleanPin)) {
    throw new Error('Enter a valid Coaching ID and a 4 to 8 digit numeric PIN.');
  }

  await ensureAuthSessionIfAvailable();

  const [userSnap, credSnap] = await Promise.all([
    getDoc(doc(database, 'users', userId)),
    getDoc(doc(database, 'authCredentials', userId))
  ]);

  if (!userSnap.exists() || !credSnap.exists()) {
    throw new Error(`Invalid Coaching ID or PIN.`);
  }

  const user = { id: userSnap.id, ...userSnap.data() } as AppUser;
  if (user.status !== 'active') {
    throw new Error('This account has been deactivated. Contact the CEO or Head Teacher.');
  }

  const cred = credSnap.data() as AuthCredentialRecord;
  if (cred.lockedUntil && Date.parse(cred.lockedUntil) > Date.now()) {
    throw new Error('Account temporarily locked after failed attempts. Please try again later.');
  }

  const ok = await verifyPin(cleanPin, cred.pinSalt, cred.pinHash);
  if (!ok) {
    const failedAttempts = (cred.failedAttempts ?? 0) + 1;
    const lockedUntil =
      failedAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCKOUT_MS).toISOString()
        : null;
    await updateDoc(doc(database, 'authCredentials', userId), {
      failedAttempts,
      lockedUntil,
      updatedAt: new Date().toISOString()
    }).catch(() => {});
    throw new Error('Incorrect PIN. Please check your digits and try again.');
  }

  if ((cred.failedAttempts ?? 0) > 0 || cred.lockedUntil) {
    await updateDoc(doc(database, 'authCredentials', userId), {
      failedAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date().toISOString()
    }).catch(() => {});
  }

  setStoredSessionUserId(user.id);
  return user;
}

export async function logoutSession(): Promise<void> {
  setStoredSessionUserId(null);
  if (auth && auth.currentUser) {
    await signOut(auth).catch(() => {});
  }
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
  const database = requireDb();
  const now = new Date().toISOString();
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!input.name.trim() || !code) {
    throw new Error('Branch name and code are required.');
  }

  const fee = Math.max(0, Number(input.monthlyFeeDefault) || 0);

  if (input.id) {
    await updateDoc(doc(database, 'branches', input.id), {
      name: input.name.trim(),
      code,
      address: input.address.trim(),
      phone: input.phone.trim(),
      monthlyFeeDefault: fee,
      updatedAt: now
    });
    return {
      id: input.id,
      name: input.name.trim(),
      code,
      address: input.address.trim(),
      phone: input.phone.trim(),
      monthlyFeeDefault: fee,
      status: 'active',
      createdAt: now,
      updatedAt: now
    };
  }

  let branchId = `BR-${code}`;
  const existing = await getDoc(doc(database, 'branches', branchId));
  if (existing.exists()) {
    branchId = generateId(`BR-${code}`);
  }

  const payload: Branch = {
    id: branchId,
    name: input.name.trim(),
    code,
    address: input.address.trim(),
    phone: input.phone.trim(),
    monthlyFeeDefault: fee,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    closedAt: null,
    closedReason: null
  };
  await setDoc(doc(database, 'branches', branchId), cleanFirestorePayload(payload));
  return payload;
}

export async function toggleBranchStatus(
  branchId: string,
  nextStatus: 'active' | 'closed',
  reason?: string
): Promise<void> {
  const database = requireDb();
  const now = new Date().toISOString();
  const patch =
    nextStatus === 'closed'
      ? {
          status: 'closed' as const,
          closedAt: now,
          closedReason: reason?.trim() || 'Closed by administration',
          updatedAt: now
        }
      : {
          status: 'active' as const,
          closedAt: null,
          closedReason: null,
          updatedAt: now
        };

  await updateDoc(doc(database, 'branches', branchId), patch);
}

// ========== USERS (UNLIMITED TEACHERS / STUDENTS / STAFF) ==========

export interface CreateUserInput {
  id: string;
  name: string;
  role: UserRole;
  pin: string;
  branchId: string | null;
  branchIds?: string[];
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
  const database = requireDb();
  const userId = normalizeUserId(input.id);
  const cleanPin = input.pin.trim();
  if (!userId || !input.name.trim()) {
    throw new Error('User ID and full name are required.');
  }
  if (!isValidPinFormat(cleanPin)) {
    throw new Error('PIN must be 4 to 8 numeric digits.');
  }
  const normalizedTeacherBranchIds =
    input.role === 'teacher'
      ? getUserBranchIds({ branchId: input.branchId, branchIds: input.branchIds })
      : [];
  if (input.role === 'teacher' && normalizedTeacherBranchIds.length === 0) {
    throw new Error('Teachers must be assigned to at least one branch.');
  }
  if (input.role === 'student' && !input.branchId) {
    throw new Error('Students must be assigned to a branch.');
  }

  const userRef = doc(database, 'users', userId);
  const existing = await getDoc(userRef);
  if (existing.exists()) {
    throw new Error(`User ID "${userId}" is already registered.`);
  }

  const now = new Date().toISOString();
  const { hash, salt, algorithm } = await hashPin(cleanPin);

  const user: AppUser = {
    id: userId,
    name: input.name.trim(),
    role: input.role,
    status: 'active',
    branchId:
      input.role === 'ceo' || input.role === 'head_teacher'
        ? null
        : input.role === 'teacher'
          ? normalizedTeacherBranchIds[0]
          : input.branchId,
    branchIds: input.role === 'teacher' ? normalizedTeacherBranchIds : undefined,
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
        ? Math.max(0, Number(input.teacherMonthlyFee ?? 0))
        : null,
    teacherFeeNote: input.teacherFeeNote?.trim() || undefined,
    canEditFee:
      input.role === 'ceo' ? true : input.role === 'student' ? false : Boolean(input.canEditFee),
    joinedAt: now.slice(0, 10),
    updatedAt: now
  };

  const cred: AuthCredentialRecord = {
    pinHash: hash,
    pinSalt: salt,
    algorithm,
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: now
  };

  const batch = writeBatch(database);
  batch.set(userRef, cleanFirestorePayload(user));
  batch.set(doc(database, 'authCredentials', userId), cred);
  await batch.commit();

  return user;
}

export async function updateUserProfile(
  userId: string,
  updates: Partial<
    Pick<
      AppUser,
      | 'name'
      | 'phone'
      | 'branchId'
      | 'branchIds'
      | 'status'
      | 'batch'
      | 'guardianName'
      | 'guardianPhone'
      | 'subjects'
      | 'canEditFee'
      | 'customMonthlyFee'
      | 'teacherMonthlyFee'
      | 'teacherFeeNote'
    >
  >
): Promise<void> {
  const database = requireDb();
  const now = new Date().toISOString();
  await updateDoc(
    doc(database, 'users', userId),
    cleanFirestorePayload({ ...updates, updatedAt: now })
  );
}

export async function resetUserPin(userId: string, newPin: string): Promise<void> {
  const database = requireDb();
  const cleanPin = newPin.trim();
  if (!isValidPinFormat(cleanPin)) {
    throw new Error('New PIN must be 4 to 8 numeric digits.');
  }

  const userSnap = await getDoc(doc(database, 'users', userId));
  if (!userSnap.exists()) {
    throw new Error('User not found.');
  }

  const { hash, salt, algorithm } = await hashPin(cleanPin);
  const cred: AuthCredentialRecord = {
    pinHash: hash,
    pinSalt: salt,
    algorithm,
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: new Date().toISOString()
  };

  await setDoc(doc(database, 'authCredentials', userId), cred);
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

export async function addManualDue(
  input: ManualDueInput,
  actor: AppUser,
  data: AppDataSnapshot
): Promise<Due> {
  const database = requireDb();
  const amount = Number(input.amount);
  if (!input.title.trim() || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('Enter a valid due title and positive amount.');
  }
  const student = data.users.find((u) => u.id === input.studentId && u.role === 'student');
  if (!student || !student.branchId) throw new Error('Student not found.');
  if (!userHasBranchAccess(actor, student.branchId)) {
    throw new Error('You do not have access to this student’s branch.');
  }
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

  await setDoc(doc(database, 'dues', due.id), cleanFirestorePayload(due));
  return due;
}

export async function editStudentDueFee(
  due: Due,
  newAmount: number,
  reason: string,
  actor: AppUser
): Promise<void> {
  const database = requireDb();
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

  const batch = writeBatch(database);
  batch.update(doc(database, 'dues', due.id), {
    amount: amt,
    status: nextStatus,
    lastEditedBy: actor.id,
    lastEditedByName: actor.name,
    lastEditReason: reason.trim(),
    lastEditLogId: log.id,
    updatedAt: now
  });
  batch.set(doc(database, 'feeEditLogs', log.id), cleanFirestorePayload(log));
  await batch.commit();
}

export async function editUserRecurringFee(
  target: AppUser,
  newAmount: number | null,
  reason: string,
  actor: AppUser,
  branchDefault = 0
): Promise<void> {
  const database = requireDb();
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
  if (cleanAmount !== null && !Number.isFinite(cleanAmount)) {
    throw new Error('Enter a valid amount.');
  }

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

  const batch = writeBatch(database);
  if (isTeacher) {
    batch.update(doc(database, 'users', target.id), {
      teacherMonthlyFee: cleanAmount ?? 0,
      teacherFeeNote: reason.trim(),
      updatedAt: now
    });
  } else {
    batch.update(doc(database, 'users', target.id), {
      customMonthlyFee: cleanAmount,
      updatedAt: now
    });
  }
  batch.set(doc(database, 'feeEditLogs', log.id), cleanFirestorePayload(log));
  await batch.commit();
}

export async function recordPayment(
  due: Due,
  amount: number,
  method: PaymentMethod,
  actor: AppUser,
  reference?: string,
  notes?: string
): Promise<Payment> {
  const database = requireDb();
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

  const batch = writeBatch(database);
  batch.set(doc(database, 'payments', payment.id), cleanFirestorePayload(payment));
  batch.update(doc(database, 'dues', due.id), {
    paidAmount: newPaid,
    status: nextStatus,
    lastPaymentId: payment.id,
    updatedAt: now
  });
  await batch.commit();
  return payment;
}

// ========== MANUAL MONTHLY DUE GENERATION (DIRECT TO FIRESTORE — SPARK PLAN) ==========

export async function runMonthlyDueGeneration(
  monthKey: string,
  actor: AppUser
): Promise<DueGenerationLog> {
  const database = requireDb();
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    throw new Error('Select a valid month (YYYY-MM).');
  }
  if (actor.role !== 'ceo' && actor.role !== 'head_teacher') {
    throw new Error('Only CEO or Head Teacher can generate monthly dues.');
  }

  const now = new Date().toISOString();
  const [branchesSnap, studentsSnap, settingsSnap, existingDuesSnap] = await Promise.all([
    getDocs(query(collection(database, 'branches'), where('status', '==', 'active'))),
    getDocs(query(collection(database, 'users'), where('role', '==', 'student'))),
    getDoc(doc(database, 'settings', 'coaching')),
    getDocs(query(collection(database, 'dues'), where('month', '==', monthKey)))
  ]);

  const activeBranches = new Map<string, Branch>();
  branchesSnap.forEach((docSnap) => {
    activeBranches.set(docSnap.id, { id: docSnap.id, ...docSnap.data() } as Branch);
  });

  const existingIds = new Set(existingDuesSnap.docs.map((d) => d.id));
  const settingsData = settingsSnap.exists()
    ? (settingsSnap.data() as Partial<CoachingSettings>)
    : {};
  const globalDefault = Number(
    settingsData.globalMonthlyFeeDefault ?? DEFAULT_COACHING_SETTINGS.globalMonthlyFeeDefault
  );
  const dueDay = String(
    Math.min(28, Math.max(1, Number(settingsData.dueDayOfMonth ?? DEFAULT_COACHING_SETTINGS.dueDayOfMonth)))
  ).padStart(2, '0');

  let generatedCount = 0;
  let skippedExistingCount = 0;
  let skippedClosedBranchCount = 0;
  let totalAmountGenerated = 0;

  let batch = writeBatch(database);
  let opsInBatch = 0;

  for (const stuSnap of studentsSnap.docs) {
    const s = { id: stuSnap.id, ...stuSnap.data() } as AppUser;
    if (s.status !== 'active') continue;

    const branch = s.branchId ? activeBranches.get(s.branchId) : undefined;
    if (!branch) {
      skippedClosedBranchCount++;
      continue;
    }

    const dueId = `monthly_${s.id}_${monthKey}`;
    if (existingIds.has(dueId)) {
      skippedExistingCount++;
      continue;
    }

    const feeAmount =
      s.customMonthlyFee != null && Number(s.customMonthlyFee) > 0
        ? Number(s.customMonthlyFee)
        : branch.monthlyFeeDefault || globalDefault;

    const newDue: Due = {
      id: dueId,
      studentId: s.id,
      studentName: s.name,
      branchId: branch.id,
      branchName: branch.name,
      title: `Monthly Tuition — ${monthKey}`,
      category: 'tuition',
      type: 'auto_monthly',
      month: monthKey,
      originalAmount: feeAmount,
      amount: feeAmount,
      paidAmount: 0,
      status: feeAmount === 0 ? 'waived' : 'unpaid',
      dueDate: `${monthKey}-${dueDay}`,
      createdBy: actor.id,
      createdByName: actor.name,
      createdAt: now,
      updatedAt: now
    };

    batch.set(doc(database, 'dues', dueId), cleanFirestorePayload(newDue));
    existingIds.add(dueId);
    generatedCount++;
    totalAmountGenerated += feeAmount;
    opsInBatch++;

    if (opsInBatch >= BATCH_CHUNK_SIZE) {
      await batch.commit();
      batch = writeBatch(database);
      opsInBatch = 0;
    }
  }

  if (opsInBatch > 0) {
    await batch.commit();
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
  await setDoc(doc(database, 'dueGenerationLogs', log.id), cleanFirestorePayload(log));
  return log;
}

// ========== GLOBAL SETTINGS ==========

export async function updateSettings(patch: Partial<CoachingSettings>): Promise<void> {
  const database = requireDb();
  const now = new Date().toISOString();
  await setDoc(
    doc(database, 'settings', 'coaching'),
    cleanFirestorePayload({ ...patch, updatedAt: now }),
    { merge: true }
  );
}

// ========== ATTENDANCE MANAGEMENT (ROLE-GUARDED, FIRESTORE) ==========

const ATTENDANCE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isAttendanceAdmin(role: UserRole): boolean {
  return role === 'ceo' || role === 'head_teacher';
}

function attendanceCollectionName(scope: AttendanceScope): 'studentAttendance' | 'teacherAttendance' {
  return scope === 'teachers' ? 'teacherAttendance' : 'studentAttendance';
}

export function subscribeAttendanceForDate(
  scope: AttendanceScope,
  date: string,
  actor: AppUser,
  callback: (records: Record<string, AttendanceRecord>) => void,
  onError?: (msg: string) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    onError?.('Firebase is not configured. Add your VITE_FIREBASE_* environment variables.');
    callback({});
    return () => {};
  }

  if (!ATTENDANCE_DATE_RE.test(date)) {
    callback({});
    return () => {};
  }

  // Strict RBAC guard: students cannot access attendance management;
  // non-admin teachers can NEVER read teacher attendance.
  if (actor.role === 'student') {
    callback({});
    return () => {};
  }
  if (scope === 'teachers' && !isAttendanceAdmin(actor.role)) {
    callback({});
    return () => {};
  }

  const colName = attendanceCollectionName(scope);
  // Single-field where('date', '==', date) avoids requiring composite indexes on Spark plan.
  const q = query(collection(db, colName), where('date', '==', date));

  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, AttendanceRecord> = {};
      snap.docs.forEach((docSnap) => {
        const record = { id: docSnap.id, ...docSnap.data() } as AttendanceRecord;
        // Scope branch teachers strictly to their assigned branch(es).
        if (actor.role === 'teacher' && !userHasBranchAccess(actor, record.branchId)) {
          return;
        }
        const targetKey = scope === 'teachers' ? record.teacherId : record.studentId;
        if (targetKey) {
          map[targetKey] = record;
        }
      });
      callback(map);
    },
    (err) => {
      onError?.(err.message);
    }
  );
}

export interface AttendanceSaveEntry {
  target: AppUser;
  status: AttendanceStatus;
}

export async function saveAttendanceBatch(
  scope: AttendanceScope,
  date: string,
  entries: AttendanceSaveEntry[],
  actor: AppUser
): Promise<number> {
  const database = requireDb();

  if (!ATTENDANCE_DATE_RE.test(date)) {
    throw new Error('Select a valid date (YYYY-MM-DD).');
  }
  if (actor.role === 'student') {
    throw new Error('Students do not have permission to mark attendance.');
  }
  if (scope === 'teachers' && !isAttendanceAdmin(actor.role)) {
    throw new Error('Only CEO or Head Teacher can mark Teacher Attendance.');
  }
  if (entries.length === 0) {
    return 0;
  }

  const colName = attendanceCollectionName(scope);
  const nowIso = new Date().toISOString();
  const ts = Date.now();

  let batch = writeBatch(database);
  let opsInBatch = 0;
  let savedCount = 0;

  for (const entry of entries) {
    const { target, status } = entry;
    if (!['present', 'absent', 'late'].includes(status)) {
      throw new Error('Invalid attendance status.');
    }

    if (scope === 'students') {
      if (target.role !== 'student') continue;
      if (!target.branchId) {
        throw new Error(`Student ${target.name} has no assigned branch.`);
      }
      if (actor.role === 'teacher' && !userHasBranchAccess(actor, target.branchId)) {
        throw new Error('Teachers can only mark attendance for students in their assigned branches.');
      }
    } else {
      if (target.role !== 'teacher' && target.role !== 'head_teacher') continue;
    }

    const recordId = `${date}_${target.id}`;
    const payload: AttendanceRecord =
      scope === 'students'
        ? {
            id: recordId,
            date,
            studentId: target.id,
            studentName: target.name,
            branchId: target.branchId,
            batch: target.batch?.trim() || undefined,
            status,
            markedBy: actor.id,
            markedByName: actor.name,
            markedByRole: actor.role,
            timestamp: ts,
            updatedAt: nowIso
          }
        : {
            id: recordId,
            date,
            teacherId: target.id,
            teacherName: target.name,
            branchId: target.branchId ?? null,
            subjects: target.subjects && target.subjects.length > 0 ? target.subjects : undefined,
            status,
            markedBy: actor.id,
            markedByName: actor.name,
            markedByRole: actor.role,
            timestamp: ts,
            updatedAt: nowIso
          };

    batch.set(doc(database, colName, recordId), cleanFirestorePayload(payload));
    opsInBatch++;
    savedCount++;

    // Keep chunk size <= 8 to stay safely inside Firestore's 20-lookup rule budget per batch.
    if (opsInBatch >= BATCH_CHUNK_SIZE) {
      await batch.commit();
      batch = writeBatch(database);
      opsInBatch = 0;
    }
  }

  if (opsInBatch > 0) {
    await batch.commit();
  }

  return savedCount;
}

