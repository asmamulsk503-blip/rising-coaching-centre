import * as admin from 'firebase-admin';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';

admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();

const REGION = 'asia-south1';
const TIME_ZONE = 'Asia/Kolkata';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const BATCH_CHUNK_SIZE = 400;

type UserRole = 'ceo' | 'head_teacher' | 'teacher' | 'student';

interface AuthCredentialDoc {
  pinHash: string;
  pinSalt: string;
  failedAttempts: number;
  lockedUntil?: string | null;
  updatedAt: string;
}

function normalizeId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{4,8}$/.test(pin.trim());
}

function hashPin(pin: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : randomBytes(16);
  const derived = scryptSync(pin.trim(), salt, 64);
  return { hash: derived.toString('hex'), salt: salt.toString('hex') };
}

function verifyPin(pin: string, saltHex: string, storedHashHex: string): boolean {
  const candidate = Buffer.from(hashPin(pin, saltHex).hash, 'hex');
  const stored = Buffer.from(storedHashHex, 'hex');
  if (candidate.length !== stored.length) return false;
  return timingSafeEqual(candidate, stored);
}

function currentMonthIST(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit'
  });
  const parts = formatter.formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  return `${y}-${m}`;
}

function assertStaff(token: Record<string, unknown> | undefined) {
  if (!token || !['ceo', 'head_teacher', 'teacher'].includes(String(token.role))) {
    throw new HttpsError('permission-denied', 'Staff authentication required.');
  }
}

function assertGlobalAdmin(token: Record<string, unknown> | undefined) {
  if (!token || !['ceo', 'head_teacher'].includes(String(token.role))) {
    throw new HttpsError('permission-denied', 'CEO or Head Teacher permission required.');
  }
}

/**
 * 1. One-time CEO bootstrap (only works when zero CEO accounts exist).
 * Set BOOTSTRAP_SECRET in Cloud Functions environment variables before deploying.
 */
export const bootstrapCeo = onCall(
  { region: REGION, secrets: ['BOOTSTRAP_SECRET'] },
  async (req) => {
  const configuredSecret = process.env.BOOTSTRAP_SECRET;
  if (!configuredSecret) {
    throw new HttpsError('failed-precondition', 'BOOTSTRAP_SECRET environment variable is not configured.');
  }
  const { secret, userId, name, pin, phone } = req.data ?? {};
  if (secret !== configuredSecret) {
    throw new HttpsError('permission-denied', 'Invalid bootstrap secret.');
  }
  const cleanId = normalizeId(userId);
  if (!cleanId || typeof name !== 'string' || !name.trim() || !isValidPin(pin)) {
    throw new HttpsError('invalid-argument', 'Valid userId, name, and 4-8 digit PIN are required.');
  }

  const existingCeo = await db.collection('users').where('role', '==', 'ceo').limit(1).get();
  if (!existingCeo.empty) {
    throw new HttpsError('already-exists', 'A CEO account already exists.');
  }

  const now = new Date().toISOString();
  const { hash, salt } = hashPin(pin);
  const profile = {
    id: cleanId,
    name: name.trim(),
    role: 'ceo' as UserRole,
    status: 'active',
    branchId: null,
    phone: typeof phone === 'string' ? phone.trim() : '',
    canEditFee: true,
    joinedAt: now.slice(0, 10),
    updatedAt: now
  };

  await auth.createUser({ uid: cleanId, displayName: profile.name }).catch((err: { code?: string }) => {
    if (err.code !== 'auth/uid-already-exists') throw err;
  });
  await auth.setCustomUserClaims(cleanId, { role: 'ceo', branchId: null, canEditFee: true });

  const batch = db.batch();
  batch.set(db.doc(`users/${cleanId}`), profile);
  batch.set(db.doc(`authCredentials/${cleanId}`), {
    pinHash: hash,
    pinSalt: salt,
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: now
  } satisfies AuthCredentialDoc);
  batch.set(
    db.doc('settings/coaching'),
    {
      centreName: 'Rising Coaching Centre',
      tagline: 'Learn Today, Lead Tomorrow',
      globalMonthlyFeeDefault: 1200,
      dueDayOfMonth: 10,
      autoDueScheduleLabel: '1st of every month at 12:05 AM IST',
      currencySymbol: '₹',
      contactPhone: profile.phone,
      updatedAt: now
    },
    { merge: true }
  );
  await batch.commit();

  return { ok: true, user: profile };
});

