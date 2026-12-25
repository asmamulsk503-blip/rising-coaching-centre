# Rising Coaching Centre — Firestore Database Structure

## Collections Overview

All collections are **flat top-level collections** for unlimited horizontal scaling, fast queries, and strict role-based security rules.

### 1. `branches/{branchId}`
Supports **soft delete** via `status: "active" | "closed"`.
- `id`: string (e.g., `BR-MAIN`)
- `name`: string
- `code`: string (uppercase short code)
- `address`: string
- `phone`: string
- `monthlyFeeDefault`: number (default INR fee for students in this branch)
- `status`: `"active"` | `"closed"`
- `createdAt`, `updatedAt`: ISO timestamp strings
- `closedAt`: ISO string | null
- `closedReason`: string | null

### 2. `users/{userId}` (Unlimited CEO / Head Teacher / Teachers / Students)
- `id`: string (Coaching ID, e.g. `RCC-CEO-001`, `RCC-TCH-001`, `RCC-STU-1001`)
- `name`: string
- `role`: `"ceo"` | `"head_teacher"` | `"teacher"` | `"student"`
- `status`: `"active"` | `"inactive"`
- `branchId`: string | null (`null` for CEO/Head Teacher; primary assigned branch for teachers)
- `branchIds`: string[] (optional, teacher only — all assigned branch IDs for multi-branch access; `branchId` remains `branchIds[0]` for backward compatibility)
- `phone`: string
- `guardianName`, `guardianPhone`, `batch`: student fields
- `subjects`: string[] (teacher fields)
- `customMonthlyFee`: number | null (overrides branch default during auto-due runs)
- `teacherMonthlyFee`: number | null (editable via Edit Fee permission)
- `teacherFeeNote`: string | null
- `canEditFee`: boolean (dedicated **Edit Fee** permission flag)
- `joinedAt`, `updatedAt`: date / ISO strings

### 3. `authCredentials/{userId}`
Stores salted PIN hashes for custom Coaching ID + PIN login (no email required).
- `pinHash`: salted `PBKDF2-SHA256` 64-char hex digest (or `scrypt` if upgraded to optional Blaze Cloud Functions)
- `pinSalt`: random 16-byte (32-char) hex salt
- `algorithm`: `"pbkdf2-sha256"`
- `failedAttempts`: number (5-attempt brute-force lockout protection)
- `lockedUntil`: ISO string | null
- `updatedAt`: ISO string

### 4. `dues/{dueId}`
Auto-generated dues use deterministic ID `monthly_{studentId}_{YYYY-MM}` for **100% idempotency**.
- `id`: string
- `studentId`, `studentName`, `branchId`, `branchName`: strings
- `title`: string
- `category`: `"tuition" | "exam_fee" | "late_fine" | "study_material" | "admission" | "special_charge"`
- `type`: `"auto_monthly" | "manual"`
- `month`: string (`YYYY-MM`)
- `originalAmount`: number
- `amount`: number (current amount after Edit Fee adjustments)
- `paidAmount`: number
- `status`: `"unpaid" | "partial" | "paid" | "waived"`
- `dueDate`: string (`YYYY-MM-DD`)
- `notes`: string (optional)
- `createdBy`, `createdByName`, `createdAt`, `updatedAt`
- `lastEditedBy`, `lastEditedByName`, `lastEditReason` (set on Edit Fee)

### 5. `payments/{paymentId}` *(Immutable Ledger)*
- `id`, `receiptNo` (`RCC-REC-YYYYMM-XXXX`)
- `dueId`, `dueTitle`
- `studentId`, `studentName`, `branchId`, `branchName`
- `amount`: number
- `method`: `"cash" | "upi" | "bank_transfer" | "card"`
- `reference`: string (optional UTR/txn ID)
- `collectedBy`, `collectedByName`, `collectedAt`
- `notes`: string (optional)

### 6. `feeEditLogs/{logId}` *(Immutable Audit Trail)*
Tracks every **Edit Fee** adjustment for student dues, student base monthly fees, and teacher monthly fees.
- `targetType`: `"student_due" | "student_base_fee" | "teacher_fee"`
- `targetId`, `targetName`, `branchId`
- `oldAmount`, `newAmount`: number
- `reason`: string
- `editedBy`, `editedByName`, `editedByRole`, `editedAt`

### 7. `dueGenerationLogs/{runId}`
Tracks scheduled and manual monthly auto-due batch runs.
- `month`: `YYYY-MM`
- `triggerType`: `"scheduled" | "manual"`
- `generatedCount`, `skippedExistingCount`, `skippedClosedBranchCount`, `totalAmountGenerated`
- `triggeredBy`, `executedAt`

### 8. `settings/coaching`
Single global document for centre branding, global fallback fee, due day of month, and contact details.

### 9. `studentAttendance/{YYYY-MM-DD}_{studentId}`
Daily attendance records for active students (Teachers & Admins).
- `id`: string (`YYYY-MM-DD_{studentId}`)
- `date`: string (`YYYY-MM-DD` local date)
- `studentId`, `studentName`: strings
- `branchId`: string
- `batch`: string (optional)
- `status`: `"present"` | `"absent"` | `"late"`
- `markedBy`, `markedByName`: marker Coaching ID & name
- `markedByRole`: `"ceo"` | `"head_teacher"` | `"teacher"`
- `timestamp`: number (`Date.now()`)
- `updatedAt`: ISO string

### 10. `teacherAttendance/{YYYY-MM-DD}_{teacherId}`
Daily attendance records for active teachers / head teachers (**Admins only**: `ceo` & `head_teacher`).
- `id`: string (`YYYY-MM-DD_{teacherId}`)
- `date`: string (`YYYY-MM-DD` local date)
- `teacherId`, `teacherName`: strings
- `branchId`: string | null
- `subjects`: string[] (optional)
- `status`: `"present"` | `"absent"` | `"late"`
- `markedBy`, `markedByName`: marker Coaching ID & name
- `markedByRole`: `"ceo"` | `"head_teacher"`
- `timestamp`: number (`Date.now()`)
- `updatedAt`: ISO string
