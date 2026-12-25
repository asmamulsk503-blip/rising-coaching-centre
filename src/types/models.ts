export type UserRole = 'ceo' | 'head_teacher' | 'teacher' | 'student';

export type UserStatus = 'active' | 'inactive';

export type BranchStatus = 'active' | 'closed';

export type DueCategory =
  | 'tuition'
  | 'exam_fee'
  | 'late_fine'
  | 'study_material'
  | 'admission'
  | 'special_charge';

export type DueType = 'auto_monthly' | 'manual';

export type DueStatus = 'unpaid' | 'partial' | 'paid' | 'waived';

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'card';

export type AttendanceStatus = 'present' | 'absent' | 'late';

export type AttendanceScope = 'students' | 'teachers';

export interface AttendanceRecord {
  id: string; // `${date}_${targetId}`
  date: string; // YYYY-MM-DD (local date)
  studentId?: string;
  studentName?: string;
  teacherId?: string;
  teacherName?: string;
  branchId: string | null;
  batch?: string;
  subjects?: string[];
  status: AttendanceStatus;
  markedBy: string; // Coaching ID of marker
  markedByName: string;
  markedByRole: UserRole;
  timestamp: number; // Date.now()
  updatedAt: string; // ISO string
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  monthlyFeeDefault: number;
  status: BranchStatus;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  closedReason?: string | null;
}

export interface AppUser {
  id: string; // e.g., RCC-CEO-001, RCC-HT-001, RCC-TCH-001, RCC-STU-1001
  name: string;
  role: UserRole;
  status: UserStatus;
  branchId: string | null; // null for CEO / Head Teacher (all branches); primary branch for teachers
  branchIds?: string[]; // assigned branches for teachers (supports multi-branch assignment)
  phone: string;
  guardianName?: string; // for students
  guardianPhone?: string; // for students
  batch?: string; // e.g., "Class 10 - Science"
  subjects?: string[]; // for teachers
  // Fee settings
  customMonthlyFee?: number | null; // student override for monthly auto-dues
  teacherMonthlyFee?: number | null; // teacher stipend/fee amount (editable via Edit Fee)
  teacherFeeNote?: string;
  // Permissions
  canEditFee: boolean; // explicit Edit Fee permission (CEO always true)
  joinedAt: string;
  updatedAt: string;
}

export interface Due {
  id: string; // monthly_${studentId}_${YYYY-MM} for auto-generated dues
  studentId: string;
  studentName: string;
  branchId: string;
  branchName: string;
  title: string;
  category: DueCategory;
  type: DueType;
  month: string; // YYYY-MM
  originalAmount: number;
  amount: number; // current amount after any Edit Fee discount/adjustment
  paidAmount: number;
  status: DueStatus;
  dueDate: string; // YYYY-MM-DD
  notes?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  lastEditedBy?: string;
  lastEditedByName?: string;
  lastEditReason?: string;
  lastPaymentId?: string;
  lastEditLogId?: string;
}

export interface Payment {
  id: string;
  receiptNo: string;
  dueId: string;
  dueTitle: string;
  studentId: string;
  studentName: string;
  branchId: string;
  branchName: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  collectedBy: string;
  collectedByName: string;
  collectedAt: string;
  notes?: string;
}

export interface FeeEditLog {
  id: string;
  targetType: 'student_due' | 'student_base_fee' | 'teacher_fee';
  targetId: string;
  targetName: string;
  branchId: string | null;
  oldAmount: number;
  newAmount: number;
  reason: string;
  editedBy: string;
  editedByName: string;
  editedByRole: UserRole;
  editedAt: string;
}

export interface DueGenerationLog {
  id: string;
  month: string;
  triggerType: 'scheduled' | 'manual';
  generatedCount: number;
  skippedExistingCount: number;
  skippedClosedBranchCount: number;
  totalAmountGenerated: number;
  triggeredBy: string;
  executedAt: string;
}

export interface CoachingSettings {
  centreName: string;
  tagline: string;
  globalMonthlyFeeDefault: number;
  dueDayOfMonth: number; // e.g., 10th of each month
  autoDueScheduleLabel: string; // "1st of every month at 12:05 AM IST"
  currencySymbol: string;
  contactPhone: string;
  updatedAt: string;
}

export type AppTab =
  | 'overview'
  | 'attendance'
  | 'fees'
  | 'students'
  | 'branches'
  | 'staff'
  | 'settings'
  | 'profile';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'danger';
  title: string;
  detail?: string;
}

export interface AppDataSnapshot {
  branches: Branch[];
  users: AppUser[];
  dues: Due[];
  payments: Payment[];
  feeEditLogs: FeeEditLog[];
  dueGenerationLogs: DueGenerationLog[];
  settings: CoachingSettings;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ceo: 'CEO / Founder',
  head_teacher: 'Head Teacher',
  teacher: 'Teacher',
  student: 'Student'
};

export const CATEGORY_LABELS: Record<DueCategory, string> = {
  tuition: 'Monthly Tuition',
  exam_fee: 'Exam Fee',
  late_fine: 'Late Fine',
  study_material: 'Study Material',
  admission: 'Admission Fee',
  special_charge: 'Special Charge'
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  card: 'Card'
};