/**
 * 2. Custom ID + PIN login (no email required).
 * Verifies salted scrypt hash in server-only `authCredentials` collection
 * and mints a signed Firebase Auth Custom Token with role & branch claims.
 */
export const loginWithPin = onCall({ region: REGION }, async (req) => {
  const userId = normalizeId(req.data?.userId);
  const pin = typeof req.data?.pin === 'string' ? req.data.pin.trim() : '';

  if (!userId || !isValidPin(pin)) {
    throw new HttpsError('invalid-argument', 'Enter a valid Coaching ID and 4-8 digit PIN.');
  }

  const [userSnap, credSnap] = await Promise.all([
    db.doc(`users/${userId}`).get(),
    db.doc(`authCredentials/${userId}`).get()
  ]);

  if (!userSnap.exists || !credSnap.exists) {
    throw new HttpsError('unauthenticated', 'Invalid Coaching ID or PIN.');
  }

  const user = { id: userSnap.id, ...userSnap.data() } as Record<string, unknown>;
  if (user.status !== 'active') {
    throw new HttpsError('permission-denied', 'Account is deactivated. Contact administration.');
  }

  const cred = credSnap.data() as AuthCredentialDoc;
  if (cred.lockedUntil && Date.parse(cred.lockedUntil) > Date.now()) {
    throw new HttpsError('resource-exhausted', 'Account temporarily locked after failed attempts. Try again later.');
  }

  const valid = verifyPin(pin, cred.pinSalt, cred.pinHash);
  if (!valid) {
    const failedAttempts = (cred.failedAttempts ?? 0) + 1;
    const lockedUntil =
      failedAttempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS).toISOString() : null;
    await credSnap.ref.update({
      failedAttempts,
      lockedUntil,
      updatedAt: new Date().toISOString()
    });
    throw new HttpsError('unauthenticated', 'Invalid Coaching ID or PIN.');
  }

  // Reset failed attempt counter on success
  if (cred.failedAttempts > 0 || cred.lockedUntil) {
    await credSnap.ref.update({
      failedAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date().toISOString()
    });
  }

  const claims = {
    role: String(user.role),
    branchId: (user.branchId as string | null) ?? null,
    canEditFee: user.role === 'ceo' ? true : Boolean(user.canEditFee)
  };

  await auth.setCustomUserClaims(userId, claims);
  const customToken = await auth.createCustomToken(userId, claims);

  return { customToken, user };
});

/**
 * 3. Create unlimited users (CEO, Head Teacher, Teachers, Students) dynamically.
 */
export const createUserAccount = onCall({ region: REGION }, async (req) => {
  const caller = req.auth?.token;
  assertStaff(caller);

  const callerRole = String(caller!.role) as UserRole;
  const callerBranchId = (caller!.branchId as string | null) ?? null;

  const data = req.data ?? {};
  const userId = normalizeId(data.id);
  const role = String(data.role) as UserRole;
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const pin = typeof data.pin === 'string' ? data.pin.trim() : '';

  if (!userId || !name || !isValidPin(pin)) {
    throw new HttpsError('invalid-argument', 'Valid ID, name, and 4-8 digit PIN are required.');
  }
  if (!['ceo', 'head_teacher', 'teacher', 'student'].includes(role)) {
    throw new HttpsError('invalid-argument', 'Invalid user role.');
  }
  if (callerRole === 'teacher' && role !== 'student') {
    throw new HttpsError('permission-denied', 'Teachers can only create student accounts.');
  }
  if (callerRole === 'head_teacher' && (role === 'ceo' || role === 'head_teacher')) {
    throw new HttpsError('permission-denied', 'Only CEO can create CEO or Head Teacher accounts.');
  }

  const branchId =
    role === 'ceo' || role === 'head_teacher'
      ? null
      : callerRole === 'teacher'
        ? callerBranchId
        : (typeof data.branchId === 'string' ? data.branchId.trim() : null);

  if ((role === 'teacher' || role === 'student') && !branchId) {
    throw new HttpsError('invalid-argument', 'Teachers and students must belong to a branch.');
  }

  const existing = await db.doc(`users/${userId}`).get();
  if (existing.exists) {
    throw new HttpsError('already-exists', `User ID "${userId}" already exists.`);
  }

  const now = new Date().toISOString();
  const canEditFee =
    role === 'ceo'
      ? true
      : role === 'student'
        ? false
        : callerRole === 'ceo' || callerRole === 'head_teacher'
          ? Boolean(data.canEditFee)
          : false;

  const profile = {
    id: userId,
    name,
    role,
    status: 'active',
    branchId,
    phone: typeof data.phone === 'string' ? data.phone.trim() : '',
    guardianName: typeof data.guardianName === 'string' ? data.guardianName.trim() : null,
    guardianPhone: typeof data.guardianPhone === 'string' ? data.guardianPhone.trim() : null,
    batch: typeof data.batch === 'string' ? data.batch.trim() : null,
    subjects: Array.isArray(data.subjects) ? data.subjects.map(String).slice(0, 12) : [],
    customMonthlyFee:
      role === 'student' && data.customMonthlyFee != null && Number(data.customMonthlyFee) > 0
        ? Number(data.customMonthlyFee)
        : null,
    teacherMonthlyFee:
      role === 'teacher' || role === 'head_teacher' ? Math.max(0, Number(data.teacherMonthlyFee ?? 0)) : null,
    teacherFeeNote: typeof data.teacherFeeNote === 'string' ? data.teacherFeeNote.trim() : null,
    canEditFee,
    joinedAt: now.slice(0, 10),
    updatedAt: now
  };

  const { hash, salt } = hashPin(pin);

  await auth.createUser({ uid: userId, displayName: name }).catch((err: { code?: string }) => {
    if (err.code !== 'auth/uid-already-exists') throw err;
  });
  await auth.setCustomUserClaims(userId, { role, branchId, canEditFee });

  const batch = db.batch();
  batch.set(db.doc(`users/${userId}`), profile);
  batch.set(db.doc(`authCredentials/${userId}`), {
    pinHash: hash,
    pinSalt: salt,
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: now
  } satisfies AuthCredentialDoc);
  await batch.commit();

  return { user: profile };
});

