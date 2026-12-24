import type {
  AppDataSnapshot,
  AppUser,
  Branch,
  CoachingSettings,
  Due,
  DueGenerationLog,
  FeeEditLog,
  Payment
} from '../types/models';
import { getCurrentMonthKey } from './format';

function prevMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function createInitialSeed(): AppDataSnapshot {
  const currentMonth = getCurrentMonthKey();
  const lastMonth = prevMonth(currentMonth);
  const now = new Date().toISOString();

  const settings: CoachingSettings = {
    centreName: 'Rising Coaching Centre',
    tagline: 'Learn Today, Lead Tomorrow',
    globalMonthlyFeeDefault: 1200,
    dueDayOfMonth: 10,
    autoDueScheduleLabel: '1st of every month at 12:05 AM IST',
    currencySymbol: '₹',
    contactPhone: '9749949417',
    updatedAt: now
  };

  const branches: Branch[] = [
    {
      id: 'BR-MAIN',
      name: 'Main Campus',
      code: 'MAIN',
      address: 'Station Road, Near City Library',
      phone: '9800112201',
      monthlyFeeDefault: 1200,
      status: 'active',
      createdAt: '2025-01-10T09:00:00.000Z',
      updatedAt: now,
      closedAt: null,
      closedReason: null
    },
    {
      id: 'BR-NORTH',
      name: 'North Wing',
      code: 'NORTH',
      address: 'College More, 2nd Floor Plaza',
      phone: '9800112202',
      monthlyFeeDefault: 1400,
      status: 'active',
      createdAt: '2025-06-15T09:00:00.000Z',
      updatedAt: now,
      closedAt: null,
      closedReason: null
    },
    {
      id: 'BR-OLDTOWN',
      name: 'Old Town Annex',
      code: 'OLD',
      address: 'Market Lane, Block B (Archived)',
      phone: '9800112203',
      monthlyFeeDefault: 1000,
      status: 'closed',
      createdAt: '2024-03-01T09:00:00.000Z',
      updatedAt: '2026-08-31T18:30:00.000Z',
      closedAt: '2026-08-31T18:30:00.000Z',
      closedReason: 'Merged into Main Campus batch rooms; all payment history preserved.'
    }
  ];

  const users: AppUser[] = [
    {
      id: 'RCC-CEO-001',
      name: 'Asmamul Sk',
      role: 'ceo',
      status: 'active',
      branchId: null,
      phone: '9749949417',
      canEditFee: true,
      joinedAt: '2024-01-01',
      updatedAt: now
    },
    {
      id: 'RCC-HT-001',
      name: 'Dr. Farhan Ahmed',
      role: 'head_teacher',
      status: 'active',
      branchId: null,
      phone: '9830011220',
      subjects: ['Mathematics', 'Physics'],
      teacherMonthlyFee: 28000,
      teacherFeeNote: 'Head Faculty Monthly Honorarium',
      canEditFee: true,
      joinedAt: '2024-02-01',
      updatedAt: now
    },
    {
      id: 'RCC-TCH-001',
      name: 'Sadia Khatun',
      role: 'teacher',
      status: 'active',
      branchId: 'BR-MAIN',
      phone: '9830044551',
      subjects: ['Biology', 'Chemistry'],
      teacherMonthlyFee: 16500,
      teacherFeeNote: 'Senior Faculty — Main Campus',
      canEditFee: true,
      joinedAt: '2025-01-15',
      updatedAt: now
    },
    {
      id: 'RCC-TCH-002',
      name: 'Sourav Mondal',
      role: 'teacher',
      status: 'active',
      branchId: 'BR-NORTH',
      phone: '9830044552',
      subjects: ['English', 'History'],
      teacherMonthlyFee: 14500,
      teacherFeeNote: 'Faculty — North Wing',
      canEditFee: false,
      joinedAt: '2025-07-01',
      updatedAt: now
    },
    {
      id: 'RCC-STU-1001',
      name: 'Ayaan Hossain',
      role: 'student',
      status: 'active',
      branchId: 'BR-MAIN',
      phone: '9123400001',
      guardianName: 'Rafiqul Hossain',
      guardianPhone: '9123401001',
      batch: 'Class 10 — Science',
      customMonthlyFee: null,
      canEditFee: false,
      joinedAt: '2025-02-10',
      updatedAt: now
    },
    {
      id: 'RCC-STU-1002',
      name: 'Priya Das',
      role: 'student',
      status: 'active',
      branchId: 'BR-MAIN',
      phone: '9123400002',
      guardianName: 'Subhash Das',
      guardianPhone: '9123401002',
      batch: 'Class 12 — NEET',
      customMonthlyFee: 1000,
      canEditFee: false,
      joinedAt: '2025-03-04',
      updatedAt: now
    },
    {
      id: 'RCC-STU-1003',
      name: 'Rohan Banerjee',
      role: 'student',
      status: 'active',
      branchId: 'BR-MAIN',
      phone: '9123400003',
      guardianName: 'Anil Banerjee',
      guardianPhone: '9123401003',
      batch: 'Class 9 — Foundation',
      customMonthlyFee: null,
      canEditFee: false,
      joinedAt: '2025-04-12',
      updatedAt: now
    },
    {
      id: 'RCC-STU-1004',
      name: 'Neha Parveen',
      role: 'student',
      status: 'active',
      branchId: 'BR-NORTH',
      phone: '9123400004',
      guardianName: 'Imran Parveen',
      guardianPhone: '9123401004',
      batch: 'Class 12 — JEE',
      customMonthlyFee: 1250,
      canEditFee: false,
      joinedAt: '2025-06-20',
      updatedAt: now
    },
    {
      id: 'RCC-STU-1005',
      name: 'Arjun Roy',
      role: 'student',
      status: 'active',
      branchId: 'BR-NORTH',
      phone: '9123400005',
      guardianName: 'Tapas Roy',
      guardianPhone: '9123401005',
      batch: 'Class 11 — Science',
      customMonthlyFee: null,
      canEditFee: false,
      joinedAt: '2025-07-11',
      updatedAt: now
    },
    {
      id: 'RCC-STU-1006',
      name: 'Tanvir Alam',
      role: 'student',
      status: 'active',
      branchId: 'BR-OLDTOWN',
      phone: '9123400006',
      guardianName: 'Salim Alam',
      guardianPhone: '9123401006',
      batch: 'Class 10 — Archived Batch',
      customMonthlyFee: null,
      canEditFee: false,
      joinedAt: '2024-05-01',
      updatedAt: '2026-08-31T18:30:00.000Z'
    }
  ];

  const dues: Due[] = [
    {
      id: `monthly_RCC-STU-1001_${lastMonth}`,
      studentId: 'RCC-STU-1001',
      studentName: 'Ayaan Hossain',
      branchId: 'BR-MAIN',
      branchName: 'Main Campus',
      title: `Monthly Tuition — ${lastMonth}`,
      category: 'tuition',
      type: 'auto_monthly',
      month: lastMonth,
      originalAmount: 1200,
      amount: 1200,
      paidAmount: 1200,
      status: 'paid',
      dueDate: `${lastMonth}-10`,
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: 'Auto Monthly Scheduler',
      createdAt: `${lastMonth}-01T00:05:00.000Z`,
      updatedAt: `${lastMonth}-08T11:20:00.000Z`
    },
    {
      id: `monthly_RCC-STU-1001_${currentMonth}`,
      studentId: 'RCC-STU-1001',
      studentName: 'Ayaan Hossain',
      branchId: 'BR-MAIN',
      branchName: 'Main Campus',
      title: `Monthly Tuition — ${currentMonth}`,
      category: 'tuition',
      type: 'auto_monthly',
      month: currentMonth,
      originalAmount: 1200,
      amount: 1200,
      paidAmount: 600,
      status: 'partial',
      dueDate: `${currentMonth}-10`,
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: 'Auto Monthly Scheduler',
      createdAt: `${currentMonth}-01T00:05:00.000Z`,
      updatedAt: `${currentMonth}-06T15:10:00.000Z`
    },
    {
      id: `manual_exam_1001_${currentMonth}`,
      studentId: 'RCC-STU-1001',
      studentName: 'Ayaan Hossain',
      branchId: 'BR-MAIN',
      branchName: 'Main Campus',
      title: 'Term 2 Mock Test Series',
      category: 'exam_fee',
      type: 'manual',
      month: currentMonth,
      originalAmount: 350,
      amount: 350,
      paidAmount: 0,
      status: 'unpaid',
      dueDate: `${currentMonth}-18`,
      notes: 'Includes OMR sheets and printed solutions',
      createdBy: 'RCC-TCH-001',
      createdByName: 'Sadia Khatun',
      createdAt: `${currentMonth}-04T10:30:00.000Z`,
      updatedAt: `${currentMonth}-04T10:30:00.000Z`
    },
    {
      id: `monthly_RCC-STU-1002_${currentMonth}`,
      studentId: 'RCC-STU-1002',
      studentName: 'Priya Das',
      branchId: 'BR-MAIN',
      branchName: 'Main Campus',
      title: `Monthly Tuition — ${currentMonth}`,
      category: 'tuition',
      type: 'auto_monthly',
      month: currentMonth,
      originalAmount: 1200,
      amount: 1000,
      paidAmount: 1000,
      status: 'paid',
      dueDate: `${currentMonth}-10`,
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: 'Auto Monthly Scheduler',
      createdAt: `${currentMonth}-01T00:05:00.000Z`,
      updatedAt: `${currentMonth}-05T09:15:00.000Z`,
      lastEditedBy: 'RCC-CEO-001',
      lastEditedByName: 'Asmamul Sk',
      lastEditReason: 'Merit scholarship discount (-₹200)'
    },
    {
      id: `monthly_RCC-STU-1003_${currentMonth}`,
      studentId: 'RCC-STU-1003',
      studentName: 'Rohan Banerjee',
      branchId: 'BR-MAIN',
      branchName: 'Main Campus',
      title: `Monthly Tuition — ${currentMonth}`,
      category: 'tuition',
      type: 'auto_monthly',
      month: currentMonth,
      originalAmount: 1200,
      amount: 1200,
      paidAmount: 0,
      status: 'unpaid',
      dueDate: `${currentMonth}-10`,
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: 'Auto Monthly Scheduler',
      createdAt: `${currentMonth}-01T00:05:00.000Z`,
      updatedAt: `${currentMonth}-01T00:05:00.000Z`
    },
    {
      id: `monthly_RCC-STU-1004_${currentMonth}`,
      studentId: 'RCC-STU-1004',
      studentName: 'Neha Parveen',
      branchId: 'BR-NORTH',
      branchName: 'North Wing',
      title: `Monthly Tuition — ${currentMonth}`,
      category: 'tuition',
      type: 'auto_monthly',
      month: currentMonth,
      originalAmount: 1400,
      amount: 1250,
      paidAmount: 0,
      status: 'unpaid',
      dueDate: `${currentMonth}-10`,
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: 'Auto Monthly Scheduler',
      createdAt: `${currentMonth}-01T00:05:00.000Z`,
      updatedAt: `${currentMonth}-02T11:00:00.000Z`,
      lastEditedBy: 'RCC-HT-001',
      lastEditedByName: 'Dr. Farhan Ahmed',
      lastEditReason: 'Sibling concession approved'
    },
    {
      id: `monthly_RCC-STU-1005_${currentMonth}`,
      studentId: 'RCC-STU-1005',
      studentName: 'Arjun Roy',
      branchId: 'BR-NORTH',
      branchName: 'North Wing',
      title: `Monthly Tuition — ${currentMonth}`,
      category: 'tuition',
      type: 'auto_monthly',
      month: currentMonth,
      originalAmount: 1400,
      amount: 1400,
      paidAmount: 1400,
      status: 'paid',
      dueDate: `${currentMonth}-10`,
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: 'Auto Monthly Scheduler',
      createdAt: `${currentMonth}-01T00:05:00.000Z`,
      updatedAt: `${currentMonth}-07T16:40:00.000Z`
    },
    {
      id: `manual_fine_1005_${currentMonth}`,
      studentId: 'RCC-STU-1005',
      studentName: 'Arjun Roy',
      branchId: 'BR-NORTH',
      branchName: 'North Wing',
      title: 'Lab Manual Booklet',
      category: 'study_material',
      type: 'manual',
      month: currentMonth,
      originalAmount: 250,
      amount: 250,
      paidAmount: 0,
      status: 'unpaid',
      dueDate: `${currentMonth}-20`,
      createdBy: 'RCC-HT-001',
      createdByName: 'Dr. Farhan Ahmed',
      createdAt: `${currentMonth}-08T14:00:00.000Z`,
      updatedAt: `${currentMonth}-08T14:00:00.000Z`
    },
    {
      id: 'monthly_RCC-STU-1006_2026-08',
      studentId: 'RCC-STU-1006',
      studentName: 'Tanvir Alam',
      branchId: 'BR-OLDTOWN',
      branchName: 'Old Town Annex',
      title: 'Monthly Tuition — 2026-08',
      category: 'tuition',
      type: 'auto_monthly',
      month: '2026-08',
      originalAmount: 1000,
      amount: 1000,
      paidAmount: 1000,
      status: 'paid',
      dueDate: '2026-08-10',
      notes: 'Historical record kept after Old Town Annex soft-closed.',
      createdBy: 'SYSTEM_SCHEDULER',
      createdByName: 'Auto Monthly Scheduler',
      createdAt: '2026-08-01T00:05:00.000Z',
      updatedAt: '2026-08-09T12:15:00.000Z'
    }
  ];

  const payments: Payment[] = [
    {
      id: 'PAY-1001',
      receiptNo: `RCC-REC-${lastMonth.replace('-', '')}-1041`,
      dueId: `monthly_RCC-STU-1001_${lastMonth}`,
      dueTitle: `Monthly Tuition — ${lastMonth}`,
      studentId: 'RCC-STU-1001',
      studentName: 'Ayaan Hossain',
      branchId: 'BR-MAIN',
      branchName: 'Main Campus',
      amount: 1200,
      method: 'upi',
      reference: 'UPI-63490128',
      collectedBy: 'RCC-TCH-001',
      collectedByName: 'Sadia Khatun',
      collectedAt: `${lastMonth}-08T11:20:00.000Z`
    },
    {
      id: 'PAY-1002',
      receiptNo: `RCC-REC-${currentMonth.replace('-', '')}-2018`,
      dueId: `monthly_RCC-STU-1001_${currentMonth}`,
      dueTitle: `Monthly Tuition — ${currentMonth}`,
      studentId: 'RCC-STU-1001',
      studentName: 'Ayaan Hossain',
      branchId: 'BR-MAIN',
      branchName: 'Main Campus',
      amount: 600,
      method: 'cash',
      collectedBy: 'RCC-TCH-001',
      collectedByName: 'Sadia Khatun',
      collectedAt: `${currentMonth}-06T15:10:00.000Z`,
      notes: 'Partial installment received at desk'
    },
    {
      id: 'PAY-1003',
      receiptNo: `RCC-REC-${currentMonth.replace('-', '')}-2025`,
      dueId: `monthly_RCC-STU-1002_${currentMonth}`,
      dueTitle: `Monthly Tuition — ${currentMonth}`,
      studentId: 'RCC-STU-1002',
      studentName: 'Priya Das',
      branchId: 'BR-MAIN',
      branchName: 'Main Campus',
      amount: 1000,
      method: 'upi',
      reference: 'UPI-88120941',
      collectedBy: 'RCC-CEO-001',
      collectedByName: 'Asmamul Sk',
      collectedAt: `${currentMonth}-05T09:15:00.000Z`
    },
    {
      id: 'PAY-1004',
      receiptNo: `RCC-REC-${currentMonth.replace('-', '')}-2044`,
      dueId: `monthly_RCC-STU-1005_${currentMonth}`,
      dueTitle: `Monthly Tuition — ${currentMonth}`,
      studentId: 'RCC-STU-1005',
      studentName: 'Arjun Roy',
      branchId: 'BR-NORTH',
      branchName: 'North Wing',
      amount: 1400,
      method: 'bank_transfer',
      reference: 'IMPS-9940213',
      collectedBy: 'RCC-HT-001',
      collectedByName: 'Dr. Farhan Ahmed',
      collectedAt: `${currentMonth}-07T16:40:00.000Z`
    },
    {
      id: 'PAY-0990',
      receiptNo: 'RCC-REC-202608-0881',
      dueId: 'monthly_RCC-STU-1006_2026-08',
      dueTitle: 'Monthly Tuition — 2026-08',
      studentId: 'RCC-STU-1006',
      studentName: 'Tanvir Alam',
      branchId: 'BR-OLDTOWN',
      branchName: 'Old Town Annex',
      amount: 1000,
      method: 'cash',
      collectedBy: 'RCC-CEO-001',
      collectedByName: 'Asmamul Sk',
      collectedAt: '2026-08-09T12:15:00.000Z'
    }
  ];

  const feeEditLogs: FeeEditLog[] = [
    {
      id: 'EDIT-1001',
      targetType: 'student_due',
      targetId: `monthly_RCC-STU-1002_${currentMonth}`,
      targetName: `Priya Das — Monthly Tuition (${currentMonth})`,
      branchId: 'BR-MAIN',
      oldAmount: 1200,
      newAmount: 1000,
      reason: 'Merit scholarship discount (-₹200)',
      editedBy: 'RCC-CEO-001',
      editedByName: 'Asmamul Sk',
      editedByRole: 'ceo',
      editedAt: `${currentMonth}-02T10:00:00.000Z`
    },
    {
      id: 'EDIT-1002',
      targetType: 'teacher_fee',
      targetId: 'RCC-TCH-001',
      targetName: 'Sadia Khatun (Teacher Monthly Fee)',
      branchId: 'BR-MAIN',
      oldAmount: 15000,
      newAmount: 16500,
      reason: 'Annual increment for Chemistry batch expansion',
      editedBy: 'RCC-CEO-001',
      editedByName: 'Asmamul Sk',
      editedByRole: 'ceo',
      editedAt: `${lastMonth}-28T17:30:00.000Z`
    }
  ];

  const dueGenerationLogs: DueGenerationLog[] = [
    {
      id: `RUN-${currentMonth}-01`,
      month: currentMonth,
      triggerType: 'scheduled',
      generatedCount: 5,
      skippedExistingCount: 0,
      skippedClosedBranchCount: 1,
      totalAmountGenerated: 6250,
      triggeredBy: 'Cloud Scheduler (05 00 01 * * IST)',
      executedAt: `${currentMonth}-01T00:05:00.000Z`
    }
  ];

  return {
    mode: 'sandbox',
    branches,
    users,
    dues,
    payments,
    feeEditLogs,
    dueGenerationLogs,
    settings
  };
}

/**
 * Sandbox-only demo PIN map (never used when live Firebase backend is configured).
 * Live mode verifies salted scrypt hashes strictly inside Firebase Cloud Functions.
 */
export const SANDBOX_INITIAL_PINS: Record<string, string> = {
  'RCC-CEO-001': '1234',
  'RCC-HT-001': '2345',
  'RCC-TCH-001': '3456',
  'RCC-TCH-002': '3456',
  'RCC-STU-1001': '4567',
  'RCC-STU-1002': '4567',
  'RCC-STU-1003': '4567',
  'RCC-STU-1004': '4567',
  'RCC-STU-1005': '4567',
  'RCC-STU-1006': '4567'
};