/**
 * 4. Update user profile, status, branch assignment, or Edit Fee permission.
 */
export const updateUserAccount = onCall({ region: REGION }, async (req) => {
  const caller = req.auth?.token;
  assertStaff(caller);

  const callerRole = String(caller!.role) as UserRole;
  const callerBranchId = (caller!.branchId as string | null) ?? null;

  const targetId = normalizeId(req.data?.userId);
  const updates = (req.data?.updates ?? {}) as Record<string, unknown>;
  const targetRef = db.doc(`users/${targetId}`);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new HttpsError('not-found', 'User not found.');

  const target = targetSnap.data()!;
  if (callerRole === 'teacher') {
    if (target.role !== 'student' || target.branchId !== callerBranchId) {
      throw new HttpsError('permission-denied', 'Teachers can only manage students in their own branch.');
    }
  }
  if (callerRole === 'head_teacher' && target.role === 'ceo') {
    throw new HttpsError('permission-denied', 'Head Teacher cannot modify CEO accounts.');
  }

  const allowed: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  for (const key of ['name', 'phone', 'batch', 'guardianName', 'guardianPhone', 'subjects', 'status', 'teacherFeeNote']) {
    if (key in updates) allowed[key] = updates[key];
  }
  if ((callerRole === 'ceo' || callerRole === 'head_teacher') && target.role !== 'ceo') {
    if ('branchId' in updates && (target.role === 'teacher' || target.role === 'student')) {
      allowed.branchId = updates.branchId;
    }
    if ('canEditFee' in updates && target.role !== 'student') {
      allowed.canEditFee = Boolean(updates.canEditFee);
    }
  }

  await targetRef.update(allowed);

  // Sync Firebase Auth custom claims whenever role/branch/permission changes
  const nextBranch = ('branchId' in allowed ? allowed.branchId : target.branchId) as string | null;
  const nextEditFee =
    target.role === 'ceo'
      ? true
      : ('canEditFee' in allowed ? Boolean(allowed.canEditFee) : Boolean(target.canEditFee));
  await auth.setCustomUserClaims(targetId, {
    role: target.role,
    branchId: nextBranch,
    canEditFee: nextEditFee
  });

  if (
    allowed.status === 'inactive' ||
    'branchId' in allowed ||
    'canEditFee' in allowed
  ) {
    await auth.revokeRefreshTokens(targetId);
  }

  return { ok: true };
});

/**
 * 5. Reset a user's PIN securely (server-side scrypt hash).
 */
export const updateUserPin = onCall({ region: REGION }, async (req) => {
  const caller = req.auth?.token;
  assertStaff(caller);

  const callerRole = String(caller!.role) as UserRole;
  const callerBranchId = (caller!.branchId as string | null) ?? null;

  const targetId = normalizeId(req.data?.userId);
  const newPin = typeof req.data?.newPin === 'string' ? req.data.newPin.trim() : '';
  if (!isValidPin(newPin)) {
    throw new HttpsError('invalid-argument', 'New PIN must be 4-8 numeric digits.');
  }

  const targetSnap = await db.doc(`users/${targetId}`).get();
  if (!targetSnap.exists) throw new HttpsError('not-found', 'User not found.');
  const target = targetSnap.data()!;

  if (callerRole === 'teacher' && (target.role !== 'student' || target.branchId !== callerBranchId)) {
    throw new HttpsError('permission-denied', 'Teachers can only reset PINs for students in their branch.');
  }
  if (callerRole === 'head_teacher' && target.role === 'ceo') {
    throw new HttpsError('permission-denied', 'Only CEO can reset a CEO PIN.');
  }

  const { hash, salt } = hashPin(newPin);
  await db.doc(`authCredentials/${targetId}`).set({
    pinHash: hash,
    pinSalt: salt,
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: new Date().toISOString()
  } satisfies AuthCredentialDoc);

  return { ok: true };
});

/**
 * 6. Dedicated Edit Fee endpoint for Student recurring base fee AND Teacher monthly fee.
 * Requires `canEditFee` permission or CEO role. Always writes an immutable audit log.
 */
export const editUserFee = onCall({ region: REGION }, async (req) => {
  const caller = req.auth?.token;
  assertStaff(caller);

  const callerRole = String(caller!.role) as UserRole;
  const callerBranchId = (caller!.branchId as string | null) ?? null;
  const callerCanEditFee = callerRole === 'ceo' || Boolean(caller!.canEditFee);
  if (!callerCanEditFee) {
    throw new HttpsError('permission-denied', 'You do not have the "Edit Fee" permission.');
  }

  const targetId = normalizeId(req.data?.targetUserId);
  const rawNewAmount = req.data?.newAmount;
  const reason = typeof req.data?.reason === 'string' ? req.data.reason.trim() : '';
  if (!reason) throw new HttpsError('invalid-argument', 'A reason is required for fee adjustments.');

  const targetRef = db.doc(`users/${targetId}`);
  const [targetSnap, callerSnap] = await Promise.all([
    targetRef.get(),
    db.doc(`users/${req.auth!.uid}`).get()
  ]);
  if (!targetSnap.exists) throw new HttpsError('not-found', 'Target user not found.');
  const target = targetSnap.data()!;
  const callerName = (callerSnap.data()?.name as string | undefined) || String(req.auth!.uid);

  const isTeacher = target.role === 'teacher' || target.role === 'head_teacher';
  if (callerRole === 'teacher') {
    if (isTeacher || target.branchId !== callerBranchId) {
      throw new HttpsError('permission-denied', 'Teachers can only edit student fees inside their branch.');
    }
  }

  const now = new Date().toISOString();
  const cleanAmount = rawNewAmount === null ? null : Math.max(0, Number(rawNewAmount));
  if (cleanAmount !== null && !Number.isFinite(cleanAmount)) {
    throw new HttpsError('invalid-argument', 'Invalid fee amount.');
  }

  const oldAmount = isTeacher ? Number(target.teacherMonthlyFee ?? 0) : Number(target.customMonthlyFee ?? 0);
  const logId = `EDIT-${Date.now()}-${randomBytes(2).toString('hex').toUpperCase()}`;

  const batch = db.batch();
  if (isTeacher) {
    batch.update(targetRef, {
      teacherMonthlyFee: cleanAmount ?? 0,
      teacherFeeNote: reason,
      updatedAt: now
    });
  } else {
    batch.update(targetRef, {
      customMonthlyFee: cleanAmount,
      updatedAt: now
    });
  }

  batch.set(db.doc(`feeEditLogs/${logId}`), {
    id: logId,
    targetType: isTeacher ? 'teacher_fee' : 'student_base_fee',
    targetId,
    targetName: `${target.name} (${isTeacher ? 'Teacher Monthly Fee' : 'Recurring Monthly Fee'})`,
    branchId: target.branchId ?? null,
    oldAmount,
    newAmount: cleanAmount ?? 0,
    reason,
    editedBy: req.auth!.uid,
    editedByName: callerName,
    editedByRole: callerRole,
    editedAt: now
  });

  await batch.commit();
  return { ok: true, logId };
});

/**
 * Core idempotent Monthly Auto-Due Generation algorithm.
 * - Uses deterministic ID: monthly_${studentId}_${YYYY-MM}
 * - Skips closed branches (soft-deleted) and inactive students
 * - Batches writes in chunks of 400 to support unlimited students cleanly
 */
async function generateMonthlyDuesInternal(monthKey: string, triggerType: 'scheduled' | 'manual', triggeredBy: string) {
  const now = new Date().toISOString();

  const [branchesSnap, studentsSnap, settingsSnap, existingDuesSnap] = await Promise.all([
    db.collection('branches').where('status', '==', 'active').get(),
    db.collection('users').where('role', '==', 'student').where('status', '==', 'active').get(),
    db.doc('settings/coaching').get(),
    db.collection('dues').where('month', '==', monthKey).select().get()
  ]);

  const activeBranches = new Map<string, { id: string; name: string; monthlyFeeDefault: number }>();
  branchesSnap.forEach((docSnap) => {
    const b = docSnap.data();
    activeBranches.set(docSnap.id, {
      id: docSnap.id,
      name: String(b.name || docSnap.id),
      monthlyFeeDefault: Number(b.monthlyFeeDefault ?? 0)
    });
  });

  const existingIds = new Set(existingDuesSnap.docs.map((d) => d.id));
  const settings = settingsSnap.data() ?? {};
  const globalDefault = Number(settings.globalMonthlyFeeDefault ?? 1200);
  const dueDay = String(Math.min(28, Math.max(1, Number(settings.dueDayOfMonth ?? 10)))).padStart(2, '0');

  let generatedCount = 0;
  let skippedExistingCount = 0;
  let skippedClosedBranchCount = 0;
  let totalAmountGenerated = 0;

  let batch = db.batch();
  let opsInBatch = 0;

  for (const stuSnap of studentsSnap.docs) {
    const s = stuSnap.data();
    const branchId = typeof s.branchId === 'string' ? s.branchId : '';
    const branch = activeBranches.get(branchId);

    if (!branch) {
      skippedClosedBranchCount++;
      continue;
    }

    const dueId = `monthly_${stuSnap.id}_${monthKey}`;
    if (existingIds.has(dueId)) {
      skippedExistingCount++;
      continue;
    }

    const feeAmount =
      s.customMonthlyFee != null && Number(s.customMonthlyFee) > 0
        ? Number(s.customMonthlyFee)
        : branch.monthlyFeeDefault || globalDefault;

    batch.set(db.doc(`dues/${dueId}`), {
      id: dueId,
      studentId: stuSnap.id,
      studentName: String(s.name || stuSnap.id),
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
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: 'Auto Monthly Scheduler',
      createdAt: now,
      updatedAt: now
    });

    generatedCount++;
    totalAmountGenerated += feeAmount;
    opsInBatch++;

    if (opsInBatch >= BATCH_CHUNK_SIZE) {
      await batch.commit();
      batch = db.batch();
      opsInBatch = 0;
    }
  }

  if (opsInBatch > 0) {
    await batch.commit();
  }

  const log = {
    id: `RUN-${monthKey}-${Date.now()}`,
    month: monthKey,
    triggerType,
    generatedCount,
    skippedExistingCount,
    skippedClosedBranchCount,
    totalAmountGenerated,
    triggeredBy,
    executedAt: now
  };
  await db.doc(`dueGenerationLogs/${log.id}`).set(log);
  logger.info('Monthly auto-due generation complete', log);
  return log;
}

/**
 * 7. Scheduled Cloud Function: Runs at 12:05 AM IST on the 1st of every month.
 */
export const scheduledMonthlyDueGenerator = onSchedule(
  {
    schedule: '5 0 1 * *',
    timeZone: TIME_ZONE,
    region: REGION,
    memory: '512MiB'
  },
  async () => {
    const monthKey = currentMonthIST();
    await generateMonthlyDuesInternal(monthKey, 'scheduled', 'Cloud Scheduler (5 0 1 * * IST)');
  }
);

/**
 * 8. Manual trigger callable for CEO / Head Teacher (testing or catch-up run).
 */
export const triggerMonthlyDueGeneration = onCall({ region: REGION }, async (req) => {
  const caller = req.auth?.token;
  assertGlobalAdmin(caller);

  const month = typeof req.data?.month === 'string' ? req.data.month.trim() : currentMonthIST();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new HttpsError('invalid-argument', 'Month must be in YYYY-MM format.');
  }

  return generateMonthlyDuesInternal(month, 'manual', String(req.auth!.uid));
});
